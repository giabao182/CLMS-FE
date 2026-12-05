import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { withDemoBrowser } from './demo-browser.mjs'

const stages = ['center', 'edge', 'fields', 'save', 'touch', 'locked']
const through = process.argv[2] ?? stages.at(-1)
assert(stages.includes(through))
const reached = (stage) => stages.indexOf(through) >= stages.indexOf(stage)
const pause = (ms) => new Promise((done) => setTimeout(done, ms))
const mapSelector = '[aria-label^="Street map"]'
const savedCircle = { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 200 }

await withDemoBrowser(async ({ origin, runCli, send, evaluate, wait, waitText, go, onPage, fill, click }) => {
  const emailA = `parent-a-${randomUUID()}@example.test`
  const emailB = `parent-b-${randomUUID()}@example.test`
  const password = 'Fictitious-demo-password-123'
  for (const email of [emailA, emailB]) {
    const response = await fetch(`${origin}/auth/register`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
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
  const profilePath = await evaluate('document.querySelector(\'a[href^="/dashboard/children/"]\').pathname')
  const geofencePath = `/children/${profilePath.split('/').at(-1)}/geofence`
  const api = (method, body) => evaluate(`fetch(${JSON.stringify(geofencePath)}, {
    method: ${JSON.stringify(method)}, headers: { 'Content-Type': 'application/json' }, ${body ? `body: ${JSON.stringify(JSON.stringify(body))},` : ''}
  }).then(response => response.json()).then(snapshot => snapshot.geofence)`)
  assert.deepEqual(await api('PUT', savedCircle), savedCircle)

  const field = (name) => evaluate(`document.querySelector('[name=${name}]').value`)
  const fields = async () => ({ lat: await field('centerLat'), lon: await field('centerLon'), radius: await field('radiusMeters') })
  const handles = () => evaluate(`Object.fromEntries([...document.querySelectorAll(${JSON.stringify(mapSelector)} + ' [data-handle]')].map(node => {
    const box = node.getBoundingClientRect()
    return [node.dataset.handle, { x: box.x + box.width / 2, y: box.y + box.height / 2 }]
  }))`)
  const areaBox = (name) => evaluate(`(() => {
    const box = document.querySelector(${JSON.stringify(mapSelector)} + ' [aria-label="${name}"]')?.getBoundingClientRect()
    return box ? [box.x, box.y, box.width, box.height].map(Math.round) : null
  })()`)
  const near = (actual, expected, tolerance, message) =>
    assert(Math.abs(actual.x - expected.x) <= tolerance && Math.abs(actual.y - expected.y) <= tolerance,
      `${message}: ${JSON.stringify(actual)} is near ${JSON.stringify(expected)}`)
  const openProfile = async () => {
    await go(profilePath)
    await onPage(profilePath)
    await wait(`document.querySelectorAll(${JSON.stringify(mapSelector)} + ' [data-handle]').length === 2
      && Boolean(document.querySelector('[aria-label="Saved allowed area"]'))`, 'circle handles on the saved area')
    await evaluate(`document.querySelector(${JSON.stringify(mapSelector)}).scrollIntoView({ block: 'center' })`)
    await pause(500)
  }
  const mouseDrag = async (from, to, during) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y })
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1 })
    for (let step = 1; step <= 8; step++) {
      const x = from.x + (to.x - from.x) * step / 8
      const y = from.y + (to.y - from.y) * step / 8
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 })
      await pause(30)
      if (step === 4 && during) await during()
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', buttons: 0, clickCount: 1 })
    await pause(300)
  }
  const touchDrag = async (from, to, during) => {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] })
    for (let step = 1; step <= 8; step++) {
      const x = from.x + (to.x - from.x) * step / 8
      const y = from.y + (to.y - from.y) * step / 8
      await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
      await pause(30)
      if (step === 4 && during) await during()
    }
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await pause(300)
  }

  await openProfile()
  const savedFields = await fields()
  assert.deepEqual(savedFields, { lat: '10.77', lon: '106.66', radius: '200' })
  const savedHandles = await handles()
  const savedBox = await areaBox('Saved allowed area')
  assert.equal(await areaBox('Draft allowed area'), null, 'An unchanged circle shows only the saved area')
  assert(savedHandles.edge.x > savedHandles.center.x + 20 && Math.abs(savedHandles.edge.y - savedHandles.center.y) <= 2,
    'The edge handle starts due east of the center handle')
  assert.equal(await evaluate(`[...document.querySelectorAll(${JSON.stringify(mapSelector)} + ' .leaflet-marker-icon')]
    .every(icon => icon.getAttribute('aria-hidden') === 'true' && !icon.hasAttribute('tabindex'))`), true,
  'The handles stay out of the tab order and the accessibility tree')
  assert.equal(await evaluate(`[...document.querySelectorAll(${JSON.stringify(mapSelector)} + ' .leaflet-marker-icon')]
    .every(icon => icon.getBoundingClientRect().width >= 44 && icon.getBoundingClientRect().height >= 44)`), true,
  'Each handle has a hit area of at least 44 px')

  let midDrag
  await mouseDrag(savedHandles.center, { x: savedHandles.center.x + 60, y: savedHandles.center.y + 40 }, async () => { midDrag = await fields() })
  assert.notEqual(midDrag.lon, savedFields.lon, 'The center fields update during the drag')
  const moved = await fields()
  assert(Number(moved.lat) < 10.77 && Number(moved.lon) > 106.66, 'Dragging down and right moves the center south-east')
  assert.match(moved.lat, /^\d+\.\d{1,6}$/)
  assert.equal(moved.radius, '200', 'Moving the circle keeps the radius')
  const movedHandles = await handles()
  near(movedHandles.center, { x: savedHandles.center.x + 60, y: savedHandles.center.y + 40 }, 3, 'The center handle follows the drag')
  near(movedHandles.edge, { x: savedHandles.edge.x + 60, y: savedHandles.edge.y + 40 }, 3, 'The edge handle moves with the circle')
  assert.deepEqual(await areaBox('Saved allowed area'), savedBox, 'The saved area and the map stay where they were')
  assert(await areaBox('Draft allowed area'), 'The drag draws the dashed draft')
  assert.deepEqual(await api('GET'), savedCircle, 'Dragging never saves')
  console.log('PASS center: dragging the center handle moves the draft circle and both handles, updates the center fields during the drag, and saves nothing.')
  if (!reached('edge')) return

  await mouseDrag(movedHandles.edge, { x: movedHandles.edge.x + 50, y: movedHandles.edge.y })
  const grown = await fields()
  assert.match(grown.radius, /^[1-9]\d*$/, 'A dragged radius is in whole meters')
  assert(Number(grown.radius) > 200, 'Dragging the edge outward grows the radius')
  assert.deepEqual({ lat: grown.lat, lon: grown.lon }, { lat: moved.lat, lon: moved.lon }, 'Resizing keeps the center')
  const grownHandles = await handles()
  near(grownHandles.edge, { x: movedHandles.edge.x + 50, y: movedHandles.edge.y }, 3, 'The edge handle stays where it was released')
  await mouseDrag(grownHandles.edge, { x: grownHandles.center.x + 2, y: grownHandles.center.y - 1 })
  const shrunk = await fields()
  assert.match(shrunk.radius, /^[1-9]\d*$/, 'A radius dragged onto the center stays at least 1 m')
  assert(Number(shrunk.radius) < 30, 'Dragging the edge inward shrinks the radius')
  assert.equal(await evaluate(`(() => {
    const centerHandle = document.querySelector('[data-handle=center]').getBoundingClientRect()
    const hit = document.elementFromPoint(centerHandle.x + centerHandle.width / 2, centerHandle.y + centerHandle.height / 2)
    return hit?.closest('.leaflet-marker-icon')?.querySelector('[data-handle]')?.dataset.handle
  })()`), 'edge', 'An edge handle over the center handle stays on top so the radius can be dragged out again')
  await fill('radiusMeters', '200')
  await pause(200)
  for (const name of ['edge', 'center']) {
    const before = await fields()
    const spot = (await handles())[name]
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: spot.x + 3, y: spot.y + 3, button: 'left', buttons: 1, clickCount: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: spot.x + 3, y: spot.y + 3, button: 'left', buttons: 0, clickCount: 1 })
    await pause(500)
    assert.deepEqual(await fields(), before, `Tapping the ${name} handle without dragging changes nothing`)
  }
  assert.deepEqual(await api('GET'), savedCircle, 'Resizing never saves')
  console.log('PASS edge: dragging the edge handle sets the radius in whole meters above zero, keeps the center, and saves nothing.')
  if (!reached('fields')) return

  await fill('radiusMeters', '200')
  await pause(200)
  const typedBase = await handles()
  await fill('radiusMeters', '400')
  await pause(200)
  const typedRadius = await handles()
  near(typedRadius.center, typedBase.center, 1, 'Typing a radius keeps the center handle')
  const spread = (value) => Math.hypot(value.edge.x - value.center.x, value.edge.y - value.center.y)
  assert(Math.abs(spread(typedRadius) - 2 * spread(typedBase)) <= 2, 'Typing a radius moves the edge handle along the circle')
  await fill('centerLon', String(Number(shrunk.lon) + 0.002))
  await pause(200)
  const typedCenter = await handles()
  assert(typedCenter.center.x > typedRadius.center.x + 20 && Math.abs(typedCenter.center.y - typedRadius.center.y) <= 1,
    'Typing a center moves the center handle')
  near({ x: typedCenter.edge.x - typedCenter.center.x, y: typedCenter.edge.y - typedCenter.center.y },
    { x: typedRadius.edge.x - typedRadius.center.x, y: typedRadius.edge.y - typedRadius.center.y }, 1, 'The edge handle moves with a typed center')
  await mouseDrag(typedCenter.edge, { x: typedCenter.center.x, y: typedCenter.center.y - spread(typedCenter) })
  const turned = await handles()
  assert(turned.edge.y < turned.center.y - 20 && Math.abs(turned.edge.x - turned.center.x) <= 3, 'The edge handle turns to the north')
  const turnedRadius = await field('radiusMeters')
  await fill('radiusMeters', '')
  await wait(`document.querySelectorAll('[data-handle]').length === 0`, 'no handles while the radius is empty')
  await fill('radiusMeters', turnedRadius)
  await wait(`document.querySelectorAll('[data-handle]').length === 2`, 'handles after retyping the radius')
  near((await handles()).edge, turned.edge, 2, 'Retyping the radius keeps the bearing where the edge handle was released')

  await click('Discard changes')
  await wait(`document.querySelector('[name=radiusMeters]').value === '200'`, 'discarded draft')
  await pause(200)
  const discarded = await handles()
  near(discarded.center, savedHandles.center, 1, 'Discard returns the center handle to the saved circle')
  near(discarded.edge, savedHandles.edge, 1, 'Discard returns the edge handle to the saved circle')

  await evaluate(`(() => {
    const select = document.querySelector('select[name=geofenceShape]')
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'POLYGON')
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await wait(`document.querySelectorAll('[data-handle]').length === 0`, 'no handles in four-point mode')
  await evaluate(`(() => {
    const select = document.querySelector('select[name=geofenceShape]')
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'CIRCLE')
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await fill('radiusMeters', '')
  await wait(`document.querySelectorAll('[data-handle]').length === 0`, 'no handles without a valid radius')
  const map = await evaluate(`(() => {
    const box = document.querySelector(${JSON.stringify(mapSelector)}).getBoundingClientRect()
    return { x: box.x + box.width * 0.2, y: box.y + box.height * 0.8 }
  })()`)
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: map.x, y: map.y, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: map.x, y: map.y, button: 'left', clickCount: 1 })
  await wait(`document.querySelector('[name=radiusMeters]').value === '100' && document.querySelectorAll('[data-handle]').length === 2`,
    'a picked center with a 100 m radius')
  near((await handles()).center, map, 3, 'The picked center carries the center handle')
  console.log('PASS fields: typing moves the handles, Discard restores them, four-point mode has none, and a picked center fills 100 m.')
  if (!reached('save')) return

  await openProfile()
  const start = await handles()
  await mouseDrag(start.center, { x: start.center.x - 40, y: start.center.y - 30 })
  const afterMove = await handles()
  await mouseDrag(afterMove.edge, { x: afterMove.edge.x + 30, y: afterMove.edge.y + 30 })
  const dragged = await fields()
  await click('Save allowed area')
  await waitText('Allowed area saved.')
  const stored = { type: 'CIRCLE', center: { lat: Number(dragged.lat), lon: Number(dragged.lon) }, radiusMeters: Number(dragged.radius) }
  assert.deepEqual(await api('GET'), stored, 'Save stores the dragged circle')
  await send('Page.reload')
  await openProfile()
  await waitText(`Circle centered at ${stored.center.lat}, ${stored.center.lon} with a ${stored.radiusMeters} m radius.`)
  assert.deepEqual(await fields(), dragged, 'Reloading shows the dragged circle as saved')
  assert.equal(await areaBox('Draft allowed area'), null)
  const reloaded = await handles()
  await mouseDrag(reloaded.center, { x: reloaded.center.x + 50, y: reloaded.center.y })
  assert.notDeepEqual(await fields(), dragged)
  await click('Back to overview')
  await onPage('/dashboard')
  await openProfile()
  assert.deepEqual(await fields(), dragged, 'Leaving without saving keeps the saved circle')
  assert.deepEqual(await api('GET'), stored)
  console.log('PASS save: Save stores the dragged circle, a reload shows it as saved, and leaving without saving keeps it.')
  if (!reached('touch')) return

  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await send('Page.reload')
  await openProfile()
  const touchStart = await handles()
  const touchBox = await areaBox('Saved allowed area')
  let touchMid
  await touchDrag(touchStart.center, { x: touchStart.center.x + 40, y: touchStart.center.y + 30 }, async () => {
    touchMid = await fields()
    assert.deepEqual(await areaBox('Saved allowed area'), touchBox, 'The map does not pan during a touch drag')
  })
  assert.notEqual(touchMid.lon, dragged.lon, 'Touch dragging updates the center fields during the drag')
  const touchMoved = await fields()
  assert.notDeepEqual({ lat: touchMoved.lat, lon: touchMoved.lon }, { lat: dragged.lat, lon: dragged.lon })
  assert.equal(touchMoved.radius, dragged.radius)
  assert.deepEqual(await areaBox('Saved allowed area'), touchBox, 'The map stays still after a touch drag of the center')
  const touchHandles = await handles()
  await touchDrag(touchHandles.edge, { x: touchHandles.edge.x + 30, y: touchHandles.edge.y })
  const touchResized = await fields()
  assert(Number(touchResized.radius) > Number(touchMoved.radius), 'Touch dragging the edge grows the radius')
  assert.deepEqual(await areaBox('Saved allowed area'), touchBox, 'The map stays still after a touch drag of the edge')
  assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'), false)
  const emptySpot = await evaluate(`(() => {
    const box = document.querySelector(${JSON.stringify(mapSelector)}).getBoundingClientRect()
    return { x: box.x + box.width * 0.15, y: box.y + box.height * 0.85 }
  })()`)
  await touchDrag(emptySpot, { x: emptySpot.x + 40, y: emptySpot.y - 30 })
  assert.notDeepEqual(await areaBox('Saved allowed area'), touchBox, 'A touch drag away from the handles still pans the map')
  await send('Emulation.setTouchEmulationEnabled', { enabled: false })
  await send('Emulation.clearDeviceMetricsOverride')
  console.log('PASS touch: at 390 px touch drags move and resize the circle while the map stays still.')
  if (!reached('locked')) return

  await openProfile()
  const lockedStart = await handles()
  await mouseDrag(lockedStart.center, { x: lockedStart.center.x + 30, y: lockedStart.center.y })
  await evaluate(`(() => {
    const original = window.fetch
    window.releaseSave = null
    window.fetch = (url, options) => options?.method === 'PUT'
      ? new Promise(resume => { window.releaseSave = () => resume(original(url, options)) })
      : original(url, options)
  })()`)
  await click('Save allowed area')
  await wait('typeof window.releaseSave === "function"', 'pending save')
  const pending = await fields()
  const pendingHandles = await handles()
  await mouseDrag(pendingHandles.center, { x: pendingHandles.center.x + 40, y: pendingHandles.center.y + 40 })
  assert.deepEqual(await fields(), pending, 'The handles are locked while a save is pending')
  await evaluate('window.releaseSave()')
  await waitText('Allowed area saved.')
  assert.equal((await api('GET')).center.lon, Number(pending.lon))
  console.log('PASS locked: the handles do not move while a save is pending.')
})
