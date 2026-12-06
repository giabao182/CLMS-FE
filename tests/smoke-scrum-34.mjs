import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { withDemoBrowser } from './demo-browser.mjs'
import { excludedIn } from './parent-facing.mjs'

const firstPhone = { deviceId: randomUUID(), thingId: randomUUID() }
const secondPhone = { deviceId: randomUUID(), thingId: randomUUID() }
const token = randomBytes(32).toString('base64url')
const password = 'Fictitious-parent-password-123'
const center = { lat: 10.77, lon: 106.66 }

await withDemoBrowser(async ({ apiOrigin, backend, origin, runCli, evaluate, wait, hasText, waitText, go, onPage, fill, click }) => {
  const fixture = JSON.parse(await readFile(join(backend, 'test/fixtures/arduino-gps-webhook.json'), 'utf8'))
  const report = async (phone, point) => {
    const payload = { ...fixture, event_id: randomUUID(), device_id: phone.deviceId, thing_id: phone.thingId,
      values: fixture.values.map((item) => item.name === 'Gps'
        ? { ...item, value: point, updated_at: new Date(Date.now() - 20).toISOString() } : item) }
    const response = await fetch(`${apiOrigin}/webhooks/arduino/gps/${token}`, {
      method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' },
    })
    return response.status
  }
  const parentFacing = async (page) => {
    const shown = await evaluate(`(() => {
      const attributes = ['aria-label', 'title', 'alt', 'placeholder']
      const labelled = [...document.querySelectorAll(attributes.map((name) => '[' + name + ']').join(','))]
        .flatMap((node) => attributes.map((name) => node.getAttribute(name)).filter(Boolean))
      return [document.title, document.body.innerText, ...labelled].join('\\n')
    })()`)
    assert.deepEqual(excludedIn(shown), [], `${page} shows only parent-facing details`)
    for (const phone of [firstPhone, secondPhone]) {
      for (const id of Object.values(phone)) assert.equal(shown.includes(id), false, `${page} hides the device identifiers`)
    }
  }
  const pairInPage = async (childId, phone) => {
    await fill('pairingCode', runCli('issue-pairing-code', childId, phone.deviceId, phone.thingId))
    await evaluate('document.querySelector("input[name=confirmPairing]").click()')
    await click('Pair device')
    await wait('Boolean(document.querySelector("[aria-label=\\"Pairing details\\"]"))', 'pairing card')
  }
  const hasAlert = 'Boolean(document.querySelector("[aria-label=\\"Out-of-area alert\\"]"))'

  const email = `parent-a-${randomUUID()}@example.test`
  const otherEmail = `parent-b-${randomUUID()}@example.test`
  for (const address of [email, otherEmail]) {
    const register = await fetch(`${origin}/auth/register`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: address, password }),
    })
    assert.equal(register.status, 201)
  }
  runCli('seed-demo-children', email, otherEmail)
  await go('/login')
  await onPage('/login')
  await fill('email', email)
  await fill('password', password)
  await click('Sign in')
  await onPage('/dashboard')
  const profilePath = await evaluate(`(async () => {
    while (!document.querySelector('a[href^="/dashboard/children/"]')) await new Promise((done) => setTimeout(done, 50))
    return document.querySelector('a[href^="/dashboard/children/"]').pathname
  })()`)
  const childId = decodeURIComponent(profilePath.split('/').at(-1))
  const pairingPath = `/children/${encodeURIComponent(childId)}/pairing`
  const writeFromPage = (method, path, body) => evaluate(`fetch(${JSON.stringify(path)}, {
    method: ${JSON.stringify(method)}, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${JSON.stringify(body)}),
  }).then(response => response.status)`)
  assert.equal(await writeFromPage('PATCH', `/children/${encodeURIComponent(childId)}`, { displayName: 'Minh Anh' }), 200)
  assert.equal(await writeFromPage('PUT', `/children/${encodeURIComponent(childId)}/geofence`, { type: 'CIRCLE', center, radiusMeters: 100 }), 200)

  await go(profilePath)
  await onPage(profilePath)
  await wait('Boolean(document.querySelector("input[name=pairingCode]"))', 'pairing form')
  await pairInPage(childId, firstPhone)

  await click('Unpair device')
  await wait('Boolean(document.querySelector("input[name=confirmUnpairing]"))', 'unpairing confirmation')
  await parentFacing('Unpairing confirmation')
  await click('Unpair')
  await wait('Boolean(document.querySelector("input[name=confirmUnpairing][aria-invalid=true]"))', 'unpairing confirmation error')
  assert.equal(await evaluate('Boolean(document.querySelector("[aria-label=\\"Pairing details\\"]"))'), true,
    'Unpairing without the confirmation keeps the device paired')
  await evaluate('document.querySelector("input[name=confirmUnpairing]").click()')
  assert.equal(await writeFromPage('DELETE', pairingPath, { deviceId: firstPhone.deviceId }), 204)
  const secondCode = runCli('issue-pairing-code', childId, secondPhone.deviceId, secondPhone.thingId)
  assert.equal(await writeFromPage('POST', pairingPath, { code: secondCode }), 201)
  await click('Unpair')
  await waitText('A different device is now paired. Check it before unpairing.')
  assert.equal(await evaluate('Boolean(document.querySelector("[aria-label=\\"Pairing details\\"]"))'), true,
    'A stale unpairing leaves the newly paired device in place')
  console.log('PASS confirmation: unpairing needs the tick, names no device identifier, and refuses a device the page has not shown.')

  assert.equal(await report(secondPhone, { lat: 10.8, lon: 106.7 }), 204)
  await waitText('10.8, 106.7')
  await click('Turn monitoring on')
  await wait(hasAlert, 'out-of-area alert')

  await click('Unpair device')
  await evaluate('document.querySelector("input[name=confirmUnpairing]").click()')
  const unpairedAt = Date.now()
  await click('Unpair')
  await wait(`${hasText('Device unpaired.')} && Boolean(document.querySelector("input[name=pairingCode]"))`, 'pairing form after unpairing')
  await wait(`!${hasAlert} && ${hasText("Pair a device to see your child's location.")} && !${hasText('10.8, 106.7')}`
    + ` && ${hasText('Unknown')} && ${hasText('Monitoring on')}`, 'reset map, status, and alert')
  assert(Date.now() - unpairedAt < 1500, 'The map, status, and alert reset without waiting for the next refresh')
  const rereadDelay = await evaluate(`(() => {
    const entries = performance.getEntriesByType('resource')
    const path = (entry) => new URL(entry.name).pathname
    const unpairing = entries.filter((entry) => path(entry).endsWith('/pairing')).at(-1)
    const reread = entries.find((entry) => path(entry).endsWith('/geofence') && entry.startTime >= unpairing.responseEnd)
    return reread ? reread.startTime - unpairing.responseEnd : null
  })()`)
  assert(rereadDelay !== null && rereadDelay < 500, 'The monitoring status is read again as soon as the device is unpaired')
  await parentFacing('Unpaired profile')
  assert.equal(await report(secondPhone, { lat: 10.8, lon: 106.7 }), 403, 'The unpaired device is rejected')
  console.log('PASS unpairing: the pairing form returns, the alert closes, the map is cleared, and monitoring stays on as Unknown.')

  await pairInPage(childId, firstPhone)
  await waitText('No location has been received.')
  assert.equal(await evaluate(hasText('10.8, 106.7')), false, 'The replacement device starts without the previous position')
  assert.equal(await report(firstPhone, { lat: 10.7701, lon: 106.6601 }), 204)
  await waitText('10.7701, 106.6601')
  await waitText('Inside allowed area')
  console.log('PASS replacement: only the newly paired device sets the location and monitoring result.')
}, { CLMS_ARDUINO_WEBHOOK_TOKEN: token, CLMS_ARDUINO_WEBHOOK_DEVICE_ID: `${firstPhone.deviceId},${secondPhone.deviceId}` })
