import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { crc32, deflateSync } from 'node:zlib'

const root = resolve(import.meta.dirname, '..')

function blankTile() {
  const chunk = (type, data) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const checksum = Buffer.alloc(4)
    checksum.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, checksum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(256, 0)
  header.writeUInt32BE(256, 4)
  header.set([8, 2, 0, 0, 0], 8)
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(256 * 3, 0xee)])
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: 256 }, () => row)))), chunk('IEND', Buffer.alloc(0))])
}
const maxGpsSpeedMetersPerSecond = 50
const gpsFreshnessMs = 5_000

function metersBetween(from, to) {
  const radians = (degrees) => degrees * Math.PI / 180
  const haversine = Math.sin(radians(to.lat - from.lat) / 2) ** 2
    + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(radians(to.lon - from.lon) / 2) ** 2
  return 2 * 6_371_008.8 * Math.asin(Math.min(1, Math.sqrt(haversine)))
}

export function cardGap(previousHeading) {
  const previous = previousHeading
    ? `headings.find((node) => node.textContent === ${JSON.stringify(previousHeading)})`
    : `document.querySelector('section[aria-label="Your children"] h2')`
  return `(() => {
    const headings = [...document.querySelectorAll('h2')]
    const notifications = headings.find((node) => node.textContent === 'Browser notifications')
    const previous = ${previous}
    let card = notifications
    while (!card.parentElement.contains(previous)) card = card.parentElement
    let before = previous
    while (before.parentElement !== card.parentElement) before = before.parentElement
    return card.getBoundingClientRect().top - before.getBoundingClientRect().bottom
  })()`
}

export function gpsMovePacer() {
  let previous
  return async (lat, lon) => {
    if (previous) {
      const elapsed = Date.now() - previous.at
      if (metersBetween(previous, { lat, lon }) > maxGpsSpeedMetersPerSecond * Math.max(elapsed, 1_000) / 1_000) {
        await new Promise((done) => setTimeout(done, Math.max(0, gpsFreshnessMs + 250 - elapsed)))
      }
    }
    previous = { lat, lon, at: Date.now() }
  }
}

