import assert from 'node:assert/strict'
import { test } from 'node:test'
import { locationView } from '../src/shared/locationView.ts'
import { api, request, ApiError, childPath } from '../src/shared/api/client.ts'
import { createSessionController } from '../src/shared/sessionController.ts'
import { applyMonitoringSnapshot, createChildController } from '../src/shared/childController.ts'
import { circlePoints, mapProjection } from '../src/shared/mapGeometry.ts'

const polygon = (coordinates) => ({ type: 'POLYGON', points: coordinates.map(([lon, lat]) => ({ lon, lat })) })

test('freshness never promotes missing, stale or inconsistent GPS into a current status', () => {
  const now = Date.parse('2026-12-03T00:00:10Z')
  const location = { lat: 10, lon: 106, updatedAt: new Date(now - 5000).toISOString() }
  const alert = { id: 'episode', childId: 'child', location }
  const data = { location, locationStatus: 'FRESH', snapshot: { monitoringEnabled: true, result: 'OUTSIDE', activeAlert: alert } }
  assert.equal(locationView(data, now, false).result, 'OUTSIDE')
  assert.equal(locationView({ ...data, locationStatus: 'LAST_KNOWN' }, now + 1, false).result, 'UNKNOWN')
  assert.equal(locationView(data, now, true).alert, null)
  assert.equal(locationView({ ...data, consistent: false }, now, false).result, 'UNKNOWN')
  assert.equal(locationView({ ...data, consistent: false }, now, false).alert, null)
  assert.equal(locationView({ ...data, location: null }, now, false).result, 'UNKNOWN')
  assert.equal(locationView(data, now - 6000, false).result, 'OUTSIDE')
  assert.equal(locationView({ ...data, snapshot: { ...data.snapshot, monitoringEnabled: false } }, now, false).result, null)
  assert.equal(data.location, location)
  const freshLocation = { lat: 10, lon: 106, updatedAt: new Date(now + 180).toISOString() }
  const freshData = { ...data, location: freshLocation, snapshot: { ...data.snapshot, activeAlert: { ...alert, location: freshLocation } } }
  const fetchedAt = now + 250
  assert.equal(locationView(freshData, Math.max(now, fetchedAt), false).result, 'OUTSIDE')
  assert.equal(locationView(freshData, Math.max(now, fetchedAt), false).alert?.id, 'episode')
})

test('shows the result and alert returned by a monitoring write before refreshing GPS', () => {
  const now = Date.parse('2026-12-03T00:00:10Z')
  const location = { lat: 10, lon: 106, updatedAt: new Date(now).toISOString() }
  const alert = { id: 'episode', childId: 'child', location }
  const before = { location: null, snapshot: { monitoringEnabled: false, result: null, activeAlert: null } }
  const confirmed = { monitoringEnabled: true, result: 'OUTSIDE', activeAlert: alert }
  const data = applyMonitoringSnapshot(before, confirmed, now)
  assert.equal(locationView(data, now, false).result, 'OUTSIDE')
  assert.equal(locationView(data, now, false).alert?.id, 'episode')
  assert.equal(locationView(data, now, true).result, 'UNKNOWN')
  assert.equal(locationView(data, now + 2000, false).result, 'UNKNOWN')
  assert.equal(locationView(data, now - 1, false).result, 'UNKNOWN')
})

