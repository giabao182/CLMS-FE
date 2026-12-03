import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const root = resolve(import.meta.dirname, '..')
export async function withDemoBrowser(run, backendEnv = {}) {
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
    const env = { ...process.env, ...backendEnv, PORT: String(apiPort), CLMS_DB_PATH: databasePath, CLMS_API_TARGET: apiOrigin }
    start(process.execPath, [join(backend, 'dist/main.js')], env)
    start(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), '--host', 'localhost', '--port', String(webPort), '--strictPort'], env)
    await until(async () => {
      try { return (await fetch(apiOrigin)).ok && (await fetch(origin)).ok } catch { return false }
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
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data)
      const command = pending.get(message.id)
      if (!command) return
      pending.delete(message.id)
      clearTimeout(command.timer)
      if (message.error) command.reject(new Error(message.error.message))
      else command.done(message.result)
    })
    const send = (method, params = {}) => new Promise((done, reject) => {
      const id = ++sequence
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(new Error(`Chrome command timed out: ${method}`))
      }, 5000)
      pending.set(id, { done, reject, timer })
      socket.send(JSON.stringify({ id, method, params }))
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
    await run({ apiOrigin, backend, origin, runCli, expireSessions, send, evaluate, until, wait, hasText, waitText, go, onPage, back, fill, click })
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
