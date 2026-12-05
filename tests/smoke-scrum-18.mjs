import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { withDemoBrowser } from './demo-browser.mjs'
import { excludedIn } from './parent-facing.mjs'

const deviceId = randomUUID()
const thingId = randomUUID()
const token = randomBytes(32).toString('base64url')
const password = 'Fictitious-parent-password-123'

await withDemoBrowser(async ({ apiOrigin, backend, origin, runCli, evaluate, wait, waitText, go, onPage, fill, click }) => {
  const parentFacing = async (page) => {
    const shown = await evaluate(`(() => {
      const attributes = ['aria-label', 'title', 'alt', 'placeholder']
      const labelled = [...document.querySelectorAll(attributes.map((name) => '[' + name + ']').join(','))]
        .flatMap((node) => attributes.map((name) => node.getAttribute(name)).filter(Boolean))
      return [document.title, document.body.innerText, ...labelled].join('\\n')
    })()`)
    assert.deepEqual(excludedIn(shown), [], `${page} shows only parent-facing details`)
    for (const id of [deviceId, thingId]) assert.equal(shown.includes(id), false, `${page} hides the device identifiers`)
    assert.equal(/\bsafe\b/i.test(shown), false, `${page} never describes the child as safe`)
  }
  const register = async (email) => {
    const response = await fetch(`${origin}/auth/register`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
    })
    assert.equal(response.status, 201)
  }
  const signIn = async (email) => {
    await go('/login')
    await onPage('/login')
    await fill('email', email)
    await fill('password', password)
    await click('Sign in')
    await onPage('/dashboard')
  }

  const emailA = `parent-a-${randomUUID()}@example.test`
  const emailB = `parent-b-${randomUUID()}@example.test`
  const emailNew = `parent-new-${randomUUID()}@example.test`
  await register(emailA)
  await register(emailB)
  runCli('seed-demo-children', emailA, emailB)

  await go('/login')
  await onPage('/login')
  await parentFacing('Sign-in')
  await go('/register')
  await onPage('/register')
  await parentFacing('Registration')
  await fill('email', emailNew)
  await fill('password', password)
  await fill('confirmPassword', password)
  await click('Create account')
  await waitText('Account created')
  await parentFacing('Registration result')
  console.log('PASS account pages: sign-in, registration, and its result show only parent-facing details.')

  await signIn(emailNew)
  await wait('Boolean(document.querySelector("main h2"))', 'empty overview')
  await parentFacing('Empty overview')
  await click('Sign out')
  await onPage('/login')

  await signIn(emailA)
  const profilePath = await evaluate(`(async () => {
    while (!document.querySelector('a[href^="/dashboard/children/"]')) await new Promise((done) => setTimeout(done, 50))
    return document.querySelector('a[href^="/dashboard/children/"]').pathname
  })()`)
  const childId = decodeURIComponent(profilePath.split('/').at(-1))
  const childPath = `/children/${encodeURIComponent(childId)}`
  const writeFromPage = (method, path, body) => evaluate(`fetch(${JSON.stringify(path)}, {
    method: ${JSON.stringify(method)}, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${JSON.stringify(body)}),
  }).then(response => response.status)`)
  assert.equal(await writeFromPage('PATCH', childPath, { displayName: 'Minh Anh' }), 200)
  assert.equal(await writeFromPage('PUT', `${childPath}/geofence`, { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }), 200)
  await go('/dashboard')
  await waitText('Minh Anh')
  await parentFacing('Overview')
  console.log('PASS overview: the empty and populated overviews show only parent-facing details.')

  await click('Open profile')
  await onPage(profilePath)
  await wait('Boolean(document.querySelector("input[name=pairingCode]") && document.querySelector("select[name=geofenceShape]"))', 'unpaired profile')
  await parentFacing('Unpaired profile')
  await click('Pair device')
  await wait('Boolean(document.querySelector("input[name=pairingCode][aria-invalid=true]"))', 'pairing code error')
  await parentFacing('Pairing code error')

  await fill('pairingCode', runCli('issue-pairing-code', childId, deviceId, thingId))
  await evaluate('document.querySelector("input[name=confirmPairing]").click()')
  await click('Pair device')
  await wait('Boolean(document.querySelector("[aria-label=\\"Pairing details\\"]"))', 'pairing card')
  assert.match(await evaluate('document.querySelector("[aria-label=\\"Pairing details\\"]").innerText'), /\bPaired\b[\s\S]*Paired at/,
    'The pairing card confirms that a device is paired and when')

  const fixture = JSON.parse(await readFile(join(backend, 'test/fixtures/arduino-gps-webhook.json'), 'utf8'))
  const updatedAt = new Date(Date.now() - 20).toISOString()
  const payload = { ...fixture, event_id: randomUUID(), device_id: deviceId, thing_id: thingId,
    values: fixture.values.map((item) => item.name === 'Gps' ? { ...item, value: { lat: 10.8, lon: 106.7 }, updated_at: updatedAt } : item) }
  const response = await fetch(`${apiOrigin}/webhooks/arduino/gps/${token}`, {
    method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' },
  })
  assert.equal(response.status, 204)
  await waitText('10.8, 106.7')
  await click('Turn monitoring on')
  await wait('Boolean(document.querySelector("[aria-label=\\"Out-of-area alert\\"]"))', 'out-of-area banner')
  await parentFacing('Paired profile')
  console.log('PASS child profile: unpaired, paired, monitored, and outside states show only parent-facing details, and the pairing card confirms pairing.')

  await go('/no-such-page')
  await wait('Boolean(document.querySelector("main h1"))', 'not-found page')
  await parentFacing('Not-found page')
  console.log('PASS not found: the not-found page shows only parent-facing details.')
}, { CLMS_ARDUINO_WEBHOOK_TOKEN: token, CLMS_ARDUINO_WEBHOOK_DEVICE_ID: deviceId })
