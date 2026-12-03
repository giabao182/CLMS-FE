import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const root = resolve(import.meta.dirname, '..')
const backend = process.env.CLMS_TEST_BACKEND_DIR && resolve(process.env.CLMS_TEST_BACKEND_DIR)
const chrome = process.env.CLMS_TEST_CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const through = process.argv[2] ?? 'session'
assert(['account', 'profile', 'session'].includes(through))
assert(backend && existsSync(join(backend, 'dist/main.js')), 'Set CLMS_TEST_BACKEND_DIR to the compiled backend.')
assert(existsSync(chrome), 'Set CLMS_TEST_CHROME to the Chrome executable.')

const tempRoot = await realpath(tmpdir())
const prefix = 'clms-scrum13-smoke-'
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
  const env = { ...process.env, PORT: String(apiPort), CLMS_DB_PATH: databasePath, CLMS_API_TARGET: apiOrigin }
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
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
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
  const emailA = `parent-a-${randomUUID()}@example.test`
  const emailB = `parent-b-${randomUUID()}@example.test`
  const password = 'Fictitious-demo-password-123'

  const register = async (email) => {
    await go('/register')
    await onPage('/register')
    await fill('email', email)
    await fill('password', password)
    await fill('confirmPassword', password)
    await click('Create account')
  }
  const signIn = async (email, submittedPassword = password) => {
    await onPage('/login')
    await fill('email', email)
    await fill('password', submittedPassword)
    await click('Sign in')
  }

  await send('Page.enable')
  await send('Network.enable')
  await go('/dashboard')
  await onPage('/login')
  await register(emailA.toUpperCase())
  await waitText('Account created')
  await waitText(emailA)
  await wait('document.activeElement?.textContent === "Account created"', 'keyboard focus on registration confirmation')
  await register(emailA)
  await waitText('This email is already registered.')
  await register(emailB)
  await waitText('Account created')
  await go('/login')
  await signIn(emailA, 'wrong-password')
  await waitText('The email or password is incorrect.')
  await signIn(emailA)
  await onPage('/dashboard')
  await waitText('No child profiles')
  const cookies = (await send('Network.getCookies')).cookies
  const session = cookies.find((cookie) => cookie.name === '__Host-clms-session')
  assert(session?.secure && session.httpOnly && session.sameSite === 'Lax')
  console.log('PASS account: website registration, duplicate email, sign-in, secure cookie, and empty account.')

  if (through !== 'account') {
    execFileSync(process.execPath, [join(backend, 'dist/children/seed-demo-children.cli.js'), emailA, emailB], { cwd: root, env, stdio: 'ignore' })
    await click('Refresh profiles')
    await waitText('Demo Child A')
    assert.equal(await evaluate(hasText('Demo Child B')), false)
    const profilePath = await evaluate('document.querySelector(\'a[href^="/dashboard/children/"]\').pathname')
    await click('Open profile')
    await onPage(profilePath)
    await waitText('Demo Child A')
    const alternatePath = profilePath.replace('/dashboard/children/', '/Dashboard/Children/')
    await go(alternatePath)
    await onPage(alternatePath)
    await waitText('Demo Child A')
    assert.equal(await evaluate('document.title'), 'Child profile | CLMS')
    await go(profilePath)
    await onPage(profilePath)
    await waitText('Demo Child A')
    await fill('displayName', '')
    await click('Save name')
    await waitText('Enter a display name with 1–100 characters.')
    await fill('displayName', 'A'.repeat(101))
    await click('Save name')
    await waitText('Enter a display name with 1–100 characters.')
    const fullLengthName = 'A'.repeat(100)
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
    await fill('displayName', ` ${fullLengthName} `)
    await click('Save name')
    await waitText('Name saved.')
    assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'), false)
    await click('Back to overview')
    await onPage('/dashboard')
    await waitText(fullLengthName)
    assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'), false)
    await click('Open profile')
    await onPage(profilePath)
    await waitText(fullLengthName)
    await send('Emulation.clearDeviceMetricsOverride')
    await fill('displayName', 'Child A Updated')
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
    await click('Save name')
    await waitText('Cannot reach the server.')
    assert.equal(await evaluate('document.querySelector("input[name=displayName]").value'), 'Child A Updated')
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
    await click('Save name')
    await waitText('Name saved.')
    await send('Page.reload')
    await onPage(profilePath)
    await wait('document.querySelector("h1")?.textContent === "Child A Updated"', 'saved name after reload')
    console.log('PASS profile: owner list and detail, validation, rename, and persisted name after reload.')

    if (through === 'session') {
      await click('Sign out')
      await onPage('/login')
      await back()
      await onPage('/login')
      assert.equal(await evaluate(hasText('Child A Updated')), false)
      await go(profilePath)
      await onPage('/login')
      await signIn(emailB)
      await onPage('/dashboard')
      await waitText('Demo Child B')
      assert.equal(await evaluate(hasText('Child A Updated')), false)
      await go(profilePath)
      await waitText('This child profile is unavailable for your account.')
      assert.equal(await evaluate(hasText('Child A Updated')), false)
      assert.equal(await evaluate(`fetch('/children/' + ${JSON.stringify(profilePath.split('/').at(-1))}, {
        method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({displayName:'Denied change'})
      }).then(response => response.status)`), 404)
      for (const legacyPath of ['/mfa', '/tracking', '/devices', '/geofences', '/alerts']) {
        await go(legacyPath)
        await onPage(legacyPath)
        await waitText('Page not found')
      }
      await go('/dashboard')
      await waitText('Demo Child B')
      await evaluate('window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }))')
      assert.equal(await evaluate(hasText('Demo Child B')), false, 'Protected content is removed before history caching')
      expireSessions()
      await evaluate('window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }))')
      await onPage('/login')
      assert.equal(await evaluate(hasText('Demo Child B')), false)
      await signIn(emailA)
      await onPage('/dashboard')
      await waitText('Child A Updated')
      await go(profilePath)
      await waitText('Child A Updated')
      console.log('PASS session: logout and Back, denied cross-parent read/write, hidden mock pages, and expiry on history restoration.')
    }
  }
} finally {
  socket?.close()
  for (const child of processes.reverse()) child.kill()
  await delay(1200)
  const actualTemporary = await realpath(temporary)
  assert.equal(dirname(actualTemporary), tempRoot)
  assert(basename(actualTemporary).startsWith(prefix))
  await rm(actualTemporary, { recursive: true, force: true, maxRetries: 8, retryDelay: 500 })
}
