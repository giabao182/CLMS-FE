import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gpsMovePacer, withDemoBrowser } from './demo-browser.mjs'

const deviceId = randomUUID()
const thingId = randomUUID()
const token = randomBytes(32).toString('base64url')
const stages = ['stopped', 'stalled', 'outside', 'banner', 'steady']
const through = process.argv[2] ?? stages.at(-1)
assert(stages.includes(through))
const reached = (stage) => stages.indexOf(through) >= stages.indexOf(stage)

const freshnessMs = 5000
const toleranceMs = 250
const earliestMs = -500
const statusSelector = JSON.stringify('[aria-label="Monitoring status"]')
const bannerSelector = JSON.stringify('[aria-label="Out-of-area alert"]')
const inside = [10.77085, 106.66]
const outside = [10.77095, 106.66]
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

await withDemoBrowser(async ({ apiOrigin, backend, origin, runCli, evaluate, wait, waitText, go, onPage, fill, click }) => {
  const email = `parent-a-${randomUUID()}@example.test`
  const otherEmail = `parent-b-${randomUUID()}@example.test`
  const password = 'Fictitious-demo-password-123'
  for (const parent of [email, otherEmail]) {
    const registered = await fetch(`${origin}/auth/register`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: parent, password }),
    })
    assert.equal(registered.status, 201)
  }
  runCli('seed-demo-children', email, otherEmail)

  await go('/login')
  await onPage('/login')
  await fill('email', email)
  await fill('password', password)
  await click('Sign in')
  await onPage('/dashboard')
  await waitText('Demo Child A')
  const profilePath = await evaluate('document.querySelector(\'a[href^="/dashboard/children/"]\').pathname')
  const childId = decodeURIComponent(profilePath.split('/').at(-1))
  const childPath = `/children/${encodeURIComponent(childId)}`
  const writeFromPage = (method, path, body) => evaluate(`fetch(${JSON.stringify(path)}, {
    method: ${JSON.stringify(method)}, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${JSON.stringify(body)}),
  }).then(response => response.status)`)
  assert.equal(await writeFromPage('PUT', `${childPath}/geofence`, { type: 'CIRCLE', center: { lat: 10.77, lon: 106.66 }, radiusMeters: 100 }), 200)
  const code = runCli('issue-pairing-code', childId, deviceId, thingId)
  assert.equal(await writeFromPage('POST', `${childPath}/pairing`, { code }), 201)
  assert.equal(await writeFromPage('PUT', `${childPath}/geofence/monitoring`, { enabled: true }), 200)

  const fixture = JSON.parse(await readFile(join(backend, 'test/fixtures/arduino-gps-webhook.json'), 'utf8'))
  const paceGpsMove = gpsMovePacer()
  const reportGps = async ([lat, lon]) => {
    await paceGpsMove(lat, lon)
    await pause(20)
    const updatedAt = new Date(Date.now() - 20).toISOString()
    const payload = { ...fixture, event_id: randomUUID(), device_id: deviceId, thing_id: thingId,
      values: fixture.values.map((item) => item.name === 'Gps' ? { ...item, value: { lat, lon }, updated_at: updatedAt } : item) }
    const response = await fetch(`${apiOrigin}/webhooks/arduino/gps/${token}`, {
      method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' },
    })
    assert.equal(response.status, 204)
    return updatedAt
  }

  const instrument = () => evaluate(`(() => {
    const fetchFromBrowser = window.fetch
    const held = []
    window.network = { held: [], datesRemoved: 0, answeredAt: {} }
    window.fetch = async (path, options) => {
      const url = String(path)
      const method = options?.method ?? 'GET'
      if (method === 'GET' && window.network.held.some((part) => url.includes(part))) {
        return new Promise((_, reject) => {
          held.push(reject)
          options?.signal?.addEventListener('abort', () => reject(options.signal.reason), { once: true })
        })
      }
      const response = await fetchFromBrowser(path, options)
      const headers = new Headers(response.headers)
      if (headers.has('Date')) window.network.datesRemoved++
      headers.delete('Date')
      window.network.answeredAt[url] = Date.now()
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
    }
    window.releaseHeld = () => {
      window.network.held = []
      held.splice(0).forEach((reject) => reject(new TypeError('Held request released')))
    }
    window.marks = {}
    window.markWhen = (name, condition, details) => {
      const timer = setInterval(() => {
        if (window.marks[name] || !condition()) return
        window.marks[name] = { at: Date.now(), ...(details ? details() : {}) }
        clearInterval(timer)
      }, 5)
    }
  })()`)
  const statusText = `(document.querySelector(${statusSelector})?.innerText ?? '').trim().replace(/\\s+/g, ' ')`
  const headingText = `([...document.querySelectorAll('h3')].map((node) => node.innerText.trim())
    .find((text) => text === 'Current location' || text === 'Last known location') ?? '')`
  const waitStatus = (expected) => wait(`${statusText} === ${JSON.stringify(expected)}`, `monitoring status ${expected}`)
  const hold = (...parts) => evaluate(`window.network.held = ${JSON.stringify(parts)}`)
  const mark = (name, condition, details = 'undefined') => evaluate(`window.markWhen(${JSON.stringify(name)}, () => ${condition}, ${details})`)
  const readAfter = (part, updatedAt) => wait(`Object.entries(window.network.answeredAt)
    .some(([url, at]) => url.includes(${JSON.stringify(part)}) && at > ${Date.parse(updatedAt) + 100})`, `a read of ${part} after the last fix`)
  const waitMark = (name) => wait(`Boolean(window.marks[${JSON.stringify(name)}])`, `mark ${name}`)
  const readMark = (name) => evaluate(`window.marks[${JSON.stringify(name)}]`)
  const lateness = async (name, updatedAt) => (await readMark(name)).at - (Date.parse(updatedAt) + freshnessMs)
  const assertOnTime = (late, what) => {
    assert(late <= toleranceMs, `${what} ${late} ms after the five-second deadline exceeds ${toleranceMs} ms`)
    assert(late >= earliestMs, `${what} ${late} ms is too early to come from the deadline`)
  }
  const openProfile = async () => {
    await go(profilePath)
    await onPage(profilePath)
    await instrument()
    await waitText('Edit allowed area')
  }
  const results = []

  await openProfile()
  const insideAt = await reportGps(inside)
  await waitStatus('Monitoring on Inside allowed area')
  await wait(`${headingText} === 'Current location'`, 'current location')
  await hold(`${childPath}/location`, `${childPath}/geofence`, '/notifications/alerts')
  await mark('lastKnown', `${headingText} === 'Last known location'`)
  await mark('unknown', `${statusText} === 'Monitoring on Unknown'`)
  await waitMark('lastKnown')
  await waitMark('unknown')
  const locationLate = await lateness('lastKnown', insideAt)
  const insideLate = await lateness('unknown', insideAt)
  assertOnTime(locationLate, 'Last known location')
  assertOnTime(insideLate, 'Unknown after Inside allowed area')
  assert(await evaluate('window.network.datesRemoved') > 0, 'API responses carried a Date header that the page never saw')
  results.push(`refreshes stopped: Last known location ${locationLate} ms and Unknown ${insideLate} ms after the deadline`)
  console.log(`PASS stopped: with no Date header, Current location and Inside allowed area expired ${locationLate} ms and ${insideLate} ms after the fix turned five seconds old.`)
  if (!reached('stalled')) return

  await evaluate('window.releaseHeld()')
  await openProfile()
  const stalledAt = await reportGps(inside)
  await waitStatus('Monitoring on Inside allowed area')
  await wait(`${headingText} === 'Current location' && document.body.innerText.includes(${JSON.stringify(inside.join(', '))})`, 'current inside location')
  await hold(`${childPath}/geofence`)
  await mark('unknown', `${statusText} === 'Monitoring on Unknown'`,
    `() => ({ heading: ${headingText}, outsideShown: document.body.innerText.includes(${JSON.stringify(outside.join(', '))}) })`)
  let lastOutsideAt
  while (!(await readMark('unknown'))) {
    lastOutsideAt = await reportGps(outside)
    await pause(1000)
  }
  const stalled = await readMark('unknown')
  const stalledLate = stalled.at - (Date.parse(stalledAt) + freshnessMs)
  assertOnTime(stalledLate, 'Unknown during a stalled geofence read')
  assert.deepEqual({ heading: stalled.heading, outsideShown: stalled.outsideShown }, { heading: 'Current location', outsideShown: true },
    'The stalled INSIDE expired while a current position outside the area was on screen')
  results.push(`geofence read stalled: Unknown ${stalledLate} ms after the INSIDE fix deadline`)
  console.log(`PASS stalled: a stalled geofence read expired Inside allowed area ${stalledLate} ms after its fix's deadline while a current outside position stayed on screen.`)
  if (!reached('outside')) return

  await evaluate('window.releaseHeld()')
  await openProfile()
  const profileOutsideAt = await reportGps(outside)
  await waitStatus('Monitoring on Outside allowed area')
  await wait(`Boolean(document.querySelector(${bannerSelector})) && ${headingText} === 'Current location'`, 'profile out-of-area banner')
  await readAfter(`${childPath}/location`, profileOutsideAt)
  await readAfter(`${childPath}/geofence`, profileOutsideAt)
  await hold(`${childPath}/location`, `${childPath}/geofence`, '/notifications/alerts')
  await mark('unknown', `${statusText} === 'Monitoring on Unknown'`)
  await mark('noBanner', `!document.querySelector(${bannerSelector})`)
  await waitMark('unknown')
  await waitMark('noBanner')
  const outsideLate = await lateness('unknown', profileOutsideAt)
  const profileBannerLate = await lateness('noBanner', profileOutsideAt)
  assertOnTime(outsideLate, 'Unknown after Outside allowed area')
  assertOnTime(profileBannerLate, 'The profile banner')
  results.push(`profile OUTSIDE: Unknown ${outsideLate} ms and banner gone ${profileBannerLate} ms after the deadline`)
  console.log(`PASS outside: Outside allowed area and the profile banner expired ${outsideLate} ms and ${profileBannerLate} ms after the fix turned five seconds old.`)
  if (!reached('banner')) return

  await evaluate('window.releaseHeld()')
  await go('/dashboard')
  await onPage('/dashboard')
  await instrument()
  const outsideAt = await reportGps(outside)
  assert(Date.parse(outsideAt) > Date.parse(lastOutsideAt))
  assert(Date.parse(outsideAt) > Date.parse(profileOutsideAt))
  await wait(`Boolean(document.querySelector(${bannerSelector}))`, 'out-of-area banner')
  await readAfter('/notifications/alerts', outsideAt)
  await hold('/notifications/alerts')
  await mark('noBanner', `!document.querySelector(${bannerSelector})`)
  await waitMark('noBanner')
  const bannerLate = await lateness('noBanner', outsideAt)
  assertOnTime(bannerLate, 'The dashboard banner')
  results.push(`dashboard banner: gone ${bannerLate} ms after the deadline`)
  console.log(`PASS banner: the dashboard out-of-area banner disappeared ${bannerLate} ms after its fix turned five seconds old.`)
  if (!reached('steady')) return

  await evaluate('window.releaseHeld()')
  await openProfile()
  await reportGps(inside)
  await waitStatus('Monitoring on Inside allowed area')
  await evaluate(`(() => {
    window.gaps = []
    const timer = setInterval(() => {
      const status = ${statusText}
      const heading = ${headingText}
      if (status !== 'Monitoring on Inside allowed area' || heading !== 'Current location') window.gaps.push({ at: Date.now(), status, heading })
    }, 5)
    window.stopWatching = () => clearInterval(timer)
  })()`)
  for (let report = 0; report < 8; report++) {
    await pause(1000)
    await reportGps(inside)
  }
  await evaluate('window.stopWatching()')
  assert.deepEqual(await evaluate('window.gaps'), [], 'Reports every second keep Inside allowed area and Current location on screen without a gap')
  results.push('steady reports: no gap in 8 s')
  console.log('PASS steady: reports every second kept Inside allowed area and Current location on screen for eight seconds without a gap.')
  console.log(results.join('\n'))
}, { CLMS_ARDUINO_WEBHOOK_TOKEN: token, CLMS_ARDUINO_WEBHOOK_DEVICE_ID: deviceId })
