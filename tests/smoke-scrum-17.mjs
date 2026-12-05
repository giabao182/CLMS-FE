import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { withDemoBrowser } from './demo-browser.mjs'

const deviceId = randomUUID()
const thingId = randomUUID()
const token = randomBytes(32).toString('base64url')
const stages = ['tiles', 'states', 'center', 'offline', 'layout']
const reached = (stage) => stages.indexOf(through) >= stages.indexOf(stage)
const pause = (ms) => new Promise((done) => setTimeout(done, ms))
const mapSelector = '[aria-label^="Street map"]'
const markerSelector = `${mapSelector} [aria-label$="location marker"]`
const through = process.argv[2] ?? stages.at(-1)
assert(stages.includes(through))

await withDemoBrowser(async ({ apiOrigin, backend, origin, runCli, evaluate, wait, go, onPage, fill, click, waitText, send, tiles }) => {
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

  await go('/login')
  await onPage('/login')
  await fill('email', emailA)
  await fill('password', password)
  await click('Sign in')
  await onPage('/dashboard')
  await waitText('Demo Child A')

  const loadTile = (url) => evaluate(`fetch(${JSON.stringify(url)}).then(async response =>
    ({ status: response.status, type: response.headers.get('content-type'), size: (await response.arrayBuffer()).byteLength }),
    () => 'failed')`)
  const tile = await loadTile('https://tile.openstreetmap.org/2/3/1.png')
  assert.deepEqual(tile, { status: 200, type: 'image/png', size: tiles.png.length }, 'The harness serves the generated tile')
  assert.deepEqual(tiles.requests.map(({ url }) => url), ['https://tile.openstreetmap.org/2/3/1.png'])
  tiles.fail(true)
  assert.equal(await loadTile('https://tile.openstreetmap.org/2/3/2.png'), 'failed', 'A forced failure fails every tile')
  tiles.fail(false)
  assert.equal((await loadTile('https://a.tile.openstreetmap.org/2/3/2.png')).status, 200,
    'Requests to other OpenStreetMap hosts stay inside the harness')
  console.log('PASS tiles: the harness serves and records tile requests and can fail every tile without contacting OpenStreetMap.')
  if (!reached('states')) return

  const profilePath = await evaluate('document.querySelector(\'a[href^="/dashboard/children/"]\').pathname')
  const childId = decodeURIComponent(profilePath.split('/').at(-1))
  const childPath = `/children/${encodeURIComponent(childId)}`
  const code = runCli('issue-pairing-code', childId, deviceId, thingId)
  assert.equal(await evaluate(`fetch(${JSON.stringify(`${childPath}/pairing`)}, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: ${JSON.stringify(code)} }),
  }).then(response => response.status)`), 201)

  const fixture = JSON.parse(await readFile(join(backend, 'test/fixtures/arduino-gps-webhook.json'), 'utf8'))
  const reportGps = async (lat, lon) => {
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
  const mapLabel = () => evaluate(`document.querySelector(${JSON.stringify(mapSelector)})?.getAttribute('aria-label')`)
  const readMarker = () => evaluate(`(() => {
    const map = document.querySelector(${JSON.stringify(mapSelector)}).getBoundingClientRect()
    const marker = document.querySelector(${JSON.stringify(markerSelector)})?.getBoundingClientRect()
    return marker ? { x: Math.round(marker.x + marker.width / 2 - map.x), y: Math.round(marker.y + marker.height / 2 - map.y) } : null
  })()`)
  const hasTime = (timestamp) => evaluate(`[...document.querySelectorAll('time')].some(time => time.dateTime === ${JSON.stringify(timestamp)})`)

  tiles.requests.length = 0
  await click('Open profile')
  await onPage(profilePath)
  await waitText('No location has been received.')
  await wait(`Boolean(document.querySelector(${JSON.stringify(mapSelector)}))`, 'street map')
  assert.equal(await mapLabel(), 'Street map')
  assert.equal(await readMarker(), null, 'No marker before the first accepted report')
  const centerDisabled = () => evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Center on latest location')?.disabled`)
  assert.equal(await centerDisabled(), true, 'Centering is unavailable before the first report')
  assert.equal(await evaluate(`(() => {
    const map = document.querySelector(${JSON.stringify(mapSelector)}).getBoundingClientRect()
    const link = document.querySelector(${JSON.stringify(mapSelector)} + ' .leaflet-control-attribution a[href="https://www.openstreetmap.org/copyright"]')
    const box = link?.getBoundingClientRect()
    return Boolean(box && link.closest('.leaflet-control-attribution').innerText.includes('OpenStreetMap contributors')
      && box.width > 0 && box.right <= map.right && box.bottom <= map.bottom && box.left >= map.left + map.width / 2)
  })()`), true, 'The attribution links to the OpenStreetMap copyright page in the bottom-right corner')
  assert.equal(await evaluate(`Boolean(document.querySelector(${JSON.stringify(mapSelector)} + ' .leaflet-control-zoom-in')
    && document.querySelector(${JSON.stringify(mapSelector)} + ' .leaflet-control-zoom-out'))`), true, 'The map has zoom buttons')

  const firstTime = await reportGps(10.77, 106.66)
  await wait(`document.querySelector(${JSON.stringify(mapSelector)})?.getAttribute('aria-label') === 'Street map, current location'`, 'current marker')
  await waitText('10.77, 106.66')
  assert(await hasTime(firstTime))
  await wait(`Boolean(document.querySelector(${JSON.stringify(markerSelector)}))`, 'marker drawn')
  const firstMarker = await readMarker()
  const secondTime = await reportGps(10.7705, 106.6605)
  await waitText('10.7705, 106.6605')
  assert(await hasTime(secondTime))
  await wait(`(() => {
    const map = document.querySelector(${JSON.stringify(mapSelector)}).getBoundingClientRect()
    const marker = document.querySelector(${JSON.stringify(markerSelector)}).getBoundingClientRect()
    return Math.round(marker.x + marker.width / 2 - map.x) > ${firstMarker.x} && Math.round(marker.y + marker.height / 2 - map.y) < ${firstMarker.y}
  })()`, 'a north-east report moves the marker right and up')
  const secondMarker = await readMarker()
  console.log('PASS fresh: an empty street map before the first report, then plotted Cloud updates that move the marker.')

  await wait(`document.querySelector(${JSON.stringify(mapSelector)})?.getAttribute('aria-label') === 'Street map, last known location'`,
    'last known marker after expiry')
  await waitText('Last known location')
  assert(await hasTime(secondTime), 'The last known marker keeps its timestamp')
  assert.deepEqual(await readMarker(), secondMarker, 'The last known marker stays in place')
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(markerSelector)}).getAttribute('aria-label')`), 'Last known location marker')

  assert(tiles.requests.length > 0, 'The street map requested tiles')
  for (const { url, headers } of tiles.requests) {
    assert.match(url, /^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/, 'Tiles use the exact policy URL')
    const names = Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]))
    assert(names.referer?.startsWith(origin), 'Tile requests carry the website Referer')
    assert(!/no-cache/i.test(`${names['cache-control'] ?? ''} ${names.pragma ?? ''}`), 'Tile requests do not bypass caches')
  }
  console.log('PASS last known: expiry keeps the marker and timestamp under Last known location, and tiles follow the OpenStreetMap policy.')
  if (!reached('center')) return

  const mapBox = () => evaluate(`(() => {
    const box = document.querySelector(${JSON.stringify(mapSelector)}).getBoundingClientRect()
    return { x: box.x, y: box.y, width: box.width, height: box.height }
  })()`)
  const press = async (key, code, keyCode) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode })
  }
  const zoomsRequested = (from) => tiles.requests.slice(from).map(({ url }) => Number(url.split('/')[3]))
  assert.equal(await centerDisabled(), false)
  await evaluate(`document.querySelector(${JSON.stringify(mapSelector)}).scrollIntoView({ block: 'center' })`)
  for (let step = 0; step < 3; step++) {
    await evaluate(`document.querySelector(${JSON.stringify(mapSelector)} + ' .leaflet-control-zoom-out').click()`)
    await pause(400)
  }
  await evaluate(`document.querySelector(${JSON.stringify(mapSelector)}).focus()`)
  for (let step = 0; step < 2; step++) await press('ArrowRight', 'ArrowRight', 39)
  await pause(400)
  const box = await mapBox()
  const offCenter = await readMarker()
  assert(Math.abs(offCenter.x - box.width / 2) > 40, 'Panning moves the marker away from the center')
  const before = tiles.requests.length
  await click('Center on latest location')
  await wait(`(() => {
    const map = document.querySelector(${JSON.stringify(mapSelector)}).getBoundingClientRect()
    const marker = document.querySelector(${JSON.stringify(markerSelector)}).getBoundingClientRect()
    return Math.abs(marker.x + marker.width / 2 - map.x - map.width / 2) <= 2 && Math.abs(marker.y + marker.height / 2 - map.y - map.height / 2) <= 2
  })()`, 'the latest position at the map center')
  await pause(500)
  assert(zoomsRequested(before).length > 0 && zoomsRequested(before).every((zoom) => zoom === 16), 'Centering zooms in to street level')
  const centered = await readMarker()

  await reportGps(10.7708, 106.6608)
  await waitText('10.7708, 106.6608')
  await wait(`document.querySelector(${JSON.stringify(mapSelector)})?.getAttribute('aria-label') === 'Street map, current location'`, 'fresh again')
  await pause(300)
  const moved = await readMarker()
  assert(moved.x > centered.x && moved.y < centered.y, 'A newer report moves the marker without moving the map')
  const tilesBeforeWheel = tiles.requests.length
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: box.x + box.width / 2, y: box.y + box.height / 2, deltaX: 0, deltaY: -600 })
  await pause(600)
  assert.deepEqual(await readMarker(), moved, 'The mouse wheel leaves the map zoom unchanged')
  assert.equal(tiles.requests.length, tilesBeforeWheel, 'The mouse wheel loads no new zoom level')
  console.log('PASS center: centering returns to the latest position at street zoom, and reports and the mouse wheel leave the view alone.')
  if (!reached('offline')) return

  tiles.fail(true)
  const failedFrom = tiles.requests.length
  await send('Page.reload')
  await onPage(profilePath)
  const offlineTime = await reportGps(10.7712, 106.6612)
  await waitText('10.7712, 106.6612')
  assert(await hasTime(offlineTime))
  await wait(`Boolean(document.querySelector(${JSON.stringify(markerSelector)}))`, 'marker without tiles')
  assert(tiles.requests.length > failedFrom, 'The map tried to load tiles')
  assert.equal(await evaluate(`Boolean(document.querySelector(${JSON.stringify(mapSelector)} + ' .leaflet-control-attribution a[href="https://www.openstreetmap.org/copyright"]'))`), true)
  for (let step = 0; step < 2; step++) {
    await evaluate(`document.querySelector(${JSON.stringify(mapSelector)} + ' .leaflet-control-zoom-out').click()`)
    await pause(400)
  }
  await evaluate(`document.querySelector(${JSON.stringify(mapSelector)}).scrollIntoView({ block: 'center' })`)
  await evaluate(`document.querySelector(${JSON.stringify(mapSelector)}).focus()`)
  await press('ArrowLeft', 'ArrowLeft', 37)
  await pause(400)
  await click('Center on latest location')
  await wait(`(() => {
    const map = document.querySelector(${JSON.stringify(mapSelector)}).getBoundingClientRect()
    const marker = document.querySelector(${JSON.stringify(markerSelector)}).getBoundingClientRect()
    return Math.abs(marker.x + marker.width / 2 - map.x - map.width / 2) <= 2
  })()`, 'centering without tiles')
  const offlineBox = await mapBox()
  const centerBefore = await evaluate('document.querySelector("[name=centerLon]").value')
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: offlineBox.x + offlineBox.width * 0.75, y: offlineBox.y + offlineBox.height / 2, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: offlineBox.x + offlineBox.width * 0.75, y: offlineBox.y + offlineBox.height / 2, button: 'left', clickCount: 1 })
  await wait(`Number(document.querySelector('[name=centerLon]').value) > 106.6612 && document.querySelector('[name=centerLon]').value !== ${JSON.stringify(centerBefore)}`,
    'a pointer pick without tiles')
  tiles.fail(false)
  console.log('PASS offline: without tiles the marker, attribution, coordinates, timestamp, centering, and point picking still work.')
  if (!reached('layout')) return

  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
  await pause(500)
  assert.deepEqual(await evaluate(`(() => {
    const map = document.querySelector(${JSON.stringify(mapSelector)})
    const box = map.getBoundingClientRect()
    const attribution = map.querySelector('.leaflet-control-attribution').getBoundingClientRect()
    window.scrollTo(0, 0)
    window.scrollTo(0, map.offsetTop + box.height)
    return {
      overflow: document.documentElement.scrollWidth > innerWidth,
      mapFits: box.width <= innerWidth && box.height < innerHeight / 2,
      attributionInside: attribution.left >= box.left && attribution.right <= box.right && attribution.width > 0,
      scrollsPast: scrollY > 0,
    }
  })()`), { overflow: false, mapFits: true, attributionInside: true, scrollsPast: true })
  await send('Emulation.clearDeviceMetricsOverride')
  console.log('PASS layout: at 390 px the map and its attribution fit without horizontal overflow and the page scrolls past the map.')
}, { CLMS_ARDUINO_WEBHOOK_TOKEN: token, CLMS_ARDUINO_WEBHOOK_DEVICE_ID: deviceId })
