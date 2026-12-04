import assert from 'node:assert/strict'
import { test } from 'node:test'
import { api, ApiError, errorText } from '../src/shared/api/client.ts'
import { createSessionController } from '../src/shared/sessionController.ts'
import { childProfilePath, pageTitle } from '../src/app/navigation.ts'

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
  const location = { childId: id, locationStatus: 'UNAVAILABLE', location: null }
  const requests = []
  globalThis.fetch = async (path, options) => {
    requests.push({ path, ...options })
    return Response.json(path.endsWith('/location') ? location : { pairing })
  }
  try {
    assert.deepEqual(await api.pairing(id), pairing)
    assert.deepEqual(await api.pair(id, '0123456789AB'), pairing)
    assert.deepEqual(await api.location(id), { report: location, freshForMs: null })
    assert.deepEqual(requests.map(({ path, method, credentials, body }) => ({ path, method, credentials, body })), [
      { path: '/children/child%2Fa%3F/pairing', method: 'GET', credentials: 'same-origin', body: undefined },
      { path: '/children/child%2Fa%3F/pairing', method: 'POST', credentials: 'same-origin', body: '{"code":"0123456789AB"}' },
      { path: '/children/child%2Fa%3F/location', method: 'GET', credentials: 'same-origin', body: undefined },
    ])
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('the location fallback uses server time and preserves the Cloud timestamp', async () => {
  const originalFetch = globalThis.fetch
  const report = {
    childId: childA.id, locationStatus: 'FRESH', location: { lat: 10.77, lon: 106.66, updatedAt: '2026-01-01T00:00:00.125Z' },
  }
  globalThis.fetch = async () => Response.json(report, { headers: { Date: 'Thu, 01 Jan 2026 00:00:04 GMT' } })
  try {
    assert.deepEqual(await api.location(childA.id), { report, freshForMs: 1126 })
  } finally {
    globalThis.fetch = originalFetch
  }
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
  const snapshot = { childId: id, geofence: circle, monitoringEnabled: true, result: 'UNKNOWN', activeAlert: null }
  const requests = []
  globalThis.fetch = async (path, options) => {
    requests.push({ path, ...options })
    return Response.json(snapshot)
  }
  try {
    assert.deepEqual(await api.geofence(id), snapshot)
    assert.deepEqual(await api.saveGeofence(id, circle), snapshot)
    assert.deepEqual(await api.setMonitoring(id, true), snapshot)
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
  assert.equal(errorText(new ApiError(409)), 'Save a geofence before turning monitoring on.')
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
