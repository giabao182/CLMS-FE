import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gpsMovePacer, withDemoBrowser } from './demo-browser.mjs'

const deviceId = randomUUID()
const thingId = randomUUID()
const token = randomBytes(32).toString('base64url')
const through = process.argv[2] ?? 'session'
assert(['pairing', 'pairing-errors', 'gps-first', 'session'].includes(through))

await withDemoBrowser(async ({ apiOrigin, backend, origin, runCli, evaluate, expireSessions, wait, waitText, go, onPage, fill, click, send }) => {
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
  const seed = runCli('seed-demo-children', emailA, emailB)
  const childB = seed.match(/^Demo Child B ID: (.+)$/m)?.[1].trim()
  assert(childB, 'The demo CLI prints the second profile ID')
  const conflictCode = runCli('issue-pairing-code', childB, deviceId, thingId)
  const secondDevice = randomUUID()
  const secondCode = runCli('issue-pairing-code', childB, secondDevice, randomUUID())

  const signIn = async (email) => {
    await onPage('/login')
    await fill('email', email)
    await fill('password', password)
    await click('Sign in')
    await onPage('/dashboard')
  }
  await go('/login')
  await signIn(emailA)
  await waitText('Demo Child A')
  const identifiersShown = (...ids) => evaluate(`${JSON.stringify(ids)}.some((id) => document.body.innerText.includes(id))`)
  const profilePath = await evaluate('document.querySelector(\'a[href^="/dashboard/children/"]\').pathname')
  const childId = decodeURIComponent(profilePath.split('/').at(-1))
  const code = runCli('issue-pairing-code', childId, deviceId, thingId)
  assert.match(code, /^[0-9A-HJKMNP-TV-Z]{12}$/)

  if (through === 'session') {
    await click('Sign out')
    await signIn(emailB)
    await go(profilePath)
    await waitText('This child profile is unavailable for your account.')
    assert.equal(await evaluate(`fetch('/children/' + ${JSON.stringify(encodeURIComponent(childId))} + '/pairing', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: ${JSON.stringify(code)} }),
    }).then(response => response.status)`), 404)
    await click('Sign out')
    await signIn(emailA)
    await waitText('Demo Child A')
  }

  await click('Open profile')
  await onPage(profilePath)
  await waitText('No device paired.')

  const unavailableCode = 'This pairing code is invalid, expired, already used, or unavailable for this child.'
  if (through !== 'pairing') {
    await click('Pair device')
    await waitText('Enter the 12-character pairing code')
    assert.equal(await evaluate(`(() => {
      const input = document.querySelector('input[name=pairingCode]')
      const description = document.getElementById(input.getAttribute('aria-describedby'))
      return input.getAttribute('aria-invalid') === 'true' && description?.innerText.includes('12-character pairing code')
    })()`), true)
    await fill('pairingCode', code === '000000000000' ? '111111111111' : '000000000000')
    await click('Pair device')
    await waitText('Confirm that the code is for the physical device')
    await evaluate('document.querySelector("input[name=confirmPairing]").click()')
    await click('Pair device')
    await waitText(unavailableCode)
    await evaluate('window.pairingTab = window.open(location.href, "pairing-tab"); Boolean(window.pairingTab)')
    await wait('Boolean(window.pairingTab?.document.querySelector("input[name=pairingCode]"))', 'second tab pairing form')
  }
  await fill('pairingCode', ` ${code.toLowerCase()} `)
  if (through === 'pairing') await evaluate('document.querySelector("input[name=confirmPairing]").click()')
  await click('Pair device')
  await waitText('Device paired.')
  await waitText('Paired at')
  assert.equal(await identifiersShown(deviceId, thingId), false)

  if (through !== 'pairing') {
    await evaluate(`(() => {
      const tab = window.pairingTab
      const code = tab.document.querySelector('input[name=pairingCode]')
      Object.getOwnPropertyDescriptor(tab.HTMLInputElement.prototype, 'value').set.call(code, ${JSON.stringify(code)})
      code.dispatchEvent(new tab.Event('input', { bubbles: true }))
      tab.document.querySelector('input[name=confirmPairing]').click()
      code.form.querySelector('button[type=submit]').click()
    })()`)
    await wait(`window.pairingTab.document.body.innerText.includes(${JSON.stringify(unavailableCode)})`, 'used code error in the second tab')
    await evaluate('window.pairingTab.close()')
  }
  await send('Page.reload')
  await onPage(profilePath)
  await waitText('Paired at')
  assert.equal(await identifiersShown(deviceId, thingId), false)
  console.log('PASS pairing: redeem a prepared device code and show the saved pairing after reload.')

  if (through === 'pairing') return

  await click('Sign out')
  await signIn(emailB)
  await waitText('Demo Child B')
  await click('Open profile')
  await waitText('No device paired.')
  await fill('pairingCode', conflictCode)
  await evaluate('document.querySelector("input[name=confirmPairing]").click()')
  await click('Pair device')
  await waitText('This child or device is already paired.')
  await wait('!document.querySelector("input[name=pairingCode]")?.disabled', 'conflict status has been checked')
  assert.equal(await evaluate(`fetch('/children/' + ${JSON.stringify(childB)} + '/pairing').then(response => response.json()).then(data => data.pairing)`), null)

  await fill('pairingCode', secondCode)
  await evaluate(`(() => {
    const fetchFromBrowser = window.fetch
    let saved = false
    window.fetch = async (path, options) => {
      const isPairing = typeof path === 'string' && path.endsWith('/pairing')
      if (isPairing && options?.method === 'GET' && saved) throw new TypeError('Pairing read interrupted')
      const response = await fetchFromBrowser(path, options)
      if (isPairing && options?.method === 'POST' && response.status === 201) {
        saved = true
        throw new TypeError('Pairing response lost')
      }
      return response
    }
    window.restoreFetch = () => { window.fetch = fetchFromBrowser }
  })()`)
  await click('Pair device')
  await waitText('Check pairing status')
  assert.equal(await evaluate('!document.querySelector("input[name=pairingCode]") || document.querySelector("input[name=pairingCode]").disabled'), true)
  await evaluate('window.restoreFetch()')
  await click('Check pairing status')
  await waitText('Paired at')
  assert.equal(await identifiersShown(secondDevice), false)
  console.log('PASS pairing errors: invalid, consumed and conflicting codes, plus recovery after a lost POST response.')

  if (through === 'pairing-errors') return

  await click('Sign out')
  await signIn(emailA)
  await waitText('Demo Child A')
  await click('Open profile')
  await onPage(profilePath)
  await waitText('No location has been received.')
  const map = '[aria-label^="Street map"]'
  const marker = `${map} [aria-label$="location marker"]`
  await wait(`Boolean(document.querySelector(${JSON.stringify(map)}))`, 'street map')
  assert.equal(await evaluate(`Boolean(document.querySelector(${JSON.stringify(marker)}))`), false)

  const fixture = JSON.parse(await readFile(join(backend, 'test/fixtures/arduino-gps-webhook.json'), 'utf8'))
  const paceGpsMove = gpsMovePacer()
  const reportGps = async (lat, lon) => {
    await paceGpsMove(lat, lon)
    const updatedAt = new Date(Date.now() - 20).toISOString()
    const payload = { ...fixture, event_id: randomUUID(), device_id: deviceId, thing_id: thingId,
      values: fixture.values.map((value) => value.name === 'Gps' ? { ...value, value: { lat, lon }, updated_at: updatedAt } : value) }
    const response = await fetch(`${apiOrigin}/webhooks/arduino/gps/${token}`, {
      method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' },
    })
    assert.equal(response.status, 204, 'GPS webhook accepts the prepared device report')
    return updatedAt
  }
  const readMarker = () => evaluate(`(() => {
    const marker = document.querySelector(${JSON.stringify(marker)})?.getBoundingClientRect()
    const box = document.querySelector(${JSON.stringify(map)})?.getBoundingClientRect()
    return marker && box ? { x: Math.round(marker.x + marker.width / 2 - box.x), y: Math.round(marker.y + marker.height / 2 - box.y) } : null
  })()`)
  const waitForPoint = async (coordinates, timestamp) => {
    await wait(`document.querySelector(${JSON.stringify(map)})?.getAttribute('aria-label') === 'Street map, current location'
      && [...document.querySelectorAll('time')].some(time => time.dateTime === ${JSON.stringify(timestamp)})`, 'current marker with Cloud timestamp')
    await waitText(coordinates)
  }
  const firstTime = await reportGps(10.77, 106.66)
  await waitForPoint('10.77, 106.66', firstTime)
  const firstMarker = await readMarker()
  assert(firstMarker, 'The map plots the first accepted coordinates')
  const secondTime = await reportGps(10.7705, 106.6605)
  assert(secondTime > firstTime)
  await waitForPoint('10.7705, 106.6605', secondTime)
  const secondMarker = await readMarker()
  assert(secondMarker && Number(secondMarker.x) > Number(firstMarker.x) && Number(secondMarker.y) < Number(firstMarker.y),
    'A north-east report moves the marker right and up')
  console.log('PASS GPS: empty map before the first report, plotted Cloud updates, and marker movement.')

  if (through === 'gps-first') return

  const locationPath = `/children/${encodeURIComponent(childId)}/location`
  const readLocation = () => evaluate(`fetch(${JSON.stringify(locationPath)}).then(response => response.json())`)
  const waitForLastKnown = async (coordinates, timestamp, markerPosition) => {
    await wait(`document.querySelector(${JSON.stringify(map)})?.getAttribute('aria-label') === 'Street map, last known location'`,
      'last known marker with no fresh confirmation')
    await waitText('Last known location')
    await waitText(coordinates)
    assert.equal(await evaluate(`Boolean([...document.querySelectorAll('time')].find(time => time.dateTime === ${JSON.stringify(timestamp)}))`), true)
    assert.deepEqual(await readMarker(), markerPosition)
  }

  const stallLocationRead = () => evaluate(`(() => {
    const fetchFromBrowser = window.fetch
    window.stalledLocationReads = 0
    window.abortedLocationReads = 0
    window.fetch = (path, options) => {
      if (path !== ${JSON.stringify(locationPath)}) return fetchFromBrowser(path, options)
      window.stalledLocationReads++
      return new Promise((resolve, reject) => {
        const onAbort = () => {
          window.abortedLocationReads++
          reject(options.signal.reason)
        }
        options.signal.addEventListener('abort', onAbort, { once: true })
        window.resumeLocationRead = () => {
          options.signal.removeEventListener('abort', onAbort)
          if (!options.signal.aborted) resolve(fetchFromBrowser(path, options))
        }
      })
    }
    window.restoreFetch = () => {
      window.fetch = fetchFromBrowser
      window.resumeLocationRead()
    }
  })()`)
  await stallLocationRead()
  await wait('window.stalledLocationReads === 1', 'a pending browser location request')
  await waitForLastKnown('10.7705, 106.6605', secondTime, secondMarker)
  assert.equal(await evaluate('window.stalledLocationReads'), 1, 'Only one location request can be in flight')
  await evaluate('window.restoreFetch()')
  assert.deepEqual(await readLocation(), {
    childId, locationStatus: 'LAST_KNOWN', freshForMs: null, location: { lat: 10.7705, lon: 106.6605, updatedAt: secondTime },
  })

  await evaluate('window.unskewClock = Date.now; Date.now = () => window.unskewClock() + 60000')
  const recoveryTime = await reportGps(10.771, 106.661)
  await waitForPoint('10.771, 106.661', recoveryTime)
  await evaluate('Date.now = window.unskewClock')
  const recoveredMarker = await readMarker()
  assert.notDeepEqual(recoveredMarker, secondMarker)
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
  await waitText('Location could not be refreshed.')
  await waitForLastKnown('10.771, 106.661', recoveryTime, recoveredMarker)
  await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })

  const latestTime = await reportGps(10.80, 106.69)
  await waitForPoint('10.8, 106.69', latestTime)
  assert.equal(await evaluate(`(() => {
    const box = document.querySelector(${JSON.stringify(map)}).getBoundingClientRect()
    const point = document.querySelector(${JSON.stringify(marker)}).getBoundingClientRect()
    return point.width === 0 || point.right < box.left || point.left > box.right || point.bottom < box.top || point.top > box.bottom
  })()`), true, 'A distant north-east report leaves the map view in place')
  await click('Center on latest location')
  await wait(`(() => {
    const box = document.querySelector(${JSON.stringify(map)}).getBoundingClientRect()
    const point = document.querySelector(${JSON.stringify(marker)}).getBoundingClientRect()
    return Math.abs(point.x + point.width / 2 - box.x - box.width / 2) <= 2 && Math.abs(point.y + point.height / 2 - box.y - box.height / 2) <= 2
  })()`, 'the distant report at the map center')
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
  assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'), false)
  await send('Emulation.clearDeviceMetricsOverride')
  console.log('PASS GPS expiry: stalled and failed refreshes retain the original marker and time, and a fresh report restores the current marker.')

  await stallLocationRead()
  await wait('window.stalledLocationReads === 1', 'a pending browser location request before navigation')
  await click('Back to overview')
  await onPage('/dashboard')
  await wait('window.abortedLocationReads === 1', 'navigation cancels the pending location request')
  assert.equal(await readMarker(), null)
  await evaluate('window.restoreFetch()')
  await click('Open profile')
  await onPage(profilePath)
  await wait(`Boolean(document.querySelector(${JSON.stringify(marker)}))`, 'the paired profile shows its saved point again')

  expireSessions()
  await onPage('/login')
  assert.equal(await readMarker(), null)
  await signIn(emailB)
  await waitText('Demo Child B')
  await go(profilePath)
  await waitText('This child profile is unavailable for your account.')
  assert.equal(await readMarker(), null)
  assert.equal(await evaluate(`document.body.innerText.includes(${JSON.stringify(deviceId)})`), false)
  assert.equal(await evaluate(`fetch(${JSON.stringify(locationPath)}).then(response => response.status)`), 404)
  assert.equal(await evaluate(`fetch(${JSON.stringify(locationPath.replace('/location', '/pairing'))}).then(response => response.status)`), 404)
  console.log('PASS access: navigation aborts polling, expiry returns to sign-in, and owner-only pairing and GPS are enforced.')
}, { CLMS_ARDUINO_WEBHOOK_TOKEN: token, CLMS_ARDUINO_WEBHOOK_DEVICE_ID: deviceId })
