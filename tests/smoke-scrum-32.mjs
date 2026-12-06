import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
import { cardGap, withDemoBrowser } from './demo-browser.mjs'
import { excludedIn } from './parent-facing.mjs'

const stages = ['turn-on', 'sign-in', 'recovery', 'turn-off']
const through = process.argv[2] ?? stages.at(-1)
assert(stages.includes(through))
const reached = (stage) => stages.indexOf(through) >= stages.indexOf(stage)
const password = 'Fictitious-parent-password-123'
const wrongCodeText = "That code didn't work. Try again or start over."

const base32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const keyBytes = (text) => {
  const bits = [...text].map((character) => base32.indexOf(character).toString(2).padStart(5, '0')).join('')
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)))
}
const codeAt = (key, step) => {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const mac = createHmac('sha1', key).update(counter).digest()
  const value = mac.readUInt32BE(mac[mac.length - 1] & 0x0f) & 0x7fffffff
  return String(value % 1_000_000).padStart(6, '0')
}
const currentStep = () => Math.floor(Date.now() / 30_000)

await withDemoBrowser(async ({ click, evaluate, fill, go, onPage, origin, send, wait, waitText }) => {
  const email = `parent-a-${randomUUID()}@example.test`
  let key
  let lastStep = 0
  const freshCode = async () => {
    const step = Math.max(lastStep + 1, currentStep())
    while (step > currentStep() + 1) await new Promise((done) => setTimeout(done, 500))
    lastStep = step
    return codeAt(key, step)
  }
  const wrongCode = () => codeAt(key, currentStep() + 20)
  const parentFacing = async (page) => {
    const shown = await evaluate(`(() => {
      const attributes = ['aria-label', 'title', 'alt', 'placeholder']
      const labelled = [...document.querySelectorAll(attributes.map((name) => '[' + name + ']').join(','))]
        .flatMap((node) => attributes.map((name) => node.getAttribute(name)).filter(Boolean))
      return [document.title, document.body.innerText, ...labelled].join('\\n')
    })()`)
    assert.deepEqual(excludedIn(shown), [], `${page} shows only parent-facing details`)
  }
  const enterPassword = async () => {
    await go('/login')
    await onPage('/login')
    await fill('email', email)
    await fill('password', password)
    await click('Sign in')
  }
  const signOut = async () => {
    await click('Sign out')
    await onPage('/login')
  }
  const openSecurity = async () => {
    await click('Security')
    await onPage('/account/security')
    await waitText('Two-step verification')
  }

  const registered = await fetch(`${origin}/auth/register`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  })
  assert.equal(registered.status, 201)
  await enterPassword()
  await onPage('/dashboard')
  await waitText('Browser notifications')
  assert.ok(await evaluate(cardGap('No child profiles')) >= 12, 'the overview separates the empty state from the notifications card')
  await openSecurity()
  assert.equal(await evaluate('document.title'), 'Security | CLMS')
  await waitText('Two-step verification is off.')

  await click('Turn on')
  await wait(`!!document.querySelector('code[aria-label="Setup key"]')`, 'setup key')
  key = keyBytes(await evaluate(`document.querySelector('code[aria-label="Setup key"]').textContent.replace(/\\s/g, '')`))
  assert.equal(key.length, 20)
  assert.equal(await evaluate(`(() => {
    const qr = document.querySelector('svg[role="img"]')
    return !!qr && qr.getAttribute('aria-label').includes('setup key') && qr.querySelectorAll('path').length === 1
  })()`), true, 'the QR code is drawn in the page with a text alternative')
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
  assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true, 'setup fits 390 px')
  await send('Emulation.clearDeviceMetricsOverride')
  await parentFacing('Two-step setup')

  await fill('code', wrongCode())
  await click('Confirm')
  await waitText("That code didn't work. Check the time on your phone and try again.")
  await fill('code', await freshCode())
  await click('Confirm')
  await waitText('Save your recovery codes')
  const recoveryCodes = await evaluate(`[...document.querySelectorAll('ol[aria-label="Recovery codes"] li')].map((node) => node.textContent)`)
  assert.equal(recoveryCodes.length, 10)
  assert.equal(new Set(recoveryCodes).size, 10)
  await parentFacing('Recovery codes')
  await click('Done')
  await waitText('Two-step verification is on.')
  await waitText('Recovery codes left: 10')
  assert.equal(await evaluate(`document.body.innerText.includes(${JSON.stringify(recoveryCodes[0])})`), false)
  console.log('PASS turn-on: the Security page shows a QR code and setup key, refuses a wrong code, and shows ten recovery codes once.')
  if (!reached('sign-in')) return

  await signOut()
  await enterPassword()
  await waitText('Enter the 6-digit code from your authenticator app.')
  assert.equal(await evaluate('location.pathname'), '/login')
  await parentFacing('Code step')
  await fill('code', wrongCode())
  await click('Verify')
  await waitText(wrongCodeText)
  await click('Back')
  await wait(`!!document.querySelector('input[name=password]')`, 'password step')
  await enterPassword()
  await waitText('Enter the 6-digit code from your authenticator app.')
  await fill('code', await freshCode())
  await click('Verify')
  await onPage('/dashboard')
  console.log('PASS sign-in: the password is followed by a code step, a wrong code is explained, and a current code opens the overview.')
  if (!reached('recovery')) return

  await signOut()
  await enterPassword()
  await waitText('Enter the 6-digit code from your authenticator app.')
  await click('Use a recovery code')
  await fill('recoveryCode', recoveryCodes[0])
  await click('Verify')
  await onPage('/dashboard')
  await openSecurity()
  await waitText('Recovery codes left: 9')
  await signOut()
  await enterPassword()
  await waitText('Enter the 6-digit code from your authenticator app.')
  await click('Use a recovery code')
  await fill('recoveryCode', recoveryCodes[0])
  await click('Verify')
  await waitText(wrongCodeText)
  await click('Back')
  await enterPassword()
  await waitText('Enter the 6-digit code from your authenticator app.')
  await fill('code', await freshCode())
  await click('Verify')
  await onPage('/dashboard')
  console.log('PASS recovery: a recovery code signs in once and the Security page counts the codes left.')
  if (!reached('turn-off')) return

  await openSecurity()
  await fill('password', 'A-wrong-fictitious-password')
  await fill('code', await freshCode())
  await click('Turn off')
  await waitText('Check your password and code, then try again.')
  await fill('password', password)
  assert.equal(await evaluate(`document.querySelector('input[name=password]').type`), 'password')
  await evaluate(`[...document.querySelectorAll('label')].find((node) => node.textContent.trim() === 'Show password').click()`)
  assert.equal(await evaluate(`document.querySelector('input[name=password]').type`), 'text', 'Show password reveals the turn-off password')
  await fill('code', await freshCode())
  await click('Turn off')
  await waitText('Two-step verification is off.')
  await signOut()
  await enterPassword()
  await onPage('/dashboard')
  console.log('PASS turn-off: the password and a current code turn two-step verification off, and the next sign-in needs only the password.')
})
