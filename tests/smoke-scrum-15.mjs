import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gpsMovePacer, withDemoBrowser } from './demo-browser.mjs'

const deviceId = randomUUID()
const thingId = randomUUID()
const token = randomBytes(32).toString('base64url')
const stages = ['load', 'circle', 'polygon', 'invalid', 'monitoring', 'refresh', 'access']
const through = process.argv[2] ?? 'access'
assert(stages.includes(through))
const reached = (stage) => stages.indexOf(through) >= stages.indexOf(stage)

const mapSelector = '[aria-label^="Street map"]'
const savedArea = `${mapSelector} [aria-label="Saved allowed area"]`
const draftArea = `${mapSelector} [aria-label="Draft allowed area"]`
const rejection = 'This allowed area cannot be saved.'
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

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
  runCli('seed-demo-children', emailA, emailB)

  const signIn = async (email) => {
    await onPage('/login')
    await fill('email', email)
    await fill('password', password)
    await click('Sign in')
    await onPage('/dashboard')
  }
  const exists = (selector) => evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
  const value = (name) => evaluate(`document.querySelector('[name=' + ${JSON.stringify(name)} + ']').value`)
  const choose = (name, option) => evaluate(`(() => {
    const select = document.querySelector('select[name=' + ${JSON.stringify(name)} + ']')
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, ${JSON.stringify(option)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  const monitoringStatus = () => evaluate('document.querySelector(\'[aria-label="Monitoring status"]\')?.innerText.trim().replace(/\\s+/g, " ")')
  const waitStatus = (expected) => wait(`document.querySelector('[aria-label="Monitoring status"]')?.innerText.trim().replace(/\\s+/g, " ") === ${JSON.stringify(expected)}`,
    `monitoring status ${expected}`)
  const scrollToMap = () => evaluate(`document.querySelector(${JSON.stringify(mapSelector)}).scrollIntoView({ block: "center" })`)
  const mapPoint = async (fractionX, fractionY) => {
    await scrollToMap()
    const rect = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(mapSelector)}).getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height } })()`)
    return { x: rect.left + rect.width * fractionX, y: rect.top + rect.height * fractionY }
  }
  const clickMap = async (fractionX, fractionY, clickCount = 1) => {
    const { x, y } = await mapPoint(fractionX, fractionY)
    for (let count = 1; count <= clickCount; count++) {
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: count })
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: count })
    }
    await pause(400)
  }
  const press = async (key, code, keyCode, text) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, ...(text ? { text } : {}) })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode })
    await pause(350)
  }

  await go('/login')
  await signIn(emailA)
  await waitText('Demo Child A')
  const profilePath = await evaluate('document.querySelector(\'a[href^="/dashboard/children/"]\').pathname')
  const childId = decodeURIComponent(profilePath.split('/').at(-1))
  const geofencePath = `/children/${encodeURIComponent(childId)}/geofence`
  const readSnapshot = () => evaluate(`fetch(${JSON.stringify(geofencePath)}).then(response => response.json())`)
  const writeFromPage = (path, body) => evaluate(`fetch(${JSON.stringify(path)}, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${JSON.stringify(body)}),
  }).then(response => response.status)`)
  await click('Open profile')
  await onPage(profilePath)
  await waitText('No allowed area saved.')
  await waitText('Create allowed area')
  assert.equal(await exists(savedArea), false)
  assert.equal(await monitoringStatus(), 'Monitoring off')
  assert.equal(await evaluate('[...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Turn monitoring on").disabled'), true)
  await waitText('Save an allowed area before turning monitoring on.')

  const firstCircle = { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }
  assert.equal(await writeFromPage(geofencePath, firstCircle), 200)
  await send('Page.reload')
  await onPage(profilePath)
  await waitText('Edit allowed area')
  await wait(`Boolean(document.querySelector(${JSON.stringify(savedArea)}))`, 'saved circle on the map')
  assert.equal(await value('geofenceShape'), 'CIRCLE')
  assert.equal(await value('centerLat'), '10.77')
  assert.equal(await value('centerLon'), '106.66')
  assert.equal(await value('radiusMeters'), '100')
  console.log('PASS load: an empty profile says no geofence is saved, and a saved circle reloads on the map and in the editor.')
  if (!reached('circle')) return

  await evaluate(`(() => {
    const fetchFromBrowser = window.fetch
    window.geofenceWrites = 0
    window.fetch = (path, options) => {
      if (typeof path === 'string' && path.endsWith('/geofence') && options?.method === 'PUT') window.geofenceWrites++
      return fetchFromBrowser(path, options)
    }
  })()`)
  await scrollToMap()
  await evaluate(`document.querySelector(${JSON.stringify(mapSelector)}).focus()`)
  await press('ArrowRight', 'ArrowRight', 39)
  await press('ArrowRight', 'ArrowRight', 39)
  await press('ArrowUp', 'ArrowUp', 38)
  await waitText('Map center at 10.77')
  assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'), 'Street map, showing the saved allowed area')
  const announced = await evaluate('document.body.innerText.match(/Map center at (\\S+), (\\S+)/).slice(1).map(Number)')
  await press('Enter', 'Enter', 13, '\r')
  await wait(`Number(document.querySelector('[name=centerLon]').value) > 106.66`, 'keyboard pick moves the center east')
  assert(Number(await value('centerLat')) > 10.77, 'The keyboard pick moves the center north')
  assert.deepEqual([Number(await value('centerLat')), Number(await value('centerLon'))], announced,
    'Enter sets the announced center coordinates')
  await wait(`Boolean(document.querySelector(${JSON.stringify(draftArea)}))`, 'draft circle')
  await clickMap(0.15, 0.25)
  await wait(`Number(document.querySelector('[name=centerLon]').value) < 106.66`, 'pointer pick moves the center west')
  const pickedLat = await value('centerLat')
  const pickedLon = await value('centerLon')
  assert(Number(pickedLat) > 10.77)
  await fill('radiusMeters', '0')
  await click('Save allowed area')
  await waitText('a radius greater than 0 meters')
  assert.equal(await evaluate('window.geofenceWrites'), 0, 'A zero radius is rejected before any request')
  await fill('radiusMeters', '250')
  await click('Save allowed area')
  await waitText('Allowed area saved.')
  assert.equal(await evaluate('window.geofenceWrites'), 1)
  assert.deepEqual((await readSnapshot()).geofence, {
    type: 'CIRCLE', center: { lat: Number(pickedLat), lon: Number(pickedLon) }, radiusMeters: 250,
  })
  await send('Page.reload')
  await onPage(profilePath)
  await waitText('Edit allowed area')
  assert.equal(await value('centerLat'), pickedLat)
  assert.equal(await value('radiusMeters'), '250')
  console.log('PASS circle: keyboard and pointer picks set the center, a zero radius stays local, and the saved circle reloads.')
  if (!reached('polygon')) return

  await choose('geofenceShape', 'POLYGON')
  await waitText('Next map point sets')
  for (const [x, y] of [[0.35, 0.3], [0.65, 0.3], [0.65, 0.7], [0.35, 0.7]]) await clickMap(x, y)
  await wait('document.querySelector("[name=point4Lat]").value !== ""', 'four picked points')
  await wait(`document.querySelector(${JSON.stringify(draftArea)})?.getAttribute('d')?.endsWith('z')`, 'closed draft polygon')
  const inView = (selector) => evaluate(`(() => {
    const map = document.querySelector(${JSON.stringify(mapSelector)}).getBoundingClientRect()
    const shape = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect()
    return Boolean(shape) && shape.left >= map.left && shape.right <= map.right && shape.top >= map.top && shape.bottom <= map.bottom
      && shape.width > map.width / 4
  })()`)
  await click('Show world view')
  await pause(600)
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(draftArea)}).getBoundingClientRect().width < 4`), true,
    'The world view shrinks the draft to a point')
  await click('Fit draft')
  await pause(600)
  assert.equal(await inView(draftArea), true, 'Fit draft frames the draft')
  await click('Show world view')
  await pause(600)
  await click('Fit location and allowed area')
  await pause(600)
  assert.equal(await inView(savedArea), true, 'Fit location and allowed area frames the saved allowed area')
  const pickedFields = () => evaluate('[1, 2, 3, 4].flatMap(index => ["Lat", "Lon"].map(axis => document.querySelector(`[name=point${index}${axis}]`).value))')
  const beforeDoubleClick = await pickedFields()
  const savedWidth = () => evaluate(`document.querySelector(${JSON.stringify(savedArea)}).getBoundingClientRect().width`)
  const widthBeforeZoom = await savedWidth()
  await clickMap(0.5, 0.5, 2)
  await pause(400)
  assert(await savedWidth() > widthBeforeZoom * 1.5, 'A double-click zooms in')
  assert.deepEqual(await pickedFields(), beforeDoubleClick, 'A double-click to zoom leaves the geofence points unchanged')
  const points = []
  for (let index = 1; index <= 4; index++) {
    points.push({ lat: Number(await value(`point${index}Lat`)), lon: Number(await value(`point${index}Lon`)) })
  }
  assert(points[0].lon < points[1].lon && points[1].lat > points[2].lat, 'Points follow the picked perimeter order')
  await click('Save allowed area')
  await waitText('Allowed area saved.')
  assert.deepEqual((await readSnapshot()).geofence, { type: 'POLYGON', points })
  await send('Page.reload')
  await onPage(profilePath)
  await waitText('Four-point area:')
  assert.equal(await value('geofenceShape'), 'POLYGON')
  for (const [index, point] of points.entries()) {
    assert.equal(Number(await value(`point${index + 1}Lat`)), point.lat)
    assert.equal(Number(await value(`point${index + 1}Lon`)), point.lon)
  }

  await choose('geofenceShape', 'CIRCLE')
  await fill('centerLat', '10.77')
  await fill('centerLon', '106.66')
  await fill('radiusMeters', '500')
  await click('Save allowed area')
  await waitText('Allowed area saved.')
  const replaced = { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 500 }
  assert.deepEqual((await readSnapshot()).geofence, replaced)
  await waitText('Circle centered at 10.77, 106.66 with a 500 m radius.')
  console.log('PASS polygon: four picked points save and reload in order, and the circle and four-point shapes replace each other.')
  if (!reached('invalid')) return

  await choose('geofenceShape', 'POLYGON')
  const corners = [['10.77', '106.66'], ['10.78', '106.67'], ['10.77', '106.67'], ['10.78', '106.66']]
  for (const [index, [lat, lon]] of corners.entries()) {
    await fill(`point${index + 1}Lat`, lat)
    await fill(`point${index + 1}Lon`, lon)
  }
  await click('Save allowed area')
  await waitText(rejection)
  assert.equal(await exists(savedArea), true)
  assert.equal(await value('point2Lat'), '10.78')
  assert.deepEqual((await readSnapshot()).geofence, replaced)
  await fill('point2Lat', '10.77')
  await fill('point2Lon', '106.66')
  await click('Save allowed area')
  await waitText(rejection)
  assert.deepEqual((await readSnapshot()).geofence, replaced)
  await waitText('Circle centered at 10.77, 106.66 with a 500 m radius.')
  await click('Discard changes')
  await wait('document.querySelector("[name=geofenceShape]").value === "CIRCLE"', 'discarded draft')
  assert.equal(await value('radiusMeters'), '500')
  assert.equal(await exists(draftArea), false)
  console.log('PASS invalid: crossing and duplicate-point shapes reach the server, show the rejection, and keep the saved circle.')
  if (!reached('monitoring')) return

  await click('Turn monitoring on')
  await waitStatus('Monitoring on Unknown')
  assert.equal((await readSnapshot()).result, 'UNKNOWN')

  const code = runCli('issue-pairing-code', childId, deviceId, thingId)
  await fill('pairingCode', code)
  await evaluate('document.querySelector("input[name=confirmPairing]").click()')
  await click('Pair device')
  await waitText('Device paired.')
  const fixture = JSON.parse(await readFile(join(backend, 'test/fixtures/arduino-gps-webhook.json'), 'utf8'))
  const paceGpsMove = gpsMovePacer()
  const reportGps = async (lat, lon) => {
    await paceGpsMove(lat, lon)
    const updatedAt = new Date(Date.now() - 20).toISOString()
    const payload = { ...fixture, event_id: randomUUID(), device_id: deviceId, thing_id: thingId,
      values: fixture.values.map((item) => item.name === 'Gps' ? { ...item, value: { lat, lon }, updated_at: updatedAt } : item) }
    const response = await fetch(`${apiOrigin}/webhooks/arduino/gps/${token}`, {
      method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' },
    })
    assert.equal(response.status, 204)
  }
  await reportGps(10.7701, 106.6601)
  await waitStatus('Monitoring on Inside allowed area')
  await reportGps(10.80, 106.70)
  await waitStatus('Monitoring on Outside allowed area')
  await click('Turn monitoring off')
  await waitStatus('Monitoring off')
  assert.deepEqual(await readSnapshot().then(({ monitoringEnabled, result }) => ({ monitoringEnabled, result })),
    { monitoringEnabled: false, result: null })
  console.log('PASS monitoring: enabling without GPS shows Unknown, controlled GPS shows inside and outside, and disabling stops results.')
  if (!reached('refresh')) return

  await reportGps(10.80, 106.70)
  await click('Turn monitoring on')
  await waitStatus('Monitoring on Outside allowed area')
  await evaluate(`(() => {
    const fetchFromBrowser = window.fetch
    window.fetch = (path, options) => path === ${JSON.stringify(geofencePath)} && options?.method === 'GET'
      ? Promise.reject(new TypeError('Geofence read interrupted')) : fetchFromBrowser(path, options)
    window.restoreFetch = () => { window.fetch = fetchFromBrowser }
  })()`)
  await reportGps(10.80, 106.70)
  await waitText('Monitoring status could not be refreshed.')
  await waitStatus('Monitoring on Unknown')
  assert.equal((await readSnapshot()).result, 'OUTSIDE', 'The page reports Unknown while the server still has a fresh result')
  await reportGps(10.80, 106.70)
  await evaluate('window.restoreFetch()')
  await waitStatus('Monitoring on Outside allowed area')
  const outsideSnapshot = await readSnapshot()
  assert.equal(outsideSnapshot.result, 'OUTSIDE')
  await evaluate(`(() => {
    const fetchFromBrowser = window.fetch
    window.fetch = (path, options) => path === ${JSON.stringify(geofencePath)} && options?.method === 'GET'
      ? Promise.resolve(Response.json(${JSON.stringify(outsideSnapshot)})) : fetchFromBrowser(path, options)
    window.restoreFetch = () => { window.fetch = fetchFromBrowser }
  })()`)
  await waitStatus('Monitoring on Unknown')
  assert.equal(await evaluate('document.body.innerText.includes("Monitoring status could not be refreshed.")'), false,
    'The expired position, not a failed refresh, turns a replayed OUTSIDE snapshot into Unknown')
  await evaluate('window.restoreFetch()')
  assert.equal((await readSnapshot()).result, 'UNKNOWN', 'Without new reports the GPS expires on the server as well')

  await reportGps(10.7701, 106.6601)
  await waitStatus('Monitoring on Inside allowed area')
  await fill('centerLat', '10.9')
  await fill('centerLon', '106.9')
  await evaluate(`(() => {
    const fetchFromBrowser = window.fetch
    const stalled = []
    window.fetch = (path, options) => path === ${JSON.stringify(geofencePath)} && options?.method === 'GET'
      ? new Promise((_, reject) => stalled.push(reject)) : fetchFromBrowser(path, options)
    window.restoreFetch = () => {
      window.fetch = fetchFromBrowser
      stalled.forEach((reject) => reject(new TypeError('Geofence read released')))
    }
  })()`)
  await reportGps(10.7702, 106.6602)
  await click('Save allowed area')
  await waitText('Allowed area saved.')
  await waitStatus('Monitoring on Outside allowed area')
  await evaluate('window.restoreFetch()')
  assert.equal((await readSnapshot()).geofence.center.lat, 10.9)

  expireSessions()
  await onPage('/login')
  console.log('PASS refresh: a failed refresh and expired GPS show Unknown, a save applies the new result, and expiry returns to sign-in.')
  if (!reached('access')) return

  await signIn(emailB)
  await waitText('Demo Child B')
  await go(profilePath)
  await waitText('This child profile is unavailable for your account.')
  assert.equal(await exists(savedArea), false)
  assert.equal(await evaluate(`fetch(${JSON.stringify(geofencePath)}).then(response => response.status)`), 404)
  assert.equal(await writeFromPage(geofencePath, firstCircle), 404)
  assert.equal(await writeFromPage(`${geofencePath}/monitoring`, { enabled: false }), 404)
  await click('Sign out')
  await signIn(emailA)
  await click('Open profile')
  await onPage(profilePath)
  await waitText('Circle centered at 10.9, 106.9 with a 500 m radius.')
  const after = await readSnapshot()
  assert.deepEqual(after.geofence, { type: 'CIRCLE', center: { lat: 10.9, lon: 106.9 }, radiusMeters: 500 })
  assert.equal(after.monitoringEnabled, true)
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
  await choose('geofenceShape', 'POLYGON')
  assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'), false)
  await send('Emulation.clearDeviceMetricsOverride')
  console.log('PASS access: another parent cannot read or change the geofence or monitoring, and the profile fits 390 px.')
}, { CLMS_ARDUINO_WEBHOOK_TOKEN: token, CLMS_ARDUINO_WEBHOOK_DEVICE_ID: deviceId })
