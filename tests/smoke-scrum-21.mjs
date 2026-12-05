import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { withDemoBrowser } from './demo-browser.mjs'
import { excludedIn } from './parent-facing.mjs'

const stages = ['add', 'isolation', 'layout']
const through = process.argv[2] ?? stages.at(-1)
assert(stages.includes(through))
const reached = (stage) => stages.indexOf(through) >= stages.indexOf(stage)
const password = 'Fictitious-parent-password-123'
const invalidName = 'Enter a display name with 1–100 characters.'

await withDemoBrowser(async ({ back, click, evaluate, fill, go, hasText, onPage, origin, send, wait, waitText }) => {
  const emailA = `parent-a-${randomUUID()}@example.test`
  const emailB = `parent-b-${randomUUID()}@example.test`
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
  const listedNames = () => evaluate(`[...document.querySelectorAll('section[aria-label="Your children"] h2')].map((node) => node.textContent)`)
  const storedChildren = () => evaluate(`fetch('/children', { cache: 'no-store' }).then((response) => response.json())`)
  const fieldError = `(() => {
    const input = document.querySelector('input[name=displayName]')
    const described = (input.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '')
    return input.getAttribute('aria-invalid') === 'true' && described.includes(${JSON.stringify(invalidName)})
  })()`
  const parentFacing = async (page) => {
    const shown = await evaluate(`(() => {
      const attributes = ['aria-label', 'title', 'alt', 'placeholder']
      const labelled = [...document.querySelectorAll(attributes.map((name) => '[' + name + ']').join(','))]
        .flatMap((node) => attributes.map((name) => node.getAttribute(name)).filter(Boolean))
      return [document.title, document.body.innerText, ...labelled].join('\\n')
    })()`)
    assert.deepEqual(excludedIn(shown), [], `${page} shows only parent-facing details`)
  }

  await register(emailA)
  await register(emailB)
  await signIn(emailA)
  await waitText('No child profiles')

  assert.equal(await evaluate(`(() => {
    const links = [...document.querySelectorAll('main a')].filter((node) => node.textContent.trim() === 'Add child')
    links.at(-1).click()
    return links.length
  })()`), 2, 'the header and the empty-state card both offer Add child')
  await onPage('/dashboard/add-child')
  assert.equal(await evaluate('document.title'), 'Add child | CLMS')
  await waitText("You can pair their device on the next page.")
  await click('Cancel')
  await onPage('/dashboard')
  await waitText('No child profiles')
  await click('Add child')
  await onPage('/dashboard/add-child')

  await click('Create profile')
  await wait(fieldError, 'blank name error on the field')
  await fill('displayName', 'x'.repeat(101))
  await click('Create profile')
  await wait(fieldError, 'long name error on the field')
  assert.deepEqual(await storedChildren(), [])

  await fill('displayName', '  Minh Anh  ')
  await evaluate(`(() => {
    const form = document.querySelector('input[name=displayName]').form
    form.requestSubmit()
    form.requestSubmit()
  })()`)
  await wait(`/^\\/dashboard\\/children\\/[^/]+$/.test(location.pathname) && document.querySelector('h1')?.textContent === 'Minh Anh'`, 'new child profile')
  const created = await storedChildren()
  assert.equal(created.length, 1, 'a double submit creates one profile')
  assert.equal(decodeURIComponent(await evaluate('location.pathname.split("/").at(-1)')), created[0].id)
  await waitText('No device paired.')
  await back()
  await onPage('/dashboard')
  assert.deepEqual(await listedNames(), ['Minh Anh'])

  await click('Add child')
  await onPage('/dashboard/add-child')
  await fill('displayName', 'An')
  await click('Create profile')
  await wait(`document.querySelector('h1')?.textContent === 'An'`, 'second child profile')
  await click('Back to overview')
  await onPage('/dashboard')
  await wait(`JSON.stringify([...document.querySelectorAll('section[aria-label="Your children"] h2')].map((node) => node.textContent)) === '["An","Minh Anh"]'`, 'children in name order')
  console.log('PASS add: Add child validates the name, lands on the new profile, and the dashboard lists both children in name order.')

  if (reached('isolation')) {
    const profilePath = `/dashboard/children/${encodeURIComponent(created[0].id)}`
    await click('Sign out')
    await onPage('/login')
    await signIn(emailB)
    await waitText('No child profiles')
    assert.equal(await evaluate(hasText('Minh Anh')), false)
    await go(profilePath)
    await onPage(profilePath)
    await waitText('This child profile is unavailable for your account.')
    assert.equal(await evaluate(hasText('Minh Anh')), false)
    assert.deepEqual(await storedChildren(), [])
    console.log('PASS isolation: another parent neither lists nor opens the created profile.')
  }

  if (reached('layout')) {
    for (const width of [390, 1280]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false })
      await go('/dashboard/add-child')
      await onPage('/dashboard/add-child')
      await waitText('Display name')
      assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true, `Add child fits ${width} px`)
      await evaluate(`[...document.querySelectorAll('main a')].find((node) => node.textContent.trim() === 'Back to overview').focus()`)
      for (const name of ['displayName', 'Create profile', 'Cancel']) {
        for (const type of ['keyDown', 'keyUp']) {
          await send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
        }
        assert.equal(await evaluate(`(() => {
          const node = document.activeElement
          const style = getComputedStyle(node)
          return (node.name === ${JSON.stringify(name)} || node.textContent.trim() === ${JSON.stringify(name)})
            && node.matches(':focus-visible') && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2
        })()`), true, `${name} shows a visible focus at ${width} px`)
      }
      await parentFacing(`Add child at ${width} px`)
    }
    await send('Emulation.clearDeviceMetricsOverride')
    console.log('PASS layout: the Add child page fits 390 and 1280 px, shows focus, and stays parent-facing.')
  }
})
