import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gpsMovePacer, withDemoBrowser } from './demo-browser.mjs'

const deviceId = randomUUID()
const thingId = randomUUID()
const token = randomBytes(32).toString('base64url')
const stages = ['banner', 'episode', 'expiry', 'controls', 'access']
const through = process.argv[2] ?? stages.at(-1)
assert(stages.includes(through))
const reached = (stage) => stages.indexOf(through) >= stages.indexOf(stage)

const bannerSelector = '[aria-label="Out-of-area alert"]'
const banner = JSON.stringify(bannerSelector)
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

await withDemoBrowser(async ({ apiOrigin, backend, origin, runCli, evaluate, wait, waitText, go, onPage, fill, click, send }) => {
  const emailA = `parent-a-${randomUUID()}@example.test`
  const emailB = `parent-b-${randomUUID()}@example.test`
  const password = 'Fictitious-demo-password-123'
  for (const email of [emailA, emailB]) {
    const response = await fetch(`${origin}/auth/register`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    assert.equal(response.status, 201)
  }
  runCli('seed-demo-children', emailA, emailB)

  const signIn = async (email) => {
    await onPage('/login')
    await fill('email', email)
    await fill('password', password)
    await click('Sign in')
    await onPage('/dashboard')
  }
  const waitStatus = (expected) => wait(`document.querySelector('[aria-label="Monitoring status"]')?.innerText.trim().replace(/\\s+/g, " ") === ${JSON.stringify(expected)}`,
    `monitoring status ${expected}`)
  const bannerCount = () => evaluate(`document.querySelectorAll(${banner}).length`)
  const bannerView = () => evaluate(`(() => {
    const node = document.querySelector(${banner})
    return node && { text: node.innerText.trim().replace(/\\s+/g, " "), time: node.querySelector('time')?.getAttribute('datetime') }
  })()`)
  const waitBanner = () => wait(`Boolean(document.querySelector(${banner}))`, 'out-of-area banner')
  const waitNoBanner = () => wait(`!document.querySelector(${banner})`, 'no out-of-area banner')

  await go('/login')
  await signIn(emailA)
  await waitText('Demo Child A')
  const profilePath = await evaluate('document.querySelector(\'a[href^="/dashboard/children/"]\').pathname')
  const childId = decodeURIComponent(profilePath.split('/').at(-1))
  const childPath = `/children/${encodeURIComponent(childId)}`
  const geofencePath = `${childPath}/geofence`
  const readSnapshot = () => evaluate(`fetch(${JSON.stringify(geofencePath)}).then(response => response.json())`)
  const writeFromPage = (method, path, body) => evaluate(`fetch(${JSON.stringify(path)}, {
    method: ${JSON.stringify(method)}, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${JSON.stringify(body)}),
  }).then(response => response.status)`)

  const fixture = JSON.parse(await readFile(join(backend, 'test/fixtures/arduino-gps-webhook.json'), 'utf8'))
  const paceGpsMove = gpsMovePacer()
  const reportGps = async (lat, lon) => {
    await paceGpsMove(lat, lon)
    await pause(20)
    const updatedAt = new Date(Date.now() - 20).toISOString()
    const payload = { ...fixture, event_id: randomUUID(), device_id: deviceId, thing_id: thingId,
      values: fixture.values.map((item) => item.name === 'Gps' ? { ...item, value: { lat, lon }, updated_at: updatedAt } : item) }
    const response = await fetch(`${apiOrigin}/webhooks/arduino/gps/${token}`, {
      method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' },
    })
    assert.equal(response.status, 204)
    return updatedAt
  }
  const inside = [10.7701, 106.6601]
  const stubGeofenceReads = (response) => evaluate(`(() => {
    const fetchFromBrowser = window.fetch
    const stalled = []
    window.fetch = (path, options) => path === ${JSON.stringify(geofencePath)} && options?.method === 'GET'
      ? ${response} : fetchFromBrowser(path, options)
    window.restoreFetch = () => {
      window.fetch = fetchFromBrowser
      stalled.forEach((reject) => reject(new TypeError('Geofence read released')))
    }
  })()`)
  const statusWithoutBanner = async (expected) => {
    await waitStatus(expected)
    assert.equal(await bannerCount(), 0, `No banner while the page shows ${expected}`)
  }
  const currentAlert = async (lat, lon) => {
    await reportGps(lat, lon)
    return (await readSnapshot()).activeAlert
  }
  const watchFrames = () => evaluate(`(() => {
    window.mismatchedFrames = []
    const watch = () => {
      const status = document.querySelector('[aria-label="Monitoring status"]')?.innerText ?? ''
      if (status.includes('Outside allowed area') !== Boolean(document.querySelector(${banner}))) window.mismatchedFrames.push(status)
      requestAnimationFrame(watch)
    }
    requestAnimationFrame(watch)
  })()`)
  const assertFramesAgree = async () => assert.deepEqual(await evaluate('window.mismatchedFrames'), [],
    'Every painted frame shows the banner exactly when the status reads Outside allowed area')
  const assertNoReassurance = async () => assert.equal(await evaluate('document.body.innerText.toLowerCase().includes("safe")'), false,
    'The page never describes the child as safe')

  assert.equal(await writeFromPage('PUT', geofencePath, { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }), 200)
  const code = runCli('issue-pairing-code', childId, deviceId, thingId)
  assert.equal(await writeFromPage('POST', `${childPath}/pairing`, { code }), 201)
  await click('Open profile')
  await onPage(profilePath)
  await waitText('Edit allowed area')
  await watchFrames()
  await click('Turn monitoring on')
  await waitStatus('Monitoring on Unknown')
  await reportGps(...inside)
  await waitStatus('Monitoring on Inside allowed area')
  assert.equal(await bannerCount(), 0)

  const openedAt = await reportGps(10.8, 106.7)
  await waitStatus('Monitoring on Outside allowed area')
  await waitBanner()
  const firstAlert = (await readSnapshot()).activeAlert
  assert.equal(firstAlert.location.updatedAt, openedAt)
  const firstBanner = await bannerView()
  assert(firstBanner.text.includes('Demo Child A'), 'The banner names the child')
  assert(firstBanner.text.includes('10.8, 106.7'), 'The banner gives the position that opened the alert')
  assert.equal(firstBanner.time, openedAt)
  assert.equal(await evaluate(`Boolean(document.querySelector(${banner}).compareDocumentPosition(document.querySelector('input[name=displayName]')) & Node.DOCUMENT_POSITION_FOLLOWING)`), true,
    'The banner sits above the profile cards')
  await reportGps(10.81, 106.71)
  await reportGps(10.82, 106.72)
  await waitText('10.82, 106.72')
  assert.equal((await readSnapshot()).activeAlert.id, firstAlert.id)
  assert.deepEqual(await bannerView(), firstBanner)
  assert.equal(await bannerCount(), 1)
  await assertFramesAgree()
  console.log('PASS banner: a confirmed exit shows one banner at the top with the child, opening position, and time, unchanged by later outside reports.')
  if (!reached('episode')) return

  await reportGps(...inside)
  await waitStatus('Monitoring on Inside allowed area')
  await waitNoBanner()
  await assertNoReassurance()
  assert.equal((await readSnapshot()).activeAlert, null)
  const reopenedAt = await reportGps(10.83, 106.73)
  await waitStatus('Monitoring on Outside allowed area')
  await waitBanner()
  const secondAlert = (await readSnapshot()).activeAlert
  assert.notEqual(secondAlert.id, firstAlert.id)
  const secondBanner = await bannerView()
  assert.equal(secondBanner.time, reopenedAt)
  assert.notEqual(secondBanner.time, firstBanner.time)
  assert(secondBanner.text.includes('10.83, 106.73'), 'The new banner gives the position that opened the new alert')
  assert.equal(await bannerCount(), 1)
  await assertFramesAgree()
  console.log('PASS episode: an inside report clears the banner, and the next exit shows a new alert with its own position and time.')
  if (!reached('expiry')) return

  const replayed = await readSnapshot()
  assert.equal(replayed.activeAlert.id, secondAlert.id)
  await stubGeofenceReads(`Promise.resolve(Response.json(${JSON.stringify(replayed)}))`)
  await statusWithoutBanner('Monitoring on Unknown')
  await evaluate('window.restoreFetch()')
  await waitText('Last known location')
  await assertNoReassurance()
  assert.equal(await evaluate(`Boolean(document.querySelector('time[datetime="${reopenedAt}"]:not(${bannerSelector} time)'))`), true,
    'The last known marker keeps its timestamp')
  assert.deepEqual(await readSnapshot().then(({ result, activeAlert }) => ({ result, activeAlert })), { result: 'UNKNOWN', activeAlert: null })
  await reportGps(10.84, 106.74)
  await waitStatus('Monitoring on Outside allowed area')
  await waitBanner()
  assert.equal((await readSnapshot()).activeAlert.id, secondAlert.id)
  assert.deepEqual(await bannerView(), secondBanner)
  await assertFramesAgree()
  console.log('PASS expiry: expired GPS shows Unknown and the last known marker without a banner, and a fresh outside report restores the same alert.')
  if (!reached('controls')) return

  await stubGeofenceReads('Promise.reject(new TypeError("Geofence read interrupted"))')
  await reportGps(10.84, 106.74)
  await waitText('Monitoring status could not be refreshed.')
  await statusWithoutBanner('Monitoring on Unknown')
  assert.equal((await currentAlert(10.84, 106.74)).id, secondAlert.id, 'The server still holds the alert while the page cannot refresh')
  await evaluate('window.restoreFetch()')
  await waitBanner()
  assert.equal((await currentAlert(10.84, 106.74)).id, secondAlert.id)

  await fill('centerLat', '10.8403')
  await fill('centerLon', '106.7403')
  await fill('radiusMeters', '500')
  await stubGeofenceReads('new Promise((_, reject) => stalled.push(reject))')
  await reportGps(10.8403, 106.7403)
  await click('Save allowed area')
  await waitText('Allowed area saved.')
  await statusWithoutBanner('Monitoring on Inside allowed area')
  await evaluate('window.restoreFetch()')

  await fill('centerLat', '10.77')
  await fill('centerLon', '106.66')
  await fill('radiusMeters', '100')
  await reportGps(10.8403, 106.7403)
  await click('Save allowed area')
  await waitStatus('Monitoring on Outside allowed area')
  await waitBanner()
  const thirdAlert = await currentAlert(10.8403, 106.7403)
  assert(![firstAlert.id, secondAlert.id].includes(thirdAlert.id), 'A save that puts the child outside opens a new alert')
  const thirdBanner = await bannerView()
  assert.equal(thirdBanner.time, thirdAlert.location.updatedAt)
  await click('Turn monitoring off')
  await waitStatus('Monitoring off')
  await waitNoBanner()
  assert.equal((await readSnapshot()).activeAlert, null)
  await reportGps(10.8403, 106.7403)
  await click('Turn monitoring on')
  await waitStatus('Monitoring on Outside allowed area')
  await waitBanner()
  const fourthAlert = await currentAlert(10.8403, 106.7403)
  assert.notEqual(fourthAlert.id, thirdAlert.id)
  const fourthBanner = await bannerView()
  assert.equal(fourthBanner.time, fourthAlert.location.updatedAt)
  assert.notEqual(fourthBanner.time, thirdBanner.time)
  await assertFramesAgree()
  console.log('PASS controls: a failed refresh hides the banner, saves apply the alert from the response, and monitoring off then on opens a new alert.')
  if (!reached('access')) return

  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
  await reportGps(10.8403, 106.7403)
  await send('Page.reload')
  await onPage(profilePath)
  await watchFrames()
  await waitBanner()
  assert.equal((await currentAlert(10.8403, 106.7403)).id, fourthAlert.id)
  assert.deepEqual(await evaluate(`(() => {
    const node = document.querySelector(${banner})
    const rect = node.getBoundingClientRect()
    return {
      scrolled: scrollY, inAlertBar: Boolean(node.closest('[aria-label="Out-of-area alerts"]')),
      visible: rect.top >= 0 && rect.bottom <= innerHeight, overflow: document.documentElement.scrollWidth > innerWidth,
    }
  })()`), { scrolled: 0, inAlertBar: true, visible: true, overflow: false })
  await send('Emulation.clearDeviceMetricsOverride')
  await assertNoReassurance()
  await assertFramesAgree()

  await click('Sign out')
  await signIn(emailB)
  await waitText('Demo Child B')
  await reportGps(10.8403, 106.7403)
  await go(profilePath)
  await waitText('This child profile is unavailable for your account.')
  assert.equal(await bannerCount(), 0)
  assert.equal(await evaluate(`fetch(${JSON.stringify(geofencePath)}).then(response => response.status)`), 404)
  console.log('PASS access: the banner fits the first 390 px viewport, the page never says safe, and another parent sees no alert and receives 404.')
}, { CLMS_ARDUINO_WEBHOOK_TOKEN: token, CLMS_ARDUINO_WEBHOOK_DEVICE_ID: deviceId })
