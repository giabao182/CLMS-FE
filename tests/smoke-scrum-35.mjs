import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { withDemoBrowser } from './demo-browser.mjs'

const deviceId = randomUUID()
const thingId = randomUUID()
const token = randomBytes(32).toString('base64url')
const password = 'Fictitious-demo-password-123'
const alertSelector = JSON.stringify('[aria-label="Out-of-area alert"]')
const warningSelector = JSON.stringify('[aria-label="Location updates stopped"]')

function startMailServer() {
  const mail = { accepting: false, received: [] }
  const server = createServer((socket) => {
    let buffer = ''
    let inData = false
    let message = { to: [], data: '' }
    const reply = (line) => socket.write(`${line}\r\n`)
    reply('220 mail.test ESMTP')
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      while (true) {
        if (inData) {
          const end = buffer.indexOf('\r\n.\r\n')
          if (end === -1) return
          message.data = buffer.slice(0, end)
          buffer = buffer.slice(end + 5)
          inData = false
          mail.received.push(message)
          message = { to: [], data: '' }
          reply('250 Queued')
          continue
        }
        const end = buffer.indexOf('\r\n')
        if (end === -1) return
        const line = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        const command = line.slice(0, 4).toUpperCase()
        if (command === 'EHLO' || command === 'HELO') reply('250 mail.test')
        else if (command === 'MAIL') reply(mail.accepting ? '250 OK' : '451 Try again later')
        else if (command === 'RCPT') {
          message.to.push(line.slice(line.indexOf('<') + 1, line.indexOf('>')))
          reply('250 OK')
        } else if (command === 'DATA') {
          inData = true
          reply('354 End data with <CR><LF>.<CR><LF>')
        } else if (command === 'QUIT') {
          reply('221 Bye')
          socket.end()
        } else reply('250 OK')
      }
    })
    socket.on('error', () => undefined)
  })
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done({ mail, server, port: server.address().port })))
}

async function registerParents(origin) {
  const emails = [`parent-a-${randomUUID()}@example.test`, `parent-b-${randomUUID()}@example.test`]
  for (const email of emails) {
    const response = await fetch(`${origin}/auth/register`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    assert.equal(response.status, 201)
  }
  return emails
}

const { mail, server, port } = await startMailServer()
const backendEnv = {
  CLMS_ARDUINO_WEBHOOK_TOKEN: token,
  CLMS_ARDUINO_WEBHOOK_DEVICE_ID: deviceId,
  CLMS_SMTP_URL: `smtp://127.0.0.1:${port}`,
  CLMS_EMAIL_FROM: 'alerts@example.test',
  CLMS_WEBSITE_URL: 'http://localhost:5173',
  CLMS_WEB_PUSH_PUBLIC_KEY: '',
  CLMS_WEB_PUSH_PRIVATE_KEY: '',
  CLMS_WEB_PUSH_SUBJECT: '',
}

try {
  await withDemoBrowser(async (browser) => {
    const { apiOrigin, backend, origin, runCli, evaluate, wait, go, onPage, fill, click, waitText } = browser
    const [emailA, emailB] = await registerParents(origin)
    runCli('seed-demo-children', emailA, emailB)
    await go('/login')
    await onPage('/login')
    await fill('email', emailA)
    await fill('password', password)
    await click('Sign in')
    await onPage('/dashboard')

    const profilePath = await evaluate('document.querySelector(\'a[href^="/dashboard/children/"]\').pathname')
    const childId = decodeURIComponent(profilePath.split('/').at(-1))
    const childPath = `/children/${encodeURIComponent(childId)}`
    const writeFromPage = (method, path, body) => evaluate(`fetch(${JSON.stringify(path)}, {
      method: ${JSON.stringify(method)}, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${JSON.stringify(body)}),
    }).then(response => response.status)`)
    const fixture = JSON.parse(await readFile(join(backend, 'test/fixtures/arduino-gps-webhook.json'), 'utf8'))
    const reportGps = async (lat, lon) => {
      await new Promise((done) => setTimeout(done, 20))
      const updatedAt = new Date(Date.now() - 20).toISOString()
      const payload = { ...fixture, event_id: randomUUID(), device_id: deviceId, thing_id: thingId,
        values: fixture.values.map((item) => item.name === 'Gps' ? { ...item, value: { lat, lon }, updated_at: updatedAt } : item) }
      const response = await fetch(`${apiOrigin}/webhooks/arduino/gps/${token}`, {
        method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' },
      })
      assert.equal(response.status, 204)
    }
    const statusIn = (selector) => evaluate(`(() => {
      const notice = document.querySelector(${selector})
      const line = notice && [...notice.querySelectorAll('p')].find((node) => node.textContent.startsWith('Browser notification:'))
      return line ? line.textContent : null
    })()`)
    const waitStatus = async (selector, text, keepOutside) => {
      const deadline = Date.now() + 20_000
      while (Date.now() < deadline) {
        if (await statusIn(selector) === text) return
        if (keepOutside) await reportGps(10.78, 106.66)
        await new Promise((done) => setTimeout(done, 500))
      }
      assert.fail(`Expected the delivery status "${text}", saw "${await statusIn(selector)}"`)
    }

    assert.equal(await writeFromPage('PUT', `${childPath}/geofence`, { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }), 200)
    const code = runCli('issue-pairing-code', childId, deviceId, thingId)
    assert.equal(await writeFromPage('POST', `${childPath}/pairing`, { code }), 201)
    await reportGps(10.78, 106.66)
    assert.equal(await writeFromPage('PUT', `${childPath}/geofence/monitoring`, { enabled: true }), 200)
    await go('/dashboard')
    await onPage('/dashboard')
    await wait(`Boolean(document.querySelector(${alertSelector}))`, 'the out-of-area alert')
    await waitStatus(alertSelector, 'Browser notification: failed · Email waiting to send', true)
    assert.equal(mail.received.length, 0)
    console.log('PASS waiting: with no browser subscribed and the mail server refusing, the alert shows the push failed and the email waiting.')

    mail.accepting = true
    await waitStatus(alertSelector, 'Browser notification: failed · Email sent', true)
    assert.equal(mail.received.length, 1)
    assert.deepEqual(mail.received[0].to, [emailA])
    assert.match(mail.received[0].data, /Subject: CLMS: Demo Child A is outside the allowed area/)
    const text = mail.received[0].data.replaceAll('=\r\n', '').replaceAll('=3D', '=')
    assert.ok(text.includes('Location when the alert started: 10.78, 106.66\r\nMap: https://www.openstreetmap.org/?mlat=10.78&mlon=106.66#map=17/10.78/106.66\r\n'))
    console.log('PASS sent: the alert status updates once the fallback email is sent, and the email gives the position and a map link.')

    await go(profilePath)
    await onPage(profilePath)
    await wait(`Boolean(document.querySelector(${warningSelector}))`, 'the interruption warning')
    await waitStatus(warningSelector, 'Browser notification: failed · Email sent', false)
    await waitText('Location updates stopped')
    assert.equal(mail.received.length, 2)
    assert.match(mail.received[1].data, /Subject: CLMS: location updates stopped for Demo Child A/)
    console.log('PASS warning: the location updates stopped warning shows its delivery status.')
  }, backendEnv, { watchdog: true })
} finally {
  server.close()
}
