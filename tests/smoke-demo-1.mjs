import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, realpath, rm, readFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, resolve, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const root = resolve(import.meta.dirname, '..')
const backend = process.env.CLMS_TEST_BACKEND_DIR && resolve(process.env.CLMS_TEST_BACKEND_DIR)
assert(backend && existsSync(join(backend, 'dist/main.js')), 'Set CLMS_TEST_BACKEND_DIR to a compiled Demo 1 backend with installed dependencies.')
const temporaryRoot = await realpath(tmpdir())
const temporaryPrefix = 'clms-demo1-smoke-'
const temporary = await mkdtemp(join(temporaryRoot, temporaryPrefix))
const databasePath = join(temporary, 'isolated.sqlite')
const processes = []
const delay = (ms) => new Promise((resolveDelay) => setTimeout(resolveDelay, ms))
const freePort = () => new Promise((resolvePort) => {
  const server = createServer()
  server.listen(0, '127.0.0.1', () => {
    const port = server.address().port
    server.close(() => resolvePort(port))
  })
})
const apiPort = await freePort()
const webPort = await freePort()
const debugPort = await freePort()
const origin = `http://localhost:${webPort}`
const apiOrigin = `http://127.0.0.1:${apiPort}`
const token = randomBytes(32).toString('base64url')
const deviceId = randomUUID()
const thingId = randomUUID()
const environment = {
  ...process.env,
  CLMS_DB_PATH: databasePath,
  PORT: String(apiPort),
  CLMS_ARDUINO_WEBHOOK_TOKEN: token,
  CLMS_ARDUINO_WEBHOOK_DEVICE_ID: deviceId,
  CLMS_API_TARGET: apiOrigin,
}
let browserSocket
let deliveryTimer
let backendOutput = ''

