import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { withDemoBrowser } from './demo-browser.mjs'

const deviceId = randomUUID()
const thingId = randomUUID()
const token = randomBytes(32).toString('base64url')
const password = 'Fictitious-parent-password-123'
const viewports = [{ width: 390, height: 844 }, { width: 1280, height: 800 }]

await withDemoBrowser(async ({ apiOrigin, backend, origin, runCli, send, evaluate, wait, waitText, go, onPage, fill, click }) => {
  const signatures = { button: null, card: null }
  const resize = ({ width, height }) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  const pressTab = async () => {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
    }
  }

  const checkPage = async (page, width, primary) => {
    const where = `${page} at ${width} px`
    await evaluate('window.scrollTo(0, 0)')
    assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true, `${where} has no horizontal scroll`)
    assert.equal(await evaluate(`document.fonts.ready.then(() => getComputedStyle(document.body).fontFamily.startsWith('"Inter Variable"')
      && [...document.fonts].some((font) => font.family.includes('Inter Variable') && font.status === 'loaded'))`), true, `${where} uses Inter`)

    const styles = await evaluate(`(() => {
      const control = [...document.querySelectorAll(${JSON.stringify(primary.tag)})]
        .find((node) => node.closest('main') && node.textContent.trim() === ${JSON.stringify(primary.text)})
      if (!control) return null
      const read = (node, names) => Object.fromEntries(names.map((name) => [name, getComputedStyle(node)[name]]))
      let card = control.parentElement
      while (card && (getComputedStyle(card).borderTopLeftRadius === '0px' || getComputedStyle(card).backgroundColor === 'rgba(0, 0, 0, 0)')) {
        card = card.parentElement
      }
      return {
        button: read(control, ['backgroundColor', 'color', 'borderTopLeftRadius', 'fontFamily', 'fontSize', 'fontWeight', 'minHeight']),
        card: card && read(card, ['backgroundColor', 'borderTopLeftRadius', 'borderTopColor', 'borderTopWidth', 'boxShadow']),
      }
    })()`)
    assert(styles?.card, `${where} shows the primary action ${primary.text} inside a card`)
    for (const part of ['button', 'card']) {
      signatures[part] ??= styles[part]
      assert.deepEqual(styles[part], signatures[part], `${where} uses the shared ${part} styles`)
    }

    await evaluate(`(() => {
      window.focusStops = new Set()
      document.querySelector('a[href], button, input, select').focus()
    })()`)
    const stops = []
    for (let step = 0; step < 80; step++) {
      await pressTab()
      const focus = await evaluate(`(() => {
        const node = document.activeElement
        if (!node || node === document.body || window.focusStops.has(node)) return null
        window.focusStops.add(node)
        const style = getComputedStyle(node)
        return { name: node.getAttribute('aria-label') || node.textContent.trim() || node.getAttribute('name') || node.tagName,
          style: style.outlineStyle, width: parseFloat(style.outlineWidth) }
      })()`)
      if (!focus) break
      stops.push(focus.name)
      assert(focus.style !== 'none' && focus.width >= 2, `${where} shows a visible focus ring on ${focus.name}`)
    }
    assert(stops.length >= 2, `${where} moves focus with Tab`)
    if (page === 'Child profile') {
      for (const control of ['Street map', 'Zoom in', 'Save allowed area', 'displayName']) {
        assert(stops.some((name) => name.startsWith(control)), `${where} reaches ${control} with Tab`)
      }
    }
  }

  const register = async (email) => {
    const response = await fetch(`${origin}/auth/register`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
    })
    assert.equal(response.status, 201)
  }
  const emailA = `parent-a-${randomUUID()}@example.test`
  const emailB = `parent-b-${randomUUID()}@example.test`
  await register(emailA)
  await register(emailB)
  runCli('seed-demo-children', emailA, emailB)

  for (const viewport of viewports) {
    await resize(viewport)
    await go('/login')
    await onPage('/login')
    await checkPage('Sign-in', viewport.width, { tag: 'button', text: 'Sign in' })
    await go('/register')
    await onPage('/register')
    await checkPage('Registration', viewport.width, { tag: 'button', text: 'Create account' })
    await go('/no-such-page')
    await onPage('/no-such-page')
    await checkPage('Not-found page', viewport.width, { tag: 'a', text: 'Back to overview' })
  }
  console.log('PASS account pages: sign-in, registration, and not found share tokens and components at 390 and 1280 px.')

  await go('/login')
  await onPage('/login')
  await fill('email', emailA)
  await fill('password', password)
  await click('Sign in')
  await onPage('/dashboard')
  const profilePath = await evaluate(`(async () => {
    while (!document.querySelector('a[href^="/dashboard/children/"]')) await new Promise((done) => setTimeout(done, 50))
    return document.querySelector('a[href^="/dashboard/children/"]').pathname
  })()`)
  const childId = decodeURIComponent(profilePath.split('/').at(-1))
  const childPath = `/children/${encodeURIComponent(childId)}`
  const writeFromPage = (method, path, body) => evaluate(`fetch(${JSON.stringify(path)}, {
    method: ${JSON.stringify(method)}, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${JSON.stringify(body)}),
  }).then(response => response.status)`)
  assert.equal(await writeFromPage('PUT', `${childPath}/geofence`, { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }), 200)
  assert.equal(await writeFromPage('POST', `${childPath}/pairing`, { code: runCli('issue-pairing-code', childId, deviceId, thingId) }), 201)

  const fixture = JSON.parse(await readFile(join(backend, 'test/fixtures/arduino-gps-webhook.json'), 'utf8'))
  const reportOutside = async () => {
    const payload = { ...fixture, event_id: randomUUID(), device_id: deviceId, thing_id: thingId,
      values: fixture.values.map((item) => item.name === 'Gps'
        ? { ...item, value: { lat: 10.8, lon: 106.7 }, updated_at: new Date(Date.now() - 20).toISOString() } : item) }
    const response = await fetch(`${apiOrigin}/webhooks/arduino/gps/${token}`, {
      method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' },
    })
    assert.equal(response.status, 204)
  }
  await reportOutside()
  assert.equal(await writeFromPage('PUT', `${childPath}/geofence/monitoring`, { enabled: true }), 200)

  for (const viewport of viewports) {
    await resize(viewport)
    await go('/dashboard')
    await onPage('/dashboard')
    await waitText('Open profile')
    await checkPage('Overview', viewport.width, { tag: 'a', text: 'Open profile' })

    await reportOutside()
    await go(profilePath)
    await onPage(profilePath)
    await wait(`Boolean(document.querySelector('[aria-label="Out-of-area alert"]') && document.querySelector('.leaflet-container')
      && [...document.querySelectorAll('h2')].some((node) => node.textContent.trim() === 'Status'))`, 'monitored child profile')
    await waitText('10.8, 106.7')
    await checkPage('Child profile', viewport.width, { tag: 'button', text: 'Save allowed area' })
    const layout = await evaluate(`(() => {
      window.scrollTo(0, 0)
      const box = (node) => node.getBoundingClientRect().toJSON()
      const status = [...document.querySelectorAll('h2')].find((node) => node.textContent.trim() === 'Status').closest('section')
      return {
        banner: box(document.querySelector('[aria-label="Out-of-area alert"]')),
        status: box(status),
        map: box(document.querySelector('.leaflet-container')),
        height: window.innerHeight,
      }
    })()`)
    for (const region of ['banner', 'status', 'map']) {
      assert(layout[region].top >= 0 && layout[region].top < layout.height, `Child profile at ${viewport.width} px shows the ${region} in the first viewport`)
    }
    if (viewport.width >= 1024) {
      assert(layout.map.right <= layout.status.left && layout.map.top < layout.status.bottom,
        'Child profile at 1280 px places the map beside the status card')
    } else {
      assert(layout.map.top >= layout.status.bottom - 1, 'Child profile at 390 px places the map below the status card')
    }
  }
  console.log('PASS signed-in pages: the overview and a monitored child profile share tokens and components, and the banner, status, and map open in the first viewport at 390 and 1280 px.')
}, { CLMS_ARDUINO_WEBHOOK_TOKEN: token, CLMS_ARDUINO_WEBHOOK_DEVICE_ID: deviceId })
