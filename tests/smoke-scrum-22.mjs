import assert from 'node:assert/strict'
import { createECDH, randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { cardGap, withDemoBrowser } from './demo-browser.mjs'

const deviceId = randomUUID()
const thingId = randomUUID()
const token = randomBytes(32).toString('base64url')
const password = 'Fictitious-demo-password-123'
const bannerSelector = JSON.stringify('[aria-label="Out-of-area alert"]')
const webhookEnv = { CLMS_ARDUINO_WEBHOOK_TOKEN: token, CLMS_ARDUINO_WEBHOOK_DEVICE_ID: deviceId }

function vapidKeys() {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  const privateKey = ecdh.getPrivateKey()
  return {
    CLMS_WEB_PUSH_PUBLIC_KEY: ecdh.getPublicKey('base64url'),
    CLMS_WEB_PUSH_PRIVATE_KEY: Buffer.concat([Buffer.alloc(32 - privateKey.length), privateKey]).toString('base64url'),
    CLMS_WEB_PUSH_SUBJECT: 'mailto:operator@example.test',
  }
}

const fakePushManager = `(() => {
  const storeKey = 'clms-smoke-push'
  const encode = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '')
  const restore = (saved) => ({
    endpoint: saved.endpoint,
    options: { applicationServerKey: Uint8Array.from(saved.serverKey).buffer, userVisibleOnly: true },
    toJSON: () => ({ endpoint: saved.endpoint, expirationTime: null, keys: saved.keys }),
    unsubscribe: async () => { localStorage.removeItem(storeKey); return true },
  })
  window.permissionRequests = 0
  const requestPermission = Notification.requestPermission.bind(Notification)
  Notification.requestPermission = (...args) => { window.permissionRequests++; return requestPermission(...args) }
  PushManager.prototype.subscribe = async function (options) {
    const saved = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/smoke-' + crypto.randomUUID(),
      serverKey: [...new Uint8Array(options.applicationServerKey)],
      keys: { p256dh: encode([4, ...crypto.getRandomValues(new Uint8Array(64))]), auth: encode(crypto.getRandomValues(new Uint8Array(16))) },
    }
    localStorage.setItem(storeKey, JSON.stringify(saved))
    return restore(saved)
  }
  PushManager.prototype.getSubscription = async function () {
    const saved = localStorage.getItem(storeKey)
    return saved ? restore(JSON.parse(saved)) : null
  }
})()`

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

function signInWith({ onPage, fill, click }) {
  return async (email) => {
    await onPage('/login')
    await fill('email', email)
    await fill('password', password)
    await click('Sign in')
    await onPage('/dashboard')
  }
}

await withDemoBrowser(async (browser) => {
  const { apiOrigin, backend, origin, runCli, evaluate, wait, waitText, go, onPage, click } = browser
  const [emailA, emailB] = await registerParents(origin)
  runCli('seed-demo-children', emailA, emailB)
  const signIn = signInWith(browser)

  await go('/login')
  await signIn(emailA)
  await waitText('Browser notifications are not available right now. Alerts still show on this website.')
  assert.equal(await evaluate(`[...document.querySelectorAll('button')].some((node) => node.textContent.includes('Turn on notifications'))`), false)
  assert.ok(await evaluate(cardGap()) >= 12, 'the overview separates the child profiles from the notifications card')
  console.log('PASS unavailable: without push keys the overview says notifications are unavailable and offers no control.')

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
  const banners = () => evaluate(`[...document.querySelectorAll(${bannerSelector})].map((node) => ({
    text: node.innerText.trim().replace(/\\s+/g, ' '),
    time: node.querySelector('time')?.getAttribute('datetime'),
    link: node.querySelector('a')?.getAttribute('href') ?? null,
  }))`)
  const waitBanners = (count) => wait(`document.querySelectorAll(${bannerSelector}).length === ${count}`, `${count} out-of-area alerts`)

  assert.equal(await writeFromPage('PUT', `${childPath}/geofence`, { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }), 200)
  const code = runCli('issue-pairing-code', childId, deviceId, thingId)
  assert.equal(await writeFromPage('POST', `${childPath}/pairing`, { code }), 201)
  assert.equal(await writeFromPage('PUT', `${childPath}/geofence/monitoring`, { enabled: true }), 200)
  const keepOutside = setInterval(() => void reportGps(10.8, 106.7).catch(() => undefined), 1500)
  try {
    const openedAt = await reportGps(10.8, 106.7)
    await waitBanners(1)
    const [onOverview] = await banners()
    assert(onOverview.text.includes('Demo Child A is outside the allowed area'), 'The alert bar names the child')
    assert(onOverview.text.includes('10.8, 106.7'), 'The alert bar gives the position that opened the alert')
    assert.equal(onOverview.time, openedAt)
    assert.equal(onOverview.link, profilePath)
    const placement = await evaluate(`(() => {
      const bar = document.querySelector('[aria-label="Out-of-area alerts"]')
      return { position: getComputedStyle(bar).position, beforeTitle: Boolean(bar.compareDocumentPosition(document.querySelector('h1')) & Node.DOCUMENT_POSITION_FOLLOWING) }
    })()`)
    assert.deepEqual(placement, { position: 'sticky', beforeTitle: true })

    await click('View profile')
    await onPage(profilePath)
    await waitText('Edit allowed area')
    await waitBanners(1)
    const [onProfile] = await banners()
    assert.equal(onProfile.link, null, 'The profile of the same child offers no View profile link')
    assert.equal(onProfile.time, openedAt)

    await go('/dashboard')
    await onPage('/dashboard')
    await waitBanners(1)
    await evaluate(`(() => {
      const fetchFromBrowser = window.fetch
      window.fetch = (path, options) => path === '/notifications/alerts' ? Promise.reject(new TypeError('Alerts unavailable')) : fetchFromBrowser(path, options)
    })()`)
    await waitBanners(0)
    console.log('PASS bar: an open alert shows in a sticky bar on the overview and the profile, and a failed refresh hides it.')
  } finally {
    clearInterval(keepOutside)
  }

  await go('/dashboard')
  await onPage('/dashboard')
  await waitBanners(1)
  await reportGps(10.7701, 106.6601)
  await waitBanners(0)
  await click('Sign out')
  await onPage('/login')
  await signIn(emailB)
  await waitText('Demo Child B')
  await reportGps(10.8, 106.7)
  await new Promise((done) => setTimeout(done, 2500))
  assert.equal((await banners()).length, 0, 'Another parent never sees the alert')
  console.log('PASS bar ownership: a return clears the bar, and another parent sees no alert.')
}, webhookEnv)

await withDemoBrowser(async (browser) => {
  const { databasePath, events, origin, runCli, send, evaluate, wait, waitText, go, onPage, click } = browser
  const [emailA, emailB] = await registerParents(origin)
  runCli('seed-demo-children', emailA, emailB)
  const signIn = signInWith(browser)
  const subscriptions = () => {
    const database = new DatabaseSync(databasePath, { readOnly: true })
    try {
      return database.prepare(`SELECT parent.email, subscription.endpoint FROM push_subscriptions AS subscription
        JOIN parents AS parent ON parent.id = subscription.parent_id`).all().map((row) => ({ ...row }))
    } finally {
      database.close()
    }
  }
  const browserSubscription = () => evaluate(`navigator.serviceWorker.getRegistration('/sw.js')
    .then((registration) => registration ? registration.pushManager.getSubscription() : null)
    .then((subscription) => subscription?.endpoint ?? null)`)

  await send('Page.addScriptToEvaluateOnNewDocument', { source: fakePushManager })
  await go('/login')
  await signIn(emailA)
  await waitText('Get a notification in this browser when a child leaves the allowed area, even when this website is closed.')
  assert.equal(await evaluate('window.permissionRequests'), 0, 'Opening the overview never asks for permission')
  assert.equal(await evaluate(`navigator.serviceWorker.getRegistrations().then((list) => list.length)`), 0)
  await send('Browser.grantPermissions', { origin, permissions: ['notifications'] })
  await click('Turn on notifications')
  await waitText('Notifications are on for this browser.')
  assert.equal(await evaluate('window.permissionRequests'), 1, 'Turning on asks for permission once')
  const endpoint = await browserSubscription()
  assert.match(endpoint, /^https:\/\/fcm\.googleapis\.com\/fcm\/send\/smoke-/)
  assert.deepEqual(subscriptions(), [{ email: emailA, endpoint }])
  await go('/dashboard')
  await onPage('/dashboard')
  await waitText('Notifications are on for this browser.')
  console.log('PASS enable: the permission prompt follows the click, and the browser is registered for the signed-in parent.')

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
  const alert = { alertId: randomUUID(), childId: 'child/a?', childName: 'Demo Child A', lat: 10.8, lon: 106.7, updatedAt: '2026-01-01T03:04:05.000Z' }
  await send('ServiceWorker.deliverPushMessage', { origin, registrationId, data: JSON.stringify(alert) })
  let shown
  for (let attempt = 0; attempt < 50 && !shown; attempt++) {
    shown = await inWorker('self.shownNotification')
    if (!shown) await new Promise((done) => setTimeout(done, 100))
  }
  await send('Target.detachFromTarget', { sessionId })
  assert.deepEqual(shown, {
    title: 'Demo Child A is outside the allowed area',
    body: 'Location when the alert started: 10.8, 106.7\nReported 1 Jan 2026, 10:04:05 (GMT+7)',
    tag: alert.alertId,
    requireInteraction: true,
    data: { url: '/dashboard/children/child%2Fa%3F' },
  })
  console.log('PASS push: a push message shows a persistent notification naming the child, position, and time, linked to the profile.')

  await click('Turn off notifications')
  await waitText('Get a notification in this browser when a child leaves the allowed area, even when this website is closed.')
  assert.equal(await browserSubscription(), null)
  assert.deepEqual(subscriptions(), [])
  console.log('PASS turn off: turning off removes the browser on the server and in the browser.')

  await click('Turn on notifications')
  await waitText('Notifications are on for this browser.')
  assert.equal(subscriptions().length, 1)
  await click('Sign out')
  await onPage('/login')
  assert.equal(await browserSubscription(), null)
  assert.deepEqual(subscriptions(), [])
  console.log('PASS sign out: signing out removes this browser’s notifications.')

  await send('Browser.setPermission', { permission: { name: 'notifications' }, setting: 'denied', origin })
  await signIn(emailB)
  await waitText('Notifications are blocked for this website in this browser. Alerts still show on this website.')
  await waitText('Open the site settings from the icon next to the address bar, set Notifications to Allow, then reload this page.')
  assert.equal(await evaluate(`[...document.querySelectorAll('button')].some((node) => node.textContent.includes('Turn on notifications'))`), false)
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
  assert.deepEqual(await evaluate(`(() => {
    const card = [...document.querySelectorAll('h2')].find((node) => node.textContent === 'Browser notifications').closest('section, article, div')
    const inside = [...card.querySelectorAll('*')].every((node) => node.getBoundingClientRect().right <= innerWidth)
    return { inside, overflow: document.documentElement.scrollWidth > innerWidth }
  })()`), { inside: true, overflow: false })
  await send('Emulation.clearDeviceMetricsOverride')
  await send('Browser.resetPermissions')
  console.log('PASS blocked: a denied permission explains how to allow notifications again, and the card fits 390 px.')
}, vapidKeys())
