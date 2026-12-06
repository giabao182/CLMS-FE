import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { test } from 'node:test'
import { api, ApiError, errorText } from '../src/shared/api/client.ts'
import { createSessionController } from '../src/shared/sessionController.ts'
import { addChildPath, childProfilePath, pageTitle, securityPath } from '../src/app/navigation.ts'
import { qrModules } from '../src/features/security/qrModules.ts'
import { invalidDisplayName, validDisplayName } from '../src/features/children/displayName.ts'
import { bearingDegrees, destinationPoint, geofenceBoundary } from '../src/shared/geofenceGeometry.ts'
import { centerTarget, initialView, mapPath, mapPoint, markerLabel, tileSettings } from '../src/shared/streetMapView.ts'
import { draftFromGeofence, draftOverlay, dragCircleCenter, dragCircleEdge, parseDraft, pickDraftPoint } from '../src/features/geofences/geofenceDraft.ts'
import { excludedIn } from './parent-facing.mjs'
import { contrast, namedColour, nonTextPairs, rawColour, readTokens, textPairs, tokenFile } from './design-tokens.mjs'
import { monitoringFailureText, rejectedGeofence, saveFailureText } from '../src/features/geofences/geofenceMessages.ts'
import { visibleAlerts } from '../src/features/alerts/openAlerts.ts'
import { mergeAlerts } from '../src/features/alerts/profileAlert.ts'
import { deliveryStatusText } from '../src/features/alerts/deliveryStatus.ts'
import { monitoringView } from '../src/features/geofences/monitoringView.ts'
import { formatTimestamp } from '../src/shared/formatTimestamp.ts'

const childA = { id: 'a', displayName: 'Demo Child A' }
const childB = { id: 'b', displayName: 'Demo Child B' }

test('child profile links escape the identifier once and use the router title', () => {
  assert.equal(childProfilePath('a/b?'), '/dashboard/children/a%2Fb%3F')
  assert.equal(pageTitle('/Dashboard/Children/a%2Fb%3F//'), 'Child profile')
})