export async function withDemoBrowser(run, backendEnv = {}, { watchdog = false } = {}) {
  const backend = process.env.CLMS_TEST_BACKEND_DIR && resolve(process.env.CLMS_TEST_BACKEND_DIR)
  const chrome = process.env.CLMS_TEST_CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
  assert(backend && existsSync(join(backend, 'dist/main.js')), 'Set CLMS_TEST_BACKEND_DIR to the compiled backend.')
  assert(existsSync(chrome), 'Set CLMS_TEST_CHROME to the Chrome executable.')

  const tempRoot = await realpath(tmpdir())
  const prefix = 'clms-demo1-smoke-'
  const temporary = await mkdtemp(join(tempRoot, prefix))
  const databasePath = join(temporary, 'isolated.sqlite')
  const processes = []
  const delay = (ms) => new Promise((done) => setTimeout(done, ms))
  let socket

  const freePort = () => new Promise((done, reject) => {
    const server = createServer()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port
      server.close(() => done(port))
    })
  })

  async function until(operation, description) {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await operation()) return
      await delay(100)
    }
    throw new Error(`Timed out waiting for ${description}`)
  }

  function start(executable, args, env, cwd = root) {
    const child = spawn(executable, args, { cwd, env, windowsHide: true, stdio: 'ignore' })
    processes.push(child)
    return child
  }

  function expireSessions() {
    const database = new DatabaseSync(databasePath)
    try {
      database.prepare('UPDATE parent_sessions SET expires_at = ?').run(Date.now() - 1)
    } finally {
      database.close()
    }
  }

  try {
    const apiPort = await freePort()
    const webPort = await freePort()
    const debugPort = await freePort()
    const apiOrigin = `http://127.0.0.1:${apiPort}`
    const origin = `http://localhost:${webPort}`
    const env = { ...process.env, CLMS_MFA_ENCRYPTION_KEY: randomBytes(32).toString('base64url'), ...backendEnv, PORT: String(apiPort), CLMS_DB_PATH: databasePath, CLMS_API_TARGET: apiOrigin }
    start(process.execPath, [join(backend, 'dist/main.js')], env)
    if (watchdog) start(process.execPath, [join(backend, 'dist/watchdog/main.js')], env)
    start(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), '--host', 'localhost', '--port', String(webPort), '--strictPort'], env)
    await until(async () => {
      try {
        const health = await fetch(`${apiOrigin}/health`)
        if (!health.ok || (watchdog && (await health.json()).watchdog !== 'running')) return false
        return (await fetch(origin)).ok
      } catch { return false }
    }, 'local backend and frontend')

    start(chrome, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
      `--remote-debugging-port=${debugPort}`, `--user-data-dir=${join(temporary, 'chrome')}`, 'about:blank'], env)
    let debugUrl
    await until(async () => {
      try {
        const pages = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()
        debugUrl = pages.find((page) => page.type === 'page')?.webSocketDebuggerUrl
        return debugUrl
      } catch { return false }
    }, 'headless Chrome')
    socket = new WebSocket(debugUrl)
    await new Promise((done, reject) => {
      const timer = setTimeout(() => reject(new Error('Chrome connection timed out')), 5000)
      socket.addEventListener('open', () => { clearTimeout(timer); done() }, { once: true })
      socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Chrome connection failed')) }, { once: true })
    })

    const pending = new Map()
    let sequence = 0
    const tiles = { png: blankTile(), requests: [], failing: false, fail(value) { this.failing = value } }
    const events = []
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data)
      if (message.method === 'Fetch.requestPaused') {
        const { requestId, request } = message.params
        tiles.requests.push({ url: request.url, headers: request.headers })
        socket.send(JSON.stringify(tiles.failing
          ? { id: ++sequence, method: 'Fetch.failRequest', params: { requestId, errorReason: 'InternetDisconnected' } }
          : { id: ++sequence, method: 'Fetch.fulfillRequest', params: { requestId, responseCode: 200, body: tiles.png.toString('base64'),
            responseHeaders: [{ name: 'Content-Type', value: 'image/png' }, { name: 'Access-Control-Allow-Origin', value: '*' }] } }))
        return
      }
      if (message.method) events.push(message)
      const command = pending.get(message.id)
      if (!command) return
      pending.delete(message.id)
      clearTimeout(command.timer)
      if (message.error) command.reject(new Error(message.error.message))
      else command.done(message.result)
    })
    const send = (method, params = {}, sessionId) => new Promise((done, reject) => {
      const id = ++sequence
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(new Error(`Chrome command timed out: ${method}`))
      }, 5000)
      pending.set(id, { done, reject, timer })
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
    })
    const evaluate = async (expression) => {
      const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true })
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
      return result.result.value
    }
    const wait = (expression, description) => until(() => evaluate(expression), description)
    const hasText = (value) => `document.body?.innerText.includes(${JSON.stringify(value)})`
    const waitText = (value) => wait(hasText(value), value)
    const go = (path) => send('Page.navigate', { url: origin + path })
    const onPage = (path) => wait(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector("h1")`, path)
    const back = async () => {
      const history = await send('Page.getNavigationHistory')
      const previous = history.currentIndex - 1
      assert(previous >= 0)
      await send('Page.navigateToHistoryEntry', { entryId: history.entries[previous].id })
      await until(async () => (await send('Page.getNavigationHistory')).currentIndex === previous, 'browser Back')
    }
    const fill = (name, value) => evaluate(`(() => {
      const input = document.querySelector('input[name=' + ${JSON.stringify(name)} + ']')
      if (!input) throw Error('Input missing')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)})
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
    const click = (label) => evaluate(`(() => {
      const controls = [...document.querySelectorAll('button'), ...document.querySelectorAll('a')]
      const control = controls.find(node => node.textContent.trim() === ${JSON.stringify(label)})
      if (!control || control.disabled) throw Error('Control unavailable')
      control.click()
    })()`)
    const runCli = (name, ...args) => execFileSync(process.execPath, [join(backend, `dist/children/${name}.cli.js`), ...args], {
      cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()

    await send('Page.enable')
    await send('Network.enable')
    await send('Fetch.enable', { patterns: [{ urlPattern: '*openstreetmap.org/*', requestStage: 'Request' }] })
    await run({ tiles, events, databasePath, apiOrigin, backend, origin, runCli, expireSessions, send, evaluate, until, wait, hasText, waitText, go, onPage, back, fill, click })
  } finally {
    socket?.close()
    for (const child of processes.reverse()) child.kill()
    await delay(1200)
    const actualTemporary = await realpath(temporary)
    assert.equal(dirname(actualTemporary), tempRoot)
    assert(basename(actualTemporary).startsWith(prefix))
    await rm(actualTemporary, { recursive: true, force: true, maxRetries: 8, retryDelay: 500 })
  }
}