test('ages fresh server GPS locally when a subsequent refresh stalls and never extends expiry on repeated reads', async () => {
  const originalFetch = globalThis.fetch
  const serverNow = Date.parse('2026-12-04T00:00:10.000Z')
  const updatedAt = new Date(serverNow - 4000).toISOString()
  const circle = { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }
  let clientClock = 1000
  let serverHeaderSeconds = serverNow
  try {
    globalThis.fetch = async (url) => {
      if (url === '/api/children/c1') return Response.json({ id: 'c1', displayName: 'Child 1' })
      if (url === '/api/children/c1/pairing') return Response.json({ pairing: null })
      if (url === '/api/children/c1/location') {
        return new Response(
          JSON.stringify({ childId: 'c1', location: { lat: 10.77, lon: 106.66, updatedAt }, locationStatus: 'FRESH' }),
          { status: 200, headers: { 'Content-Type': 'application/json', Date: new Date(serverHeaderSeconds).toUTCString() } },
        )
      }
      if (url === '/api/children/c1/geofence') {
        return Response.json({ childId: 'c1', geofence: circle, monitoringEnabled: true, result: 'INSIDE', activeAlert: null })
      }
      throw new Error(`Unexpected URL ${url}`)
    }
    const controller = createChildController('c1', { now: () => clientClock })
    controller.start()
    assert.equal(await controller.refresh(), true)
    const firstDeadline = controller.getSnapshot().data?.freshUntil
    assert.equal(firstDeadline, 2001)
    assert.equal(locationView(controller.getSnapshot().data, 2000, false).fresh, true)
    assert.equal(locationView(controller.getSnapshot().data, 2000, false).result, 'INSIDE')
    // When next poll stalls past freshUntil, view degrades to Last known + UNKNOWN without waiting for HTTP timeout
    assert.equal(locationView(controller.getSnapshot().data, 2001, false).fresh, false)
    assert.equal(locationView(controller.getSnapshot().data, 2001, false).result, 'UNKNOWN')

    // Re-reading the exact same GPS fix with coarse HTTP Date header cannot extend freshUntil
    clientClock = 1500
    serverHeaderSeconds = serverNow
    assert.equal(await controller.refresh(), true)
    assert.equal(controller.getSnapshot().data?.freshUntil, firstDeadline)
    controller.stop()
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('projects an antimeridian-crossing circle as a continuous ring even in world view', () => {
  const ring = circlePoints({ type: 'CIRCLE', center: { lat: 0, lon: 179.999 }, radiusMeters: 300 })
  const projected = mapProjection([]).projectPath(ring)
  const xs = projected.map((point) => point.x)
  assert.ok(Math.max(...xs) - Math.min(...xs) < 10)
})

test('an expired server position stays last known even when the browser clock is behind', () => {
  const now = Date.parse('2026-12-03T00:00:10Z')
  const location = { lat: 10, lon: 106, updatedAt: new Date(now - 1000).toISOString() }
  const snapshot = { monitoringEnabled: false, result: null, activeAlert: null }
  assert.equal(locationView({ location, locationStatus: 'FRESH', snapshot }, now, false).fresh, true)
  assert.equal(locationView({ location, locationStatus: 'LAST_KNOWN', snapshot }, now, false).fresh, false)
})

test('renders the saved polygon along the shortest longitude displacement for every edge', () => {
  const points = polygon([[0, 0], [100, 10], [-160, 0], [100, -10]]).points
  const [west, , east] = mapProjection([], points).projectPath(points)
  assert.ok(east.x > west.x)
})

test('draws a perimeter-ordered date-line draft as a short continuous path in a world viewport', () => {
  const points = polygon([[179, 0], [-179, 0], [-179, 1], [179, 1]]).points
  const [west, east] = mapProjection([]).projectPath(points)
  assert.ok(east.x > west.x)
  assert.ok(east.x - west.x < 10)
})

test('HTTP requests preserve same-origin cookies, handle 204 and expire only protected sessions', async () => {
  const originalFetch = globalThis.fetch
  const originalWindow = globalThis.window
  const events = []
  globalThis.window = { dispatchEvent: (event) => events.push(event.type) }
  try {
    let captured
    globalThis.fetch = async (url, options) => {
      captured = { url, options }
      return new Response(null, { status: 204 })
    }
    assert.equal(await api.logout(), undefined)
    assert.equal(captured.url, '/api/auth/logout')
    assert.equal(captured.options.credentials, 'same-origin')
    assert.equal(captured.options.cache, 'no-store')
    globalThis.fetch = async () => new Response('{}', { status: 401 })
    await assert.rejects(api.login('test@example.test', 'invalid-password'), (error) => error instanceof ApiError && error.status === 401)
    assert.equal(events.length, 0)
    await assert.rejects(api.children(), ApiError)
    assert.deepEqual(events, ['clms-session-expired'])
    for (const status of [400, 403, 404, 409, 500]) {
      globalThis.fetch = async () => new Response('{}', { status })
      await assert.rejects(request('/children'), (error) => error.status === status)
    }
    assert.equal(childPath('a/b?c'), '/children/a%2Fb%3Fc')
  } finally {
    globalThis.fetch = originalFetch
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})

test('child aggregate rejects responses for another profile', async () => {
  const original = globalThis.fetch
  globalThis.fetch = async () => Response.json({ id: 'other', childId: 'other' })
  try { await assert.rejects(api.child('requested'), /Mismatched child response/) }
  finally { globalThis.fetch = original }
})

test('switching accounts clears previous profiles even when loading the new session fails, while preserving same-session refresh on transient errors', async () => {
  const originalFetch = globalThis.fetch
  const originalWindow = globalThis.window
  const bus = new EventTarget()
  globalThis.window = bus
  const session = createSessionController()
  session.start()
  bus.addEventListener('clms-session-expired', session.expire)
  bus.addEventListener('clms-session-changed', session.reset)
  try {
    const childA = { id: 'child-a', displayName: 'Child A' }
    globalThis.fetch = async () => Response.json([childA])
    await session.refresh()
    assert.deepEqual(session.getSnapshot(), { phase: 'authenticated', children: [childA] })

    // Same-session refresh hitting a 500 keeps Child A so Dashboard can render inline error
    globalThis.fetch = async () => new Response('{}', { status: 500 })
    await assert.rejects(session.refresh(), (error) => error instanceof ApiError && error.status === 500)
    assert.deepEqual(session.getSnapshot(), { phase: 'authenticated', children: [childA] })

    // Logging in as Parent B immediately wipes Parent A's profiles; a subsequent 500 lands in error with []
    globalThis.fetch = async (url) => {
      if (url === '/api/auth/login') return Response.json({ id: 'parent-b', email: 'b@example.test' })
      return new Response('{}', { status: 500 })
    }
    await api.login('b@example.test', 'valid-password-123')
    assert.deepEqual(session.getSnapshot(), { phase: 'checking', children: [] })
    await assert.rejects(session.refresh(), (error) => error instanceof ApiError && error.status === 500)
    assert.deepEqual(session.getSnapshot(), { phase: 'error', children: [] })

    // Also verify establish() directly wipes previous account state if called directly
    globalThis.fetch = async () => Response.json([childA])
    await session.establish()
    assert.deepEqual(session.getSnapshot(), { phase: 'authenticated', children: [childA] })
    globalThis.fetch = async () => new Response('{}', { status: 500 })
    await assert.rejects(session.establish(), (error) => error instanceof ApiError && error.status === 500)
    assert.deepEqual(session.getSnapshot(), { phase: 'error', children: [] })
  } finally {
    session.stop()
    globalThis.fetch = originalFetch
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})

test('protected 401 during session establishment rejects to caller despite clms-session-expired abort', async () => {
  const originalFetch = globalThis.fetch
  const originalWindow = globalThis.window
  const bus = new EventTarget()
  globalThis.window = bus
  const session = createSessionController()
  session.start()
  bus.addEventListener('clms-session-expired', session.expire)
  try {
    globalThis.fetch = async () => new Response('{"statusCode":401,"message":"Unauthorized"}', { status: 401 })
    let protected401RejectedToCaller = false
    try {
      await session.establish()
    } catch (error) {
      protected401RejectedToCaller = error instanceof ApiError && error.status === 401
    }
    assert.equal(protected401RejectedToCaller, true)
    assert.deepEqual(session.getSnapshot(), { phase: 'anonymous', children: [] })
  } finally {
    session.stop()
    globalThis.fetch = originalFetch
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})

test('child mutations apply authoritative server responses immediately and surface unverified refresh failures', async () => {
  const now = Date.parse('2026-12-03T00:00:10Z')
  const circle = { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }
  const nextPolygon = {
    type: 'POLYGON',
    points: [
      { lat: 10.76, lon: 106.65 },
      { lat: 10.76, lon: 106.67 },
      { lat: 10.78, lon: 106.67 },
      { lat: 10.78, lon: 106.65 },
    ],
  }
  const initialData = {
    profile: { id: 'child-1', displayName: 'Child 1' },
    pairing: null,
    location: { lat: 10.77, lon: 106.66, updatedAt: new Date(now - 1000).toISOString() },
    snapshot: { childId: 'child-1', geofence: circle, monitoringEnabled: true, result: 'INSIDE', activeAlert: null },
    consistent: true,
  }
  let shouldFailLoad = false
  const controller = createChildController('child-1', {
    now: () => now,
    loadChild: async () => {
      if (shouldFailLoad) throw new ApiError(500)
      return initialData
    },
  })
  controller.start()
  assert.equal(await controller.refresh(), true)
  assert.equal(controller.getSnapshot().data?.snapshot.monitoringEnabled, true)

  // Turn monitoring OFF: PUT succeeds, follow-up GET fails -> authoritative OFF is applied, outcome is saved_unverified
  shouldFailLoad = true
  const offSnapshot = { childId: 'child-1', geofence: circle, monitoringEnabled: false, result: null, activeAlert: null }
  const offOutcome = await controller.run(async () => offSnapshot, { apply: applyMonitoringSnapshot })
  assert.equal(offOutcome, 'saved_unverified')
  assert.equal(controller.getSnapshot().data?.snapshot.monitoringEnabled, false)
  assert.notEqual(controller.getSnapshot().readError, '')
  assert.equal(locationView(controller.getSnapshot().data, now, Boolean(controller.getSnapshot().readError)).result, null)

  // Save new polygon while monitoring is ON: PUT succeeds, follow-up GET fails -> authoritative polygon is applied, assessment degrades to UNKNOWN
  const onPolygonSnapshot = { childId: 'child-1', geofence: nextPolygon, monitoringEnabled: true, result: 'INSIDE', activeAlert: null }
  const saveOutcome = await controller.run(async () => onPolygonSnapshot, { apply: applyMonitoringSnapshot })
  assert.equal(saveOutcome, 'saved_unverified')
  assert.deepEqual(controller.getSnapshot().data?.snapshot.geofence, nextPolygon)
  assert.equal(controller.getSnapshot().data?.consistent, false)
  assert.equal(locationView(controller.getSnapshot().data, now, Boolean(controller.getSnapshot().readError)).result, 'UNKNOWN')
  controller.stop()
})

test('child aggregate brackets location and geofence reads to prevent mismatched coordinates and evaluations', async () => {
  const originalFetch = globalThis.fetch
  const t1 = '2026-12-03T00:00:08.000Z'
  const t2 = '2026-12-03T00:00:09.000Z'
  const now = Date.parse('2026-12-03T00:00:10.000Z')
  const circle = { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }
  try {
    // Case 1: GPS moves from inside (t1) to outside (t2) mid-read, then stabilizes -> retries and returns consistent (t2, OUTSIDE)
    let locationCalls = 0
    let geofenceCalls = 0
    globalThis.fetch = async (url) => {
      if (url === '/api/children/c1') return Response.json({ id: 'c1', displayName: 'Child 1' })
      if (url === '/api/children/c1/pairing') return Response.json({ pairing: null })
      if (url === '/api/children/c1/location') {
        locationCalls++
        const position = locationCalls === 1
          ? { lat: 10.77, lon: 106.66, updatedAt: t1 }
          : { lat: 10.80, lon: 106.68, updatedAt: t2 }
        return Response.json({ childId: 'c1', location: position, locationStatus: 'FRESH' })
      }
      if (url === '/api/children/c1/geofence') {
        geofenceCalls++
        return Response.json({
          childId: 'c1',
          geofence: circle,
          monitoringEnabled: true,
          result: 'OUTSIDE',
          activeAlert: { id: 'a1', childId: 'c1', location: { lat: 10.80, lon: 106.68, updatedAt: t2 } },
        })
      }
      throw new Error(`Unexpected URL ${url}`)
    }
    const stabilized = await api.child('c1')
    assert.equal(stabilized.consistent, true)
    assert.equal(stabilized.location?.updatedAt, t2)
    assert.equal(stabilized.locationStatus, 'FRESH')
    assert.equal(stabilized.snapshot.result, 'OUTSIDE')
    assert.equal(geofenceCalls, 2)
    assert.equal(locationCalls, 3)

    // Case 2: GPS changes on every single read across all retries -> marks consistent: false and degrades view to UNKNOWN
    let tick = 0
    globalThis.fetch = async (url) => {
      if (url === '/api/children/c1') return Response.json({ id: 'c1', displayName: 'Child 1' })
      if (url === '/api/children/c1/pairing') return Response.json({ pairing: null })
      if (url === '/api/children/c1/location') {
        tick++
        return Response.json({
          childId: 'c1',
          location: { lat: 10.77 + tick * 0.01, lon: 106.66, updatedAt: new Date(now - 4000 + tick * 100).toISOString() },
        })
      }
      if (url === '/api/children/c1/geofence') {
        return Response.json({ childId: 'c1', geofence: circle, monitoringEnabled: true, result: 'INSIDE', activeAlert: null })
      }
      throw new Error(`Unexpected URL ${url}`)
    }
    const unstable = await api.child('c1')
    assert.equal(unstable.consistent, false)
    assert.equal(locationView(unstable, now, false).result, 'UNKNOWN')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('expired or stale session requests completing after a newer session is established cannot clear the new session', async () => {
  const childB = { id: 'child-b', displayName: 'Child B' }
  const deferred = () => {
    let resolve, reject
    const promise = new Promise((res, rej) => { resolve = res; reject = rej })
    return { promise, resolve, reject }
  }

  // 1. Direct controller race: pending A -> expire() -> establish(B) -> A rejects 401
  const pendingA = deferred()
  let callCount = 0
  const session = createSessionController({
    loadChildren: () => (++callCount === 1 ? pendingA.promise : Promise.resolve([childB])),
  })
  session.start()
  const requestA = session.refresh()
  session.expire()
  await session.establish()
  assert.deepEqual(session.getSnapshot(), { phase: 'authenticated', children: [childB] })

  pendingA.reject(new ApiError(401))
  await assert.rejects(requestA, (error) => error instanceof ApiError && error.status === 401)
  assert.deepEqual(session.getSnapshot(), { phase: 'authenticated', children: [childB] })

  // 2. Also guard HTTP client epoch: in-flight protected request from session A returning 401 after login(B) does not fire clms-session-expired
  const originalFetch = globalThis.fetch
  const originalWindow = globalThis.window
  const bus = new EventTarget()
  globalThis.window = bus
  bus.addEventListener('clms-session-expired', session.expire)
  bus.addEventListener('clms-session-changed', session.reset)
  const staleProtectedFetch = deferred()
  try {
    let firstProtected = true
    globalThis.fetch = (url) => {
      if (url === '/api/children/old' && firstProtected) {
        firstProtected = false
        return staleProtectedFetch.promise
      }
      if (url === '/api/auth/login') return Promise.resolve(Response.json({ id: 'parent-b', email: 'b@example.test' }))
      if (url === '/api/children') return Promise.resolve(Response.json([childB]))
      throw new Error(`Unexpected URL ${url}`)
    }
    const oldRequest = request('/children/old')
    const httpSession = createSessionController()
    httpSession.start()
    bus.addEventListener('clms-session-expired', httpSession.expire)
    bus.addEventListener('clms-session-changed', httpSession.reset)
    await api.login('b@example.test', 'valid-password-123')
    await httpSession.establish()
    assert.deepEqual(httpSession.getSnapshot(), { phase: 'authenticated', children: [childB] })

    staleProtectedFetch.resolve(new Response('{}', { status: 401 }))
    await assert.rejects(oldRequest, (error) => error instanceof ApiError && error.status === 401)
    assert.deepEqual(httpSession.getSnapshot(), { phase: 'authenticated', children: [childB] })
    httpSession.stop()
  } finally {
    session.stop()
    globalThis.fetch = originalFetch
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})
