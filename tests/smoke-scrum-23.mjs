import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { withDemoBrowser } from './demo-browser.mjs'

const deviceId = randomUUID()
const thingId = randomUUID()
const token = randomBytes(32).toString('base64url')
const password = 'Fictitious-demo-password-123'
const warningSelector = JSON.stringify('[aria-label="Location updates stopped"]')
const webhookEnv = { CLMS_ARDUINO_WEBHOOK_TOKEN: token, CLMS_ARDUINO_WEBHOOK_DEVICE_ID: deviceId }

async function registerParents(origin) {
  const emails = [`parent-a-${randomUUID()}@example.test`, `parent-b-${randomUUID()}@example.test`]
  for (const email of emails) {
    const response = await fetch(`${origin}/auth/register`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    assert.equal(response.status, 201)
  }
  return emails
}

async function signIn({ onPage, fill, click }, email) {
  await onPage('/login')
  await fill('email', email)
  await fill('password', password)
  await click('Sign in')
  await onPage('/dashboard')
}

await withDemoBrowser(async (browser) => {
  const { apiOrigin, backend, origin, runCli, evaluate, wait, waitText, go, onPage, send } = browser
  const [emailA, emailB] = await registerParents(origin)
  runCli('seed-demo-children', emailA, emailB)
  await go('/login')
  await signIn(browser, emailA)

  const profilePath = await evaluate('document.querySelector(\'a[href^="/dashboard/children/"]\').pathname')
  const childId = decodeURIComponent(profilePath.split('/').at(-1))
  const childPath = `/children/${encodeURIComponent(childId)}`
  const writeFromPage = (method, path, body) => evaluate(`fetch(${JSON.stringify(path)}, {
    method: ${JSON.stringify(method)}, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${JSON.stringify(body)}),
  }).then(response => response.status)`)
  const fixture = JSON.parse(await readFile(join(backend, 'test/fixtures/arduino-gps-webhook.json'), 'utf8'))
  const reportGps = async (lat, lon) => {
    await new Promise((done) => setTimeout(done, 20))
    const updatedAt = new Date(Date.now() - 20).toISOString()
    const payload = { ...fixture, event_id: randomUUID(), device_id: deviceId, thing_id: thingId,
      values: fixture.values.map((item) => item.name === 'Gps' ? { ...item, value: { lat, lon }, updated_at: updatedAt } : item) }
    const response = await fetch(`${apiOrigin}/webhooks/arduino/gps/${token}`, {
      method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' },
    })
    assert.equal(response.status, 204)
    return updatedAt
  }
  const warningNotice = () => evaluate(`(() => {
    const node = document.querySelector(${warningSelector})
    return node && {
      text: node.innerText.trim().replace(/\\s+/g, ' '),
      times: [...node.querySelectorAll('time')].map((time) => time.getAttribute('datetime')),
      role: node.getAttribute('role'),
      inAlertBar: Boolean(node.closest('[aria-label="Out-of-area alerts"]')),
    }
  })()`)
  const waitWarning = (shown) => wait(`Boolean(document.querySelector(${warningSelector})) === ${shown}`,
    shown ? 'the interruption warning' : 'the interruption warning to clear')

  assert.equal(await writeFromPage('PUT', `${childPath}/geofence`, { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }), 200)
  const code = runCli('issue-pairing-code', childId, deviceId, thingId)
  assert.equal(await writeFromPage('POST', `${childPath}/pairing`, { code }), 201)
  const lastUpdate = await reportGps(10.7701, 106.6601)
  assert.equal(await writeFromPage('PUT', `${childPath}/geofence/monitoring`, { enabled: true }), 200)
  await go(profilePath)
  await onPage(profilePath)
  await waitText('Inside allowed area')
  assert.equal(await warningNotice(), null, 'No warning shows while reports are fresh')

  await waitWarning(true)
  const shown = await warningNotice()
  assert(shown.text.startsWith('Location updates stopped'), 'The warning has its title')
  assert(shown.text.includes('CLMS cannot tell where Demo Child A is now.'), 'The warning names the child')
  assert(shown.text.includes('Last update'), 'The warning gives the last update time')
  assert(shown.text.includes('Warning started'), 'The warning gives its start time')
  assert.equal(shown.times[0], lastUpdate)
  assert.equal(shown.role, 'alert')
  assert.equal(shown.inAlertBar, false, 'The warning is apart from the out-of-area alert bar')
  assert.doesNotMatch(shown.text, /\bsafe\b|inside/i)
  await waitText('Unknown')
  await waitText('Last known location')
  console.log('PASS warning: after reports stop, the profile shows the interruption warning with the child, last update, and start time.')

  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
  assert.deepEqual(await evaluate(`(() => {
    const notice = document.querySelector(${warningSelector})
    const inside = [...notice.querySelectorAll('*')].every((node) => node.getBoundingClientRect().right <= innerWidth)
    return { inside, overflow: document.documentElement.scrollWidth > innerWidth }
  })()`), { inside: true, overflow: false })
  await send('Emulation.clearDeviceMetricsOverride')
  console.log('PASS 390 px: the warning fits a phone screen.')

  await reportGps(10.7701, 106.6601)
  await waitWarning(false)
  await waitText('Inside allowed area')
  console.log('PASS recovery: a fresh report removes the warning.')

  await waitWarning(true)
  assert.equal(await writeFromPage('PUT', `${childPath}/geofence/monitoring`, { enabled: false }), 200)
  await waitWarning(false)
  await waitText('Monitoring off')
  console.log('PASS monitoring off: turning monitoring off removes the warning.')

  assert.equal(await writeFromPage('PUT', `${childPath}/geofence/monitoring`, { enabled: true }), 200)
  await waitWarning(true)
  await evaluate(`(() => {
    const fetchFromBrowser = window.fetch
    window.fetch = (path, options) => String(path).endsWith('/geofence') ? Promise.reject(new TypeError('Geofence unavailable')) : fetchFromBrowser(path, options)
  })()`)
  await waitWarning(false)
  await waitText('Monitoring status could not be refreshed')
  console.log('PASS refresh failure: a failed refresh hides the warning behind the retry notice.')
}, webhookEnv, { watchdog: true })

await withDemoBrowser(async (browser) => {
  const { events, origin, send, evaluate, go } = browser
  await go('/login')
  await evaluate(`navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(() => true)`)
  await send('ServiceWorker.enable')
  let registrationId
  for (let attempt = 0; attempt < 50 && !registrationId; attempt++) {
    registrationId = events.filter(({ method }) => method === 'ServiceWorker.workerRegistrationUpdated')
      .flatMap(({ params }) => params.registrations)
      .find(({ scopeURL, isDeleted }) => scopeURL === `${origin}/` && !isDeleted)?.registrationId
    if (!registrationId) await new Promise((done) => setTimeout(done, 100))
  }
  assert(registrationId, 'The service worker registration is visible to DevTools')
  const { targetInfos } = await send('Target.getTargets')
  const worker = targetInfos.find(({ type, url }) => type === 'service_worker' && url === `${origin}/sw.js`)
  assert(worker, 'The service worker is running')
  const { sessionId } = await send('Target.attachToTarget', { targetId: worker.targetId, flatten: true })
  const inWorker = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
    return result.result.value
  }
  await inWorker(`(() => {
    self.registration.showNotification = async (title, options) => {
      self.shownNotification = { title, ...options }
    }
  })()`)
  const deliver = async (message) => {
    await inWorker('self.shownNotification = undefined')
    await send('ServiceWorker.deliverPushMessage', { origin, registrationId, data: JSON.stringify(message) })
    let shown
    for (let attempt = 0; attempt < 50 && !shown; attempt++) {
      shown = await inWorker('self.shownNotification')
      if (!shown) await new Promise((done) => setTimeout(done, 100))
    }
    return shown
  }

  const warning = { kind: 'GPS_LOSS', warningId: randomUUID(), childId: 'child/a?', childName: 'Demo Child A', lastUpdatedAt: '2026-01-01T03:04:05.000Z', lat: 10.8, lon: 106.7 }
  assert.deepEqual(await deliver(warning), {
    title: 'Location updates stopped for Demo Child A',
    body: 'Last update 01 Jan 2026, 10:04:05.\nLast known location: 10.8, 106.7\nCLMS cannot tell where Demo Child A is now.',
    tag: warning.warningId,
    requireInteraction: true,
    data: { url: '/dashboard/children/child%2Fa%3F' },
  })
  assert.deepEqual(await deliver({ ...warning, lastUpdatedAt: null, lat: null, lon: null }), {
    title: 'Location updates stopped for Demo Child A',
    body: 'No location has been received.\nCLMS cannot tell where Demo Child A is now.',
    tag: warning.warningId,
    requireInteraction: true,
    data: { url: '/dashboard/children/child%2Fa%3F' },
  })
  const alert = { kind: 'OUT_OF_AREA', alertId: randomUUID(), childId: 'child-b', childName: 'Demo Child B', lat: 10.8, lon: 106.7, updatedAt: '2026-01-01T03:04:05.000Z' }
  assert.equal((await deliver(alert)).title, 'Demo Child B is outside the allowed area')
  await send('Target.detachFromTarget', { sessionId })
  console.log('PASS push: a GPS loss push shows a persistent notification naming the child and last update, linked to the profile.')
})