function start(args, cwd = root) {
  const process = spawn(globalThis.process.execPath, args, { cwd, env: environment, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  process.stdout.on('data', (data) => { backendOutput = (backendOutput + data).slice(-12000) })
  process.stderr.on('data', (data) => { backendOutput = (backendOutput + data).slice(-12000) })
  processes.push(process)
  return process
}

async function until(operation, description, attempts = 100) {
  for (let i = 0; i < attempts; i++) {
    if (await operation()) return
    await delay(100)
  }
  throw new Error(`Timed out waiting for ${description}`)
}

function parentClient() {
  let cookie = ''
  return {
    get cookie() { return cookie },
    async call(path, method = 'GET', body, expected = 200, extraHeaders = {}) {
      const response = await fetch(origin + '/api' + path, {
        method,
        headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), Origin: origin, ...extraHeaders },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      assert.equal(response.status, expected, `${method} ${path}`)
      const setCookie = response.headers.getSetCookie()[0]
      if (setCookie) cookie = setCookie.split(';')[0]
      if (response.status === 204) return null
      return response.json()
    },
  }
}

let previousTime = 0
async function gps(lat, lon) {
  const fixture = JSON.parse(await readFile(join(backend, 'test/fixtures/arduino-gps-webhook.json'), 'utf8'))
  const now = Math.max(Date.now() - 20, previousTime + 1)
  previousTime = now
  fixture.event_id = randomUUID()
  fixture.device_id = deviceId
  fixture.thing_id = thingId
  const variable = fixture.values.find((value) => value.name === 'Gps')
  variable.value = { lat, lon }
  variable.updated_at = new Date(now).toISOString()
  const response = await fetch(`${apiOrigin}/webhooks/arduino/gps/${token}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fixture),
  })
  assert.equal(response.status, 204, 'Synthetic GPS ingestion')
}

try {
  start([join(backend, 'dist/main.js')])
  start([join(root, 'node_modules/vite/bin/vite.js'), '--host', 'localhost', '--port', String(webPort), '--strictPort'])
  await until(async () => {
    try { return (await fetch(apiOrigin)).ok && (await fetch(origin)).ok } catch { return false }
  }, 'isolated API and Vite startup')

  const a = parentClient()
  const b = parentClient()
  const anonymous = parentClient()
  const emailA = `parent-a-${randomUUID()}@example.test`
  const emailB = `parent-b-${randomUUID()}@example.test`
  const password = 'Fictitious-demo-password-123'
  await anonymous.call('/children', 'GET', undefined, 401)
  await a.call('/auth/register', 'POST', { email: emailA, password }, 201)
  await b.call('/auth/register', 'POST', { email: emailB, password }, 201)
  await a.call('/auth/register', 'POST', { email: emailA, password }, 409)
  await anonymous.call('/auth/login', 'POST', { email: emailA, password: 'wrong-password' }, 401)
  await a.call('/auth/login', 'POST', { email: emailA, password })
  await b.call('/auth/login', 'POST', { email: emailB, password })
  const cli = (name, args) => execFileSync(process.execPath, [join(backend, `dist/children/${name}.cli.js`), ...args], { cwd: root, env: environment, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  cli('seed-demo-children', [emailA, emailB])
  const [childA] = await a.call('/children')
  const [childB] = await b.call('/children')
  await b.call(`/children/${childA.id}`, 'GET', undefined, 404)
  await anonymous.call(`/children/${childA.id}`, 'GET', undefined, 401)
  await a.call(`/children/${childA.id}`, 'PATCH', { displayName: 'Blocked' }, 403, { Origin: 'http://untrusted.example' })
  await a.call(`/children/${childA.id}/geofence/monitoring`, 'PUT', { enabled: true }, 409)
  const codeA = cli('issue-pairing-code', [childA.id, deviceId, thingId])
  const codeB = cli('issue-pairing-code', [childB.id, deviceId, thingId])
  await a.call(`/children/${childA.id}/pairing`, 'POST', { code: '000000000000' }, 400)
  console.log('PASS HTTP: register/login, duplicate email, anonymous and cross-parent access, CSRF rejection, pairing validation, missing-geofence conflict.')

  const chrome = process.env.CLMS_TEST_CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
  assert(existsSync(chrome), 'Chrome unavailable. Set CLMS_TEST_CHROME for browser smoke testing.')
  const browser = spawn(chrome, ['--headless=new', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${join(temporary, 'browser')}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
  processes.push(browser)
  let browserFailure
  browser.on('error', (error) => { browserFailure = error })
  let pages
  await until(async () => {
    if (browserFailure || browser.exitCode !== null) throw new Error('Chrome could not start in this environment. Browser smoke is unverified.')
    try { pages = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`, { signal: AbortSignal.timeout(500) })).json(); return pages.some((page) => page.type === 'page') } catch { return false }
  }, 'headless browser startup')
  browserSocket = new WebSocket(pages.find((page) => page.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolveOpen, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome WebSocket open timed out')), 5000)
    browserSocket.onopen = () => { clearTimeout(timer); resolveOpen() }
    browserSocket.onerror = () => { clearTimeout(timer); reject(new Error('Chrome WebSocket could not open')) }
  })
  let sequence = 0
  const pending = new Map()
  const exceptions = []
  browserSocket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (message.id) {
      const request = pending.get(message.id)
      if (!request) return
      pending.delete(message.id)
      clearTimeout(request.timer)
      if (message.error) request.reject(new Error(JSON.stringify(message.error)))
      else request.resolve(message.result)
    } else if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text)
  }
  const send = (method, params = {}) => new Promise((resolveRequest, reject) => {
    const id = ++sequence
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error('Chrome command timed out: ' + method))
    }, 5000)
    pending.set(id, { resolve: resolveRequest, reject, timer })
    browserSocket.send(JSON.stringify({ id, method, params }))
  })
  browserSocket.onclose = () => {
    for (const request of pending.values()) {
      clearTimeout(request.timer)
      request.reject(new Error('Chrome WebSocket closed'))
    }
    pending.clear()
  }
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
    return result.result.value
  }
  const wait = (expression) => until(() => evaluate(expression), expression)
  const go = async (path) => { await send('Page.navigate', { url: origin + path }); await wait('!!document.querySelector("h1")') }
  const fill = (label, value) => evaluate(`(() => {
    const label = [...document.querySelectorAll('label')].find(node => node.textContent === ${JSON.stringify(label)});
    const input = document.getElementById(label.htmlFor);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  const click = (text) => evaluate(`(() => { const button = [...document.querySelectorAll('button')].find(node => node.textContent.trim() === ${JSON.stringify(text)}); if (!button || button.disabled) throw Error('Button unavailable'); button.click(); })()`)
  const select = (id, value) => evaluate(`(() => { const input = document.getElementById(${JSON.stringify(id)}); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(input, ${JSON.stringify(value)}); input.dispatchEvent(new Event('change', { bubbles: true })); })()`)
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await go('/tracking')
  await wait('location.pathname === "/login"')
  const browserEmail = `browser-${randomUUID()}@example.test`
  await go('/register')
  await fill('Email', browserEmail)
  await fill('Password', password)
  await fill('Confirm password', password)
  await click('Create account')
  await wait('document.body.textContent.includes("Account created")')
  await go('/login')
  await fill('Email', browserEmail)
  await fill('Password', password)
  await click('Sign in')
  await wait('location.pathname === "/dashboard" && document.body.textContent.includes("No child profiles")')
  await click('Sign out')
  await wait('location.pathname === "/login"')
  await fill('Email', emailA)
  await fill('Password', password)
  await click('Sign in')
  await wait('location.pathname === "/dashboard" && document.body.textContent.includes("Demo Child A")')
  const cookies = (await send('Network.getCookies')).cookies
  const sessionCookie = cookies.find((cookie) => cookie.name === '__Host-clms-session')
  assert(sessionCookie?.httpOnly && sessionCookie.secure && sessionCookie.sameSite === 'Lax', 'Browser must accept the protected Secure session cookie')
  await send('Page.reload')
  await wait('document.body.textContent.includes("Demo Child A") && !!document.querySelector("h1")')
  await wait('document.activeElement.id === "main-content"')
  await go(`/devices?child=${childA.id}`)
  await wait('!!document.querySelector("input[name=pairingCode]")')
  await fill('New display name', 'Child A Updated')
  await click('Save name')
  await wait('document.querySelector(\'[aria-label="Selected child"] h2\')?.textContent === "Child A Updated"')
  await fill('Pairing code', codeA)
  await evaluate('document.querySelector(".integration-form input[type=checkbox]").click()')
  await click('Pair device')
  await wait('!!document.querySelector(\'dl[aria-label="Pairing details"]\')')
  await b.call(`/children/${childB.id}/pairing`, 'POST', { code: codeB }, 409)
  await go(`/geofences?child=${childA.id}`)
  await wait('!!document.getElementById("shape")')
  await evaluate('document.querySelector(\'button[aria-label="Choose a point on the map"]\').focus()')
  await wait('document.activeElement.getAttribute("aria-label") === "Choose a point on the map"')
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 })
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
  await wait('[...document.querySelectorAll("input[type=number]")].some(input => Number(input.value) > 0)')
  await fill('Center latitude', '10.77')
  await fill('Center longitude', '106.66')
  await fill('Radius (meters)', '100')
  await click('Save geofence')
  await wait('[...document.querySelectorAll("h2")].some(node => node.textContent === "Edit geofence")')
  await go(`/tracking?child=${childA.id}`)
  await wait('[...document.querySelectorAll("button")].some(node => node.textContent === "Turn monitoring on")')
  await click('Turn monitoring on')
  await wait('document.querySelector(".badge--warning")?.textContent === "Unknown"')
  await gps(10.80, 106.68)
  deliveryTimer = setInterval(() => void gps(10.80, 106.68).catch(() => {}), 1200)
  await wait('document.querySelector(".badge--danger")?.textContent === "Outside zone"')
  await wait('document.querySelector(\'svg[aria-label^="Coordinate map"]\')?.textContent.includes("Current location")')
  const firstAlert = (await a.call(`/children/${childA.id}/geofence`)).activeAlert
  assert(firstAlert)
  await delay(1300)
  assert.equal((await a.call(`/children/${childA.id}/geofence`)).activeAlert.id, firstAlert.id)
  clearInterval(deliveryTimer)
  deliveryTimer = undefined
  await wait('document.querySelector(".badge--warning")?.textContent === "Unknown"')
  await wait('document.querySelector(\'svg[aria-label^="Coordinate map"]\')?.textContent.includes("Last known location")')
  assert.equal(await evaluate('!!document.querySelector(\'[aria-label="Active alert"]\')'), false)
  await gps(10.77, 106.66)
  await wait('document.querySelector(".badge--success")?.textContent === "Inside zone"')
  assert.equal((await a.call(`/children/${childA.id}/geofence`)).activeAlert, null)
  await gps(10.80, 106.68)
  deliveryTimer = setInterval(() => void gps(10.80, 106.68).catch(() => {}), 1200)
  await wait('document.querySelector(".badge--danger")?.textContent === "Outside zone"')
  const nextAlert = (await a.call(`/children/${childA.id}/geofence`)).activeAlert
  assert.notEqual(nextAlert.id, firstAlert.id)
  await go(`/alerts?child=${childA.id}`)
  await wait(`document.querySelector('[aria-label="Active alert"]')?.textContent.includes(${JSON.stringify(nextAlert.id)})`)
  await go(`/geofences?child=${childA.id}`)
  await wait('!!document.getElementById("shape")')
  await select('shape', 'POLYGON')
  const points = [[10.76, 106.65], [10.76, 106.67], [10.78, 106.67], [10.78, 106.65]]
  for (let i = 0; i < points.length; i++) {
    await fill(`Point ${i + 1} latitude`, String(points[i][0]))
    await fill(`Point ${i + 1} longitude`, String(points[i][1]))
  }
  await click('Save geofence')
  await until(async () => (await a.call(`/children/${childA.id}/geofence`)).geofence.type === 'POLYGON', 'saved polygon')
  await wait('document.querySelector("[role=status]")?.textContent === "Geofence saved."')
  await fill('Point 2 latitude', '10.78')
  await fill('Point 2 longitude', '106.67')
  await fill('Point 3 latitude', '10.76')
  await fill('Point 3 longitude', '106.67')
  await click('Save geofence')
  await wait('document.body.textContent.includes("The geofence coordinates or shape were rejected by the server.")')
  assert.deepEqual((await a.call(`/children/${childA.id}/geofence`)).geofence.points, points.map(([lat, lon]) => ({ lat, lon })))
  await go(`/tracking?child=${childA.id}`)
  await wait('[...document.querySelectorAll("button")].some(node => node.textContent === "Turn monitoring off")')
  await click('Turn monitoring off')
  await wait('document.body.textContent.includes("Location assessment is off.")')
  await gps(10.80, 106.68)
  assert.equal((await a.call(`/children/${childA.id}/geofence`)).activeAlert, null)
  clearInterval(deliveryTimer)
  deliveryTimer = undefined
  for (const width of [390, 1440]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: false })
    assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'), false, 'Horizontal overflow')
  }
  const replayCookie = `${sessionCookie.name}=${sessionCookie.value}`
  await click('Sign out')
  await wait('location.pathname === "/login"')
  assert.equal((await fetch(origin + '/api/children', { headers: { Cookie: replayCookie } })).status, 401)
  await go('/dashboard')
  await wait('location.pathname === "/login"')
  await fill('Email', emailB)
  await fill('Password', password)
  await click('Sign in')
  await wait('location.pathname === "/dashboard" && document.body.textContent.includes("Demo Child B")')
  assert.equal(await evaluate('document.body.textContent.includes("Child A Updated")'), false)
  await go(`/tracking?child=${childA.id}`)
  await wait('document.body.textContent.includes("unavailable for your account")')
  await select('selected-child', childB.id)
  await wait('document.querySelector(\'[aria-label="Selected child"] h2\')?.textContent === "Demo Child B"')
  const database = new DatabaseSync(databasePath)
  database.prepare('UPDATE parent_sessions SET expires_at = ?').run(Date.now() - 1)
  database.close()
  await wait('location.pathname === "/login"')
  assert.deepEqual(exceptions, [])
  console.log('PASS browser: registration, login/reload and focus, localhost Secure cookie, rename/pair, keyboard map selection, circle/polygon save and validation, fresh/last known GPS, monitoring, alerts and expiry/recovery, logout/replay, account B isolation and expired-session redirect, mobile/desktop layout.')
  browserSocket.send(JSON.stringify({ id: ++sequence, method: 'Browser.close' }))
} catch (error) {
  console.error(error.message)
  console.error('Smoke failed. Backend output retained only in memory; no credentials are printed.')
  process.exitCode = 1
} finally {
  clearInterval(deliveryTimer)
  browserSocket?.close()
  for (const process of processes.reverse()) process.kill()
  await delay(1200)
  const resolvedTemporary = await realpath(temporary)
  assert.equal(dirname(resolvedTemporary), temporaryRoot)
  assert(basename(resolvedTemporary).startsWith(temporaryPrefix))
  await rm(resolvedTemporary, { recursive: true, force: true, maxRetries: 8, retryDelay: 500 })
  assert(!existsSync(resolvedTemporary))
  console.log('Removed isolated SQLite, browser profile and temporary smoke files.')
}