function deferred() {
  let resolve, reject
  const promise = new Promise((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}

test('parent API uses relative same-origin requests and only sends the new display name in a PATCH', async () => {
  const originalFetch = globalThis.fetch
  const requests = []
  globalThis.fetch = async (url, options) => {
    requests.push({ url, ...options })
    if (options.method === 'POST') return new Response(null, { status: 204 })
    return Response.json({ ...childA, id: 'a/b?', displayName: 'Renamed' })
  }
  try {
    const renamed = await api.renameChild('a/b?', 'Renamed')
    assert.equal(renamed.displayName, 'Renamed')
    assert.equal(await api.logout(), undefined)
    assert.deepEqual(requests.map(({ url, method, credentials, cache }) => ({ url, method, credentials, cache })), [
      { url: '/children/a%2Fb%3F', method: 'PATCH', credentials: 'same-origin', cache: 'no-store' },
      { url: '/auth/logout', method: 'POST', credentials: 'same-origin', cache: 'no-store' },
    ])
    assert.deepEqual(JSON.parse(requests[0].body), { displayName: 'Renamed' })
    assert.equal(requests[1].body, undefined)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('pairing and location use the encoded child path and send only the pairing code on redemption', async () => {
  const originalFetch = globalThis.fetch
  const id = 'child/a?'
  const pairing = { deviceId: 'device', thingId: 'thing', pairedAt: '2026-01-01T00:00:00.000Z' }
  const location = { childId: id, locationStatus: 'UNAVAILABLE', location: null, freshForMs: null }
  const requests = []
  globalThis.fetch = async (path, options) => {
    requests.push({ path, ...options })
    return Response.json(path.endsWith('/location') ? location : { pairing })
  }
  try {
    assert.deepEqual(await api.pairing(id), pairing)
    assert.deepEqual(await api.pair(id, '0123456789AB'), pairing)
    assert.deepEqual(await api.location(id), { ...location, deadline: null })
    assert.deepEqual(requests.map(({ path, method, credentials, body }) => ({ path, method, credentials, body })), [
      { path: '/children/child%2Fa%3F/pairing', method: 'GET', credentials: 'same-origin', body: undefined },
      { path: '/children/child%2Fa%3F/pairing', method: 'POST', credentials: 'same-origin', body: '{"code":"0123456789AB"}' },
      { path: '/children/child%2Fa%3F/location', method: 'GET', credentials: 'same-origin', body: undefined },
    ])
  } finally {
    globalThis.fetch = originalFetch
  }
})

async function withSlowResponses(respond, run) {
  const originalFetch = globalThis.fetch
  let now = 1000
  Object.defineProperty(performance, 'now', { value: () => now, configurable: true, writable: true })
  globalThis.fetch = async (path, options) => {
    now += 300
    return respond(path, options)
  }
  try {
    await run()
  } finally {
    globalThis.fetch = originalFetch
    delete performance.now
  }
}

test('the location deadline counts the backend freshness from when the request was sent, whatever the Date header says', async () => {
  const report = {
    childId: childA.id, locationStatus: 'FRESH', location: { lat: 10.77, lon: 106.66, updatedAt: '2026-01-01T00:00:00.125Z' },
    freshForMs: 2500,
  }
  for (const headers of [{ Date: 'Thu, 01 Jan 2026 00:00:00 GMT' }, {}]) {
    await withSlowResponses(() => Response.json(report, { headers }), async () => {
      assert.deepEqual(await api.location(childA.id), { ...report, deadline: 3500 })
    })
  }
  const lastKnown = { ...report, locationStatus: 'LAST_KNOWN', freshForMs: null }
  await withSlowResponses(() => Response.json(lastKnown), async () => {
    assert.deepEqual(await api.location(childA.id), { ...lastKnown, deadline: null })
  })
  const nearlyExpired = { ...report, freshForMs: 300 }
  await withSlowResponses(() => Response.json(nearlyExpired), async () => {
    assert.deepEqual(await api.location(childA.id), { ...nearlyExpired, deadline: null }, 'A deadline that passed before the response arrived is already expired')
  })
})

test('geofence snapshots and open alerts carry a deadline from when the request was sent', async () => {
  const circle = { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }
  const inside = { childId: childA.id, geofence: circle, monitoringEnabled: true, result: 'INSIDE', freshForMs: 4000, activeAlert: null, monitoringWarning: null }
  const unknown = { ...inside, result: 'UNKNOWN', freshForMs: null }
  const openAlert = { id: 'alert', childId: 'a', childName: 'Demo Child A', location: { lat: 1, lon: 2, updatedAt: '2026-01-01T00:00:00.000Z' }, freshForMs: 700 }
  let snapshot = inside
  await withSlowResponses((path) => Response.json(path === '/notifications/alerts' ? [openAlert] : snapshot), async () => {
    assert.deepEqual(await api.geofence(childA.id), { ...inside, deadline: 5000 })
    assert.deepEqual(await api.saveGeofence(childA.id, circle), { ...inside, deadline: 5300 })
    assert.deepEqual(await api.setMonitoring(childA.id, true), { ...inside, deadline: 5600 })
    snapshot = unknown
    assert.deepEqual(await api.geofence(childA.id), { ...unknown, deadline: null })
    assert.deepEqual(await api.alerts(), [{ ...openAlert, deadline: 2900 }])
  })
})

test('the parent API discards a location response for a different child', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => Response.json({ childId: 'other-child', locationStatus: 'UNAVAILABLE', location: null })
  try {
    await assert.rejects(api.location(childA.id), /Mismatched child response/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('geofence requests use the encoded child path and send only the documented fields', async () => {
  const originalFetch = globalThis.fetch
  const id = 'child/a?'
  const circle = { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }
  const snapshot = { childId: id, geofence: circle, monitoringEnabled: true, result: 'UNKNOWN', freshForMs: null, activeAlert: null }
  const requests = []
  globalThis.fetch = async (path, options) => {
    requests.push({ path, ...options })
    return Response.json(snapshot)
  }
  try {
    assert.deepEqual(await api.geofence(id), { ...snapshot, deadline: null })
    assert.deepEqual(await api.saveGeofence(id, circle), { ...snapshot, deadline: null })
    assert.deepEqual(await api.setMonitoring(id, true), { ...snapshot, deadline: null })
    assert.deepEqual(requests.map(({ path, method, credentials, cache, body }) => ({ path, method, credentials, cache, body })), [
      { path: '/children/child%2Fa%3F/geofence', method: 'GET', credentials: 'same-origin', cache: 'no-store', body: undefined },
      { path: '/children/child%2Fa%3F/geofence', method: 'PUT', credentials: 'same-origin', cache: 'no-store', body: JSON.stringify(circle) },
      { path: '/children/child%2Fa%3F/geofence/monitoring', method: 'PUT', credentials: 'same-origin', cache: 'no-store', body: '{"enabled":true}' },
    ])
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('the parent API discards a geofence snapshot for a different child and explains a monitoring conflict', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => Response.json({ childId: 'other-child', geofence: null, monitoringEnabled: false, result: null, activeAlert: null })
  try {
    await assert.rejects(api.geofence(childA.id), /Mismatched child response/)
    await assert.rejects(api.setMonitoring(childA.id, false), /Mismatched child response/)
  } finally {
    globalThis.fetch = originalFetch
  }
  assert.equal(monitoringFailureText(new ApiError(409)), 'Save an allowed area before turning monitoring on.')
  assert.equal(saveFailureText(new ApiError(400)), rejectedGeofence)
  assert.equal(saveFailureText(new ApiError(409)), 'Something went wrong. Please try again.')
})

test('the parent API keeps an out-of-area alert for the requested child and discards one for another child', async () => {
  const originalFetch = globalThis.fetch
  const circle = { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }
  const alert = { id: 'alert-1', childId: childA.id, location: { lat: 10.8, lon: 106.7, updatedAt: '2026-01-01T00:00:00.125Z' } }
  const outside = { childId: childA.id, geofence: circle, monitoringEnabled: true, result: 'OUTSIDE', freshForMs: null, activeAlert: alert }
  let response = outside
  globalThis.fetch = async () => Response.json(response)
  try {
    assert.deepEqual(await api.geofence(childA.id), { ...outside, deadline: null })
    response = { ...outside, activeAlert: { ...alert, childId: childB.id } }
    await assert.rejects(api.geofence(childA.id), /Mismatched child response/)
    await assert.rejects(api.saveGeofence(childA.id, circle), /Mismatched child response/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('open alerts and browser notifications use the parent API and send only the subscription fields', async () => {
  const originalFetch = globalThis.fetch
  const requests = []
  const openAlert = { id: 'alert', childId: 'a', childName: 'Demo Child A', location: { lat: 1, lon: 2, updatedAt: '2026-01-01T00:00:00.000Z' }, freshForMs: null }
  globalThis.fetch = async (path, options) => {
    requests.push({ path, ...options })
    if (path === '/notifications/alerts') return Response.json([openAlert])
    if (path === '/notifications/push-key') return Response.json({ publicKey: 'key' })
    return new Response(null, { status: 204 })
  }
  const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/a', expirationTime: null, keys: { p256dh: 'p', auth: 'a' } }
  try {
    assert.deepEqual(await api.alerts(), [{ ...openAlert, deadline: null }])
    assert.equal(await api.pushKey(), 'key')
    assert.equal(await api.registerPush({ ...subscription, extra: true }), undefined)
    assert.equal(await api.removePush(subscription.endpoint), undefined)
    assert.deepEqual(requests.map(({ path, method }) => ({ path, method })), [
      { path: '/notifications/alerts', method: 'GET' },
      { path: '/notifications/push-key', method: 'GET' },
      { path: '/notifications/subscriptions', method: 'PUT' },
      { path: '/notifications/subscriptions', method: 'DELETE' },
    ])
    assert.deepEqual(JSON.parse(requests[2].body), subscription)
    assert.deepEqual(JSON.parse(requests[3].body), { endpoint: subscription.endpoint })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('two-step verification uses the parent API and sends only the documented fields', async () => {
  const originalFetch = globalThis.fetch
  const requests = []
  const responses = {
    '/auth/login': () => Response.json({ secondFactorRequired: true }),
    '/auth/second-factor': () => Response.json({ id: 'p', email: 'parent@example.test' }),
    '/auth/two-step': (method) => method === 'GET' ? Response.json({ enabled: true, recoveryCodesLeft: 9 }) : new Response(null, { status: 204 }),
    '/auth/two-step/enrollment': () => Response.json({ secret: 'ABCD', uri: 'otpauth://totp/CLMS:p?secret=ABCD' }),
    '/auth/two-step/confirmation': () => Response.json({ recoveryCodes: ['AAAAA-BBBBB'] }),
  }
  const events = []
  globalThis.window = new EventTarget()
  window.addEventListener('clms-session-changed', () => events.push('changed'))
  globalThis.fetch = async (path, options) => {
    requests.push({ path, ...options })
    return responses[path](options.method)
  }
  try {
    assert.deepEqual(await api.login('parent@example.test', 'password'), { secondFactorRequired: true })
    assert.deepEqual(await api.secondFactor({ code: '123456' }), { id: 'p', email: 'parent@example.test' })
    assert.deepEqual(await api.secondFactor({ recoveryCode: 'AAAAA-BBBBB', extra: true }), { id: 'p', email: 'parent@example.test' })
    assert.deepEqual(await api.twoStep(), { enabled: true, recoveryCodesLeft: 9 })
    assert.deepEqual(await api.startTwoStep(), { secret: 'ABCD', uri: 'otpauth://totp/CLMS:p?secret=ABCD' })
    assert.deepEqual(await api.confirmTwoStep('123456'), ['AAAAA-BBBBB'])
    assert.equal(await api.turnOffTwoStep('password', { code: '654321', extra: true }), undefined)
    assert.deepEqual(requests.map(({ path, method }) => ({ path, method })), [
      { path: '/auth/login', method: 'POST' },
      { path: '/auth/second-factor', method: 'POST' },
      { path: '/auth/second-factor', method: 'POST' },
      { path: '/auth/two-step', method: 'GET' },
      { path: '/auth/two-step/enrollment', method: 'POST' },
      { path: '/auth/two-step/confirmation', method: 'POST' },
      { path: '/auth/two-step', method: 'DELETE' },
    ])
    assert.deepEqual(requests.map(({ body }) => body && JSON.parse(body)), [
      { email: 'parent@example.test', password: 'password' },
      { code: '123456' },
      { recoveryCode: 'AAAAA-BBBBB' },
      undefined,
      undefined,
      { code: '123456' },
      { password: 'password', code: '654321' },
    ])
    assert.deepEqual(events, ['changed', 'changed', 'changed'])
  } finally {
    globalThis.fetch = originalFetch
    delete globalThis.window
  }
})

test('a wrong second-factor code does not expire the session and a refusal reports the wait', async () => {
  const originalFetch = globalThis.fetch
  let expired = 0
  globalThis.window = new EventTarget()
  window.addEventListener('clms-session-expired', () => { expired++ })
  globalThis.fetch = async (path) => path === '/auth/second-factor'
    ? new Response(null, { status: 401 })
    : new Response(null, { status: 429, headers: { 'Retry-After': '125' } })
  try {
    await assert.rejects(api.secondFactor({ code: '123456' }), (error) => error instanceof ApiError && error.status === 401)
    assert.equal(expired, 0)
    const refusal = await api.twoStep().catch((error) => error)
    assert.equal(refusal.retryAfterSeconds, 125)
    assert.equal(errorText(refusal), 'Too many attempts. Try again in 3 minutes.')
    assert.equal(errorText(new ApiError(429)), 'Too many attempts. Wait a few minutes and try again.')
  } finally {
    globalThis.fetch = originalFetch
    delete globalThis.window
  }
})

test('the security page has its own title', () => {
  assert.equal(pageTitle(securityPath), 'Security')
})

test('the authenticator QR code is a square grid of dark modules for the setup URI', () => {
  const grid = qrModules('otpauth://totp/CLMS:parent%40example.test?secret=JBSWY3DPEHPK3PXP&issuer=CLMS')
  assert.ok(grid.size >= 21)
  assert.equal(grid.dark.length, grid.size * grid.size)
  assert.ok(grid.dark.some(Boolean) && grid.dark.some((module) => !module))
  assert.deepEqual(grid.dark.slice(0, 7), [true, true, true, true, true, true, true])
})

test('the alert bar shows each polled alert only before its own deadline', () => {
  const alertFor = (id, deadline) => ({ id, childId: id, childName: id, location: { lat: 1, lon: 2, updatedAt: '2026-01-01T00:00:00.000Z' }, deadline })
  const alerts = [alertFor('a', 3000), alertFor('b', 6000), alertFor('c', null)]
  assert.deepEqual(visibleAlerts(null, 1000), [])
  assert.deepEqual(visibleAlerts(alerts, 2999), [alertFor('a', 3000), alertFor('b', 6000)])
  assert.deepEqual(visibleAlerts(alerts, 3000), [alertFor('b', 6000)])
  assert.deepEqual(visibleAlerts(alerts, 6000), [])
})

test('an open child profile decides its own alert in the alert bar', () => {
  const alertFor = (childId, childName, id = childId) => ({ id, childId, childName, location: { lat: 1, lon: 2, updatedAt: '2026-01-01T00:00:00.000Z' } })
  const polled = [alertFor('b', 'Bao'), alertFor('a', 'An')]
  assert.deepEqual(mergeAlerts(polled, null, null), polled)
  assert.deepEqual(mergeAlerts(polled, 'a', null), [alertFor('b', 'Bao')])
  assert.deepEqual(mergeAlerts(polled, 'a', { childId: 'b', alert: alertFor('b', 'Bao', 'stale') }), [alertFor('b', 'Bao')])
  assert.deepEqual(mergeAlerts(polled, 'a', { childId: 'a', alert: null }), [alertFor('b', 'Bao')])
  assert.deepEqual(mergeAlerts([alertFor('b', 'Bao')], 'a', { childId: 'a', alert: alertFor('a', 'An', 'new') }),
    [alertFor('a', 'An', 'new'), alertFor('b', 'Bao')])
})

test('the delivery status names the browser notification and any fallback email', () => {
  assert.equal(deliveryStatusText({ push: 'WAITING', email: null }), 'Browser notification: waiting to send')
  assert.equal(deliveryStatusText({ push: 'SENT', email: null }), 'Browser notification: sent')
  assert.equal(deliveryStatusText({ push: 'FAILED', email: null }), 'Browser notification: failed')
  assert.equal(deliveryStatusText({ push: 'FAILED', email: 'WAITING' }), 'Browser notification: failed · Email waiting to send')
  assert.equal(deliveryStatusText({ push: 'WAITING', email: 'SENT' }), 'Browser notification: waiting to send · Email sent')
  assert.equal(deliveryStatusText({ push: 'FAILED', email: 'FAILED' }), 'Browser notification: failed · Email failed')
})

test('a protected 401 from a geofence write expires the session', async () => {
  const originalFetch = globalThis.fetch
  const originalWindow = globalThis.window
  const browser = new EventTarget()
  let expired = 0
  browser.addEventListener('clms-session-expired', () => { expired++ })
  globalThis.window = browser
  globalThis.fetch = async () => Response.json({ statusCode: 401 }, { status: 401 })
  try {
    await assert.rejects(api.saveGeofence(childA.id, { type: 'CIRCLE', center: { lat: 0, lon: 0 }, radiusMeters: 1 }), { status: 401 })
    assert.equal(expired, 1)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.window = originalWindow
  }
})

const osmTiles = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const steps = (path) => path.slice(1).map((point, index) => Math.abs(point.lon - path[index].lon))

test('street map tiles follow the OpenStreetMap tile policy and a build can override the URL', () => {
  assert.deepEqual(tileSettings(), {
    url: osmTiles,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  })
  assert.equal(tileSettings('https://tiles.example.test/{z}/{x}/{y}.png').url, 'https://tiles.example.test/{z}/{x}/{y}.png')
  assert.equal(tileSettings(' ').url, osmTiles)
})

test('the map opens on the world without data and otherwise frames the position and geofence', () => {
  assert.deepEqual(initialView([]), { center: { lat: 0, lon: 0 }, zoom: 2 })
  assert.deepEqual(initialView([{ lat: 10.77, lon: 106.66 }, { lat: 10.78, lon: 106.67 }, { lat: 10.775, lon: 106.65 }]),
    { bounds: [{ lat: 10.77, lon: 106.65 }, { lat: 10.78, lon: 106.67 }] })
  assert.deepEqual(initialView([{ lat: 10.77, lon: 106.66 }]), { bounds: [{ lat: 10.77, lon: 106.66 }, { lat: 10.77, lon: 106.66 }] })
})

test('a saved circle across the antimeridian is framed and drawn as one ring', () => {
  const circle = { type: 'CIRCLE', center: { lat: 10, lon: 179.9995 }, radiusMeters: 100 }
  const ring = geofenceBoundary(circle)
  assert.equal(ring.length, 72)
  assert(ring.some(({ lon }) => lon < 0) && ring.every(({ lon }) => lon >= -180 && lon <= 180))
  assert(steps(mapPath(ring)).every((step) => step < 0.01))
  const { bounds: [southWest, northEast] } = initialView(ring)
  assert(northEast.lon - southWest.lon < 0.01 && northEast.lon > 180)
})

test('a four-point geofence across the antimeridian keeps its submitted order and frames a nearby position', () => {
  const points = [{ lat: 10, lon: 179.999 }, { lat: 10, lon: -179.999 }, { lat: 10.001, lon: -179.999 }, { lat: 10.001, lon: 179.999 }]
  const path = mapPath(points)
  assert.deepEqual(path.map(({ lat }) => lat), [10, 10, 10.001, 10.001])
  assert(path[1].lon > path[0].lon && steps(path).every((step) => step < 0.01))
  const { bounds: [southWest, northEast] } = initialView([...points, { lat: 10.0005, lon: -179.9 }])
  assert.equal(southWest.lon, 179.999)
  assert(Math.abs(northEast.lon - 180.1) < 1e-9)
})

test('a position and draft points beside an antimeridian geofence are drawn on the same world copy as the ring', () => {
  const ring = geofenceBoundary({ type: 'CIRCLE', center: { lat: 10, lon: 179.9995 }, radiusMeters: 100 })
  const reference = ring[0].lon
  const position = { lat: 10.0001, lon: -179.9 }
  const drawn = mapPoint(position, reference)
  assert.equal(drawn.lat, position.lat)
  assert(Math.abs(drawn.lon - 180.1) < 1e-9)
  const { bounds: [southWest, northEast] } = initialView([...ring, position], reference)
  assert(drawn.lon >= southWest.lon && drawn.lon <= northEast.lon, 'The framed view contains the drawn position')
  const draft = [{ lat: 10, lon: -179.999 }, { lat: 10.001, lon: 179.999 }]
  assert.deepEqual(mapPath(draft, reference).map(({ lon }) => Math.round(lon * 1000) / 1000), [180.001, 179.999])
  const { bounds: [draftWest, draftEast] } = initialView(draft, reference)
  assert(draftWest.lon > 179.99 && draftEast.lon < 180.01, 'A draft is framed where it is drawn')
  assert.deepEqual(mapPoint({ lat: 10.77, lon: 106.66 }, 106.65), { lat: 10.77, lon: 106.66 })
})

test('centering returns to the latest position at street zoom and labels the marker by freshness', () => {
  const position = { lat: 10.77, lon: 106.66 }
  assert.deepEqual(centerTarget(position, 4), { center: position, zoom: 16 })
  assert.deepEqual(centerTarget(position, 18), { center: position, zoom: 18 })
  assert.equal(markerLabel(true), 'Current location')
  assert.equal(markerLabel(false), 'Last known location')
})

test('times read as a two-digit day, a short English month, and a 24-hour clock in Vietnam time', () => {
  assert.equal(formatTimestamp('2026-01-01T00:00:01.000Z'), '01 Jan 2026, 07:00:01')
  assert.equal(formatTimestamp('2026-09-30T16:59:59.000Z'), '30 Sep 2026, 23:59:59')
  assert.equal(formatTimestamp('2026-12-31T17:00:00.000Z'), '01 Jan 2027, 00:00:00')
  assert.equal(formatTimestamp('not a time'), 'Unavailable timestamp')
})

test('only the shared formatter turns a time into text', async () => {
  const root = join(import.meta.dirname, '..')
  const entries = await readdir(join(root, 'src'), { recursive: true, withFileTypes: true })
  const files = [...entries.filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/')), 'public/sw.js']
  const findings = []
  for (const file of files.filter((name) => name !== 'src/shared/formatTimestamp.ts')) {
    const text = await readFile(join(root, file), 'utf8').catch(() => '')
    if (/DateTimeFormat|toLocale(Date|Time)?String|toUTCString|dateStyle|timeStyle/.test(text)) findings.push(file)
  }
  assert.deepEqual(findings, [])
})

test('a circle draft needs a center in range and a positive radius in meters', () => {
  const blank = draftFromGeofence(null)
  assert.equal(blank.type, 'CIRCLE')
  assert.match(parseDraft(blank).error, /radius greater than 0 meters/)
  const picked = pickDraftPoint(blank, { lat: 10.123456789, lon: 106.987654321 })
  assert.deepEqual(picked.center, { lat: '10.123457', lon: '106.987654' })
  for (const radius of ['0', '-5', 'abc', 'Infinity', ' ']) {
    assert(parseDraft({ ...picked, radius }).error, `radius ${radius} is rejected`)
  }
  assert(parseDraft({ ...picked, radius: '50', center: { lat: '90.1', lon: '0' } }).error)
  assert(parseDraft({ ...picked, radius: '50', center: { lat: '0', lon: '-180.5' } }).error)
  assert.deepEqual(parseDraft({ ...picked, radius: ' 125.5 ' }).geofence, {
    type: 'CIRCLE', center: { lat: 10.123457, lon: 106.987654 }, radiusMeters: 125.5,
  })
})

test('dragging the circle handles moves the center and sets the radius in whole meters', () => {
  const draft = { ...draftFromGeofence(null), center: { lat: '0', lon: '0' }, radius: '250.5' }
  const moved = dragCircleCenter(draft, { lat: 10.123456789, lon: 186.987654321 })
  assert.deepEqual(moved.center, { lat: '10.123457', lon: '-173.012346' })
  assert.equal(moved.radius, '250.5')
  assert.equal(dragCircleEdge(draft, { lat: 0, lon: 0.001 }).radius, '111')
  assert.equal(dragCircleEdge(draft, { lat: 0.01, lon: 0 }).radius, '1112')
  assert.equal(dragCircleEdge(draft, { lat: 0, lon: 0 }).radius, '1')
  assert.deepEqual(dragCircleEdge(draft, { lat: 0, lon: 0.001 }).center, draft.center)
})

test('a destination lies on the circle at its bearing and defaults to due east', () => {
  const oneDegree = 6371008.8 * Math.PI / 180
  const near = (actual, expected) => {
    assert(Math.abs(actual.lat - expected.lat) < 1e-9 && Math.abs(actual.lon - expected.lon) < 1e-9,
      `${JSON.stringify(actual)} is near ${JSON.stringify(expected)}`)
  }
  near(destinationPoint({ lat: 0, lon: 0 }, oneDegree), { lat: 0, lon: 1 })
  near(destinationPoint({ lat: 0, lon: 0 }, oneDegree, 0), { lat: 1, lon: 0 })
  near(destinationPoint({ lat: 0, lon: 179.5 }, oneDegree), { lat: 0, lon: -179.5 })
  assert.equal(bearingDegrees({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }), 0)
  assert.equal(bearingDegrees({ lat: 0, lon: 0 }, { lat: 0, lon: -1 }), 270)
  assert.equal(bearingDegrees({ lat: 0, lon: 0 }, { lat: 0, lon: 0 }), 90)
})

test('picking a circle center fills a 100 m radius only when the radius is not valid', () => {
  const blank = draftFromGeofence(null)
  assert.equal(pickDraftPoint(blank, { lat: 1, lon: 2 }).radius, '100')
  assert.equal(pickDraftPoint({ ...blank, radius: '-3' }, { lat: 1, lon: 2 }).radius, '100')
  assert.equal(pickDraftPoint({ ...blank, radius: '42.5' }, { lat: 1, lon: 2 }).radius, '42.5')
  assert.equal(pickDraftPoint({ ...blank, type: 'POLYGON' }, { lat: 1, lon: 2 }).radius, '')
})

test('a four-point draft fills the selected point from the map and leaves geometry rules to the server', () => {
  let draft = { ...draftFromGeofence(null), type: 'POLYGON' }
  const corners = [{ lat: 1, lon: 1 }, { lat: 2, lon: 2 }, { lat: 1, lon: 2 }, { lat: 2, lon: 1 }]
  for (const corner of corners.slice(0, 3)) draft = pickDraftPoint(draft, corner)
  assert.equal(draft.vertex, 3)
  assert.match(parseDraft(draft).error, /all four points/)
  assert.deepEqual(draftOverlay(draft), {
    area: corners.slice(0, 3), closed: false,
    markers: corners.slice(0, 3).map((point, index) => ({ point, label: String(index + 1) })),
  })
  draft = pickDraftPoint(draft, corners[3])
  assert.equal(draft.vertex, 0)
  assert.deepEqual(parseDraft(draft).geofence, { type: 'POLYGON', points: corners })
  assert.equal(draftOverlay(draft).closed, true)
  const saved = { type: 'POLYGON', points: corners }
  const reloaded = draftFromGeofence(saved)
  assert.deepEqual(parseDraft(reloaded).geofence, saved)
  assert.equal(parseDraft({ ...reloaded, type: 'CIRCLE' }).geofence, undefined)
})

test('the add child page has its own route and title outside the child profile links', () => {
  assert.equal(addChildPath, '/dashboard/add-child')
  assert.equal(pageTitle('/Dashboard/Add-Child/'), 'Add child')
  assert.equal(pageTitle('/dashboard/children/add-child'), 'Child profile')
})

test('creating and renaming share one display name rule', () => {
  assert.equal(validDisplayName('  Minh Anh  '), 'Minh Anh')
  assert.equal(validDisplayName('x'.repeat(100)), 'x'.repeat(100))
  for (const name of ['', '   ', 'x'.repeat(101)]) assert.equal(validDisplayName(name), null)
  assert.equal(invalidDisplayName, 'Enter a display name with 1–100 characters.')
})

test('creating a child posts only the display name to the children collection', async () => {
  const originalFetch = globalThis.fetch
  const requests = []
  const created = { id: 'c', displayName: 'Minh Anh' }
  globalThis.fetch = async (url, options) => {
    requests.push({ url, ...options })
    return Response.json(created, { status: 201 })
  }
  try {
    assert.deepEqual(await api.createChild('Minh Anh'), created)
    assert.deepEqual(requests.map(({ url, method, credentials, cache }) => ({ url, method, credentials, cache })), [
      { url: '/children', method: 'POST', credentials: 'same-origin', cache: 'no-store' },
    ])
    assert.deepEqual(JSON.parse(requests[0].body), { displayName: 'Minh Anh' })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('a created child joins the session list at once and then follows the server order', async () => {
  const created = { id: 'c', displayName: 'An' }
  const reload = deferred()
  const replies = [Promise.resolve([childA]), reload.promise]
  const session = createSessionController({ loadChildren: () => replies.shift() })
  await session.establish()
  const adding = session.addChild(created)
  assert.deepEqual(session.getSnapshot(), { phase: 'authenticated', children: [childA, created] })
  reload.resolve([created, childA])
  await adding
  assert.deepEqual(session.getSnapshot(), { phase: 'authenticated', children: [created, childA] })
})

test('a created child stays listed when the reload fails', async () => {
  const created = { id: 'c', displayName: 'An' }
  const replies = [Promise.resolve([childA]), Promise.reject(new ApiError(500))]
  const session = createSessionController({ loadChildren: () => replies.shift() })
  await session.establish()
  await session.addChild(created)
  assert.deepEqual(session.getSnapshot(), { phase: 'authenticated', children: [childA, created] })
})

test('signing in as a new parent clears the previous profiles when the new session cannot be verified', async () => {
  const replies = [[childA], new ApiError(500), new ApiError(500), [childB]]
  const session = createSessionController({
    loadChildren: async () => {
      const reply = replies.shift()
      if (reply instanceof Error) throw reply
      return reply
    },
  })
  await session.establish()
  await assert.rejects(session.refresh(), { status: 500 })
  assert.deepEqual(session.getSnapshot(), { phase: 'authenticated', children: [childA] })
  await assert.rejects(session.establish(), { status: 500 })
  assert.deepEqual(session.getSnapshot(), { phase: 'error', children: [] })
  await session.establish()
  assert.deepEqual(session.getSnapshot(), { phase: 'authenticated', children: [childB] })
})

test('an older request cannot clear the newer parent session', async () => {
  const first = deferred()
  const replies = [first.promise, Promise.resolve([childB])]
  const session = createSessionController({ loadChildren: () => replies.shift() })
  const oldCheck = session.establish()
  const oldFailure = assert.rejects(oldCheck, { name: 'AbortError' })
  await session.establish()
  first.reject(new ApiError(401))
  await oldFailure
  assert.deepEqual(session.getSnapshot(), { phase: 'authenticated', children: [childB] })
})

test('a protected 401 expires the session while wrong sign-in credentials stay in the form', async () => {
  const originalFetch = globalThis.fetch
  const originalWindow = globalThis.window
  const browser = new EventTarget()
  let expired = 0
  browser.addEventListener('clms-session-expired', () => { expired++ })
  globalThis.window = browser
  globalThis.fetch = async () => Response.json({ statusCode: 401 }, { status: 401 })
  try {
    await assert.rejects(api.login('parent@example.test', 'invalid-password'), { status: 401 })
    assert.equal(expired, 0)
    await assert.rejects(api.children(), { status: 401 })
    assert.equal(expired, 1)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.window = originalWindow
  }
})

test('the website source carries no developer details', async () => {
  const root = join(import.meta.dirname, '..')
  const entries = await readdir(join(root, 'src'), { recursive: true, withFileTypes: true })
  const files = [join(root, 'index.html'), ...entries.filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))]
  const findings = []
  for (const file of files) {
    const lines = (await readFile(file, 'utf8')).split('\n')
    lines.forEach((line, index) => {
      if (/^\s*import\b/.test(line)) return
      for (const detail of excludedIn(line, { source: true })) {
        findings.push(`${relative(root, file).replaceAll('\\', '/')}:${index + 1} ${detail}`)
      }
    })
  }
  assert.deepEqual(findings, [])
})

test('the design tokens meet WCAG AA contrast for text, controls, and focus', async () => {
  const tokens = await readTokens(join(import.meta.dirname, '..'))
  const failures = []
  for (const [pairs, minimum] of [[textPairs, 4.5], [nonTextPairs, 3]]) {
    for (const [foreground, background] of pairs) {
      const ratio = tokens[foreground] && tokens[background] ? contrast(tokens[foreground], tokens[background]) : 0
      if (ratio < minimum) failures.push(`${foreground} on ${background}: ${ratio.toFixed(2)} < ${minimum}`)
    }
  }
  assert.deepEqual(failures, [])
})

test('only the token stylesheet declares colours', async () => {
  const root = join(import.meta.dirname, '..')
  const entries = await readdir(join(root, 'src'), { recursive: true, withFileTypes: true })
  const findings = []
  for (const entry of entries.filter((item) => item.isFile() && /\.(css|tsx?)$/.test(item.name))) {
    const file = relative(root, join(entry.parentPath, entry.name)).split(sep).join('/')
    if (file === tokenFile) continue
    const lines = (await readFile(join(root, file), 'utf8')).split('\n')
    lines.forEach((line, index) => {
      if (/^\s*import\b/.test(line)) return
      if (rawColour.test(line) || namedColour.test(line)) findings.push(`${file}:${index + 1}`)
    })
  }
  assert.deepEqual(findings, [])
})

test('monitoring view shows an interruption warning only from a current monitored snapshot', () => {
  const warning = { id: 'warning-1', startedAt: '2026-01-01T00:00:06.000Z', lastUpdatedAt: '2026-01-01T00:00:00.000Z' }
  const snapshot = { childId: 'child-1', geofence: null, monitoringEnabled: true, result: 'UNKNOWN', activeAlert: null, monitoringWarning: warning }
  assert.deepEqual(monitoringView({ snapshot, refreshFailed: false, fresh: false, resultFresh: false }), { result: 'UNKNOWN', alert: null, warning })
  assert.equal(monitoringView({ snapshot, refreshFailed: true, fresh: false, resultFresh: false }).warning, null)
  assert.equal(monitoringView({ snapshot: { ...snapshot, monitoringEnabled: false }, refreshFailed: false, fresh: false, resultFresh: false }).warning, null)
  assert.equal(monitoringView({ snapshot: { ...snapshot, monitoringWarning: null }, refreshFailed: false, fresh: false, resultFresh: false }).warning, null)
  assert.equal(monitoringView({ snapshot: null, refreshFailed: false, fresh: false, resultFresh: false }).warning, null)
})

test('monitoring view shows INSIDE or OUTSIDE only while the result, the location, and the last read are all current', () => {
  const alert = { id: 'alert', childId: 'child-1', location: { lat: 1, lon: 2, updatedAt: '2026-01-01T00:00:00.000Z' } }
  const inside = { childId: 'child-1', geofence: null, monitoringEnabled: true, result: 'INSIDE', activeAlert: null, monitoringWarning: null }
  const outside = { ...inside, result: 'OUTSIDE', activeAlert: alert }
  const current = { refreshFailed: false, fresh: true, resultFresh: true }
  assert.equal(monitoringView({ snapshot: inside, ...current }).result, 'INSIDE')
  assert.deepEqual(monitoringView({ snapshot: outside, ...current }), { result: 'OUTSIDE', alert, warning: null })
  for (const stale of [{ resultFresh: false }, { fresh: false }, { refreshFailed: true }]) {
    assert.equal(monitoringView({ snapshot: inside, ...current, ...stale }).result, 'UNKNOWN')
    assert.deepEqual(monitoringView({ snapshot: outside, ...current, ...stale }), { result: 'UNKNOWN', alert: null, warning: null })
  }
})
