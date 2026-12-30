'use strict'
const assert = require('node:assert/strict')
const { test, before, after } = require('node:test')
const { readFile } = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const playwright = require('playwright')
const { AxeBuilder } = require('@axe-core/playwright')
const { scenarios, replay } = require('../web/engine.js')

const engine = process.env.QUEUE_BROWSER || process.env.BROWSER || 'chromium'
const url = pathToFileURL(path.resolve(__dirname, '../index.html')).href
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' })
const click = (page, name) => button(page, name).click()
const status = page => page.getByRole('status').innerText()
const slider = page => page.getByRole('slider', { name: 'Event position' })
const scenario = page => page.getByRole('combobox', { name: 'Scenario' })
let browser
before(async () => {
  browser = await playwright[engine].launch(engine === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH || undefined } : {})
})
after(async () => { await browser?.close() })

async function open(t, { width = 1300, hash = '', clock = false, motion = false } = {}) {
  const context = await browser.newContext({
    offline: true,
    hasTouch: width < 700,
    isMobile: width < 700 && engine !== 'firefox',
    viewport: { width, height: 880 },
    reducedMotion: motion ? 'no-preference' : 'reduce'
  })
  const page = await context.newPage()
  const errors = []
  page.setDefaultTimeout(6500)
  page.on('pageerror', e => errors.push(e.message))
  page.on('requestfailed', r => errors.push(r.url()))
  page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()) })
  t.after(async () => { await context.close(); assert.deepEqual(errors, []) })
  if (clock) {
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
    await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'))
  }
  await page.goto(url + hash)
  await page.getByRole('heading', { name: 'Try to break it.' }).waitFor()
  return page
}

async function scan(page) {
  const { violations } = await new AxeBuilder({ page }).options({ preload: false }).analyze()
  assert.deepEqual(violations.map(v => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]), [])
}

async function assertFrame(page, index, native) {
  const actual = await page.evaluate(() => {
    const text = id => document.getElementById(id).textContent
    return {
      index: Number(document.getElementById('position').value),
      tick: Number(text('tick')),
      workers: [text('state1'), text('state2')],
      next: text('queueLabel').split(' →')[0],
      counts: Array.from(document.querySelectorAll('#score b'), node => Number(node.textContent)),
      checks: text('check-total'),
      trace: document.getElementById('evidence').className
    }
  })
  assert.deepEqual(actual, {
    index, tick: native.tick,
    workers: native.online.map((online, i) => !online ? 'Offline' : native.jobs.some(j => j.worker === i + 1) ? 'Leased' : 'Idle'),
    next: native.ready.length ? 'Next #' + native.ready[0] : 'Queue empty',
    counts: ['ready', 'leased', 'done', 'dead'].map(phase => native.jobs.filter(j => j.phase === phase).length),
    checks: '5/5 passed', trace: 'matched'
  })
}

test('offline control room, evidence boundaries and keyboard access', async t => {
  const page = await open(t)
  assert.equal(await slider(page).inputValue(), '2')
  assert.equal(await page.locator('#running').textContent(), 'Paused')
  assert.equal(await button(page, 'Worker 1').getAttribute('aria-pressed'), 'true')
  assert.equal(await page.getByRole('link', { name: 'GitHub' }).getAttribute('href'), 'https://github.com/MacHatter1/rattle-queue')
  assert.match(await status(page), /Kill worker 1/)
  await scan(page)
  await button(page, 'How it works').press('Enter')
  assert.match(await page.getByRole('dialog').innerText(), /receipt for one attempt/)
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'help')
  await click(page, 'Native trace matched')
  assert.match(await page.getByRole('dialog').innerText(), /3 snapshots through event 2/)
  assert.match(await page.getByRole('dialog').innerText(), /does not run the Rattle verifier/)
  await click(page, 'Close dialog')
  await page.getByText('Exclusive leases', { exact: false }).first().click()
  assert.match(await page.locator('#check-leases').innerText(), /No worker owns two jobs/)
})

test('every displayed preset frame agrees with its recorded native snapshot', async t => {
  const page = await open(t)
  const native = await page.evaluate(() => globalThis.QUEUE_TRACES)
  for (const [name, script] of Object.entries(scenarios)) {
    assert.deepEqual(replay(script), native[name], name)
    await scenario(page).selectOption(name)
    await slider(page).press('Home')
    for (const [i, row] of native[name].entries()) {
      if (i) await click(page, 'Step')
      await assertFrame(page, i, row)
      if (!row.accepted) assert.match(await status(page), /blocked|no lease/i)
    }
    assert.ok(await button(page, 'Step').isDisabled())
    assert.ok(await button(page, 'Replay').isEnabled())
  }
})

test('play, pause, reset, timeline and stale receipt during a new lease', async t => {
  const page = await open(t, { clock: true })
  await click(page, 'Play')
  await page.clock.runFor(1800)
  await click(page, 'Pause')
  assert.equal(await slider(page).inputValue(), '4')
  await page.clock.runFor(18000)
  assert.equal(await slider(page).inputValue(), '4')
  await click(page, 'Play')
  await page.clock.runFor(18000)
  assert.equal(await slider(page).inputValue(), '10')
  await click(page, 'Previous event')
  assert.match(await status(page), /Stale ACK blocked for #101.*worker 2 on attempt 2/is)
  await click(page, '#101')
  assert.match(await page.locator('#job-detail').innerText(), /Worker 2 · Expires at tick 6 · 2 of 3/)
  assert.doesNotMatch(await page.locator('#log').innerText(), /claimed #102/)
  await click(page, /Worker 1 stopped/)
  assert.equal(await slider(page).inputValue(), '3')
  await click(page, 'Reset')
  assert.equal(await slider(page).inputValue(), '2')
  assert.equal(await button(page, 'All jobs').getAttribute('aria-pressed'), 'true')
})

test('selecting a worker preserves the chosen receipt until the next replay event', async t => {
  const page = await open(t, { hash: '#crash/9' })
  const job = page.getByLabel('Replay job')
  await job.selectOption('102')
  await click(page, 'Worker 2')
  assert.equal(await job.inputValue(), '102')
  await click(page, 'Replay stale ACK')
  assert.match(await status(page), /Duplicate ACK blocked for #102/)
  await click(page, 'Previous event')
  assert.equal(await job.inputValue(), '101')
  await click(page, 'Step')
  assert.equal(await job.inputValue(), '102')
})

test('manual failure, recovery, duplicate completion, rewind and shared replay', async t => {
  const page = await open(t, { motion: true })
  await click(page, 'Claim next')
  assert.match(await status(page), /already owns #101/)
  await click(page, 'Previous event')
  await click(page, 'Kill worker')
  await click(page, 'Complete')
  assert.match(await status(page), /offline/)
  await click(page, 'Restore worker')
  await click(page, 'Complete')
  await click(page, 'Replay stale ACK')
  assert.match(await status(page), /Duplicate ACK blocked for #101/)
  await click(page, 'Free play · No native comparison')
  assert.match(await page.getByRole('dialog').innerText(), /beyond the recorded examples/)
  await click(page, 'Close dialog')
  await click(page, 'Share replay')
  const hash = '#custom/C1-C2-K1-A1-R1-A1-S101/7'
  assert.equal(await page.getByLabel('Replay link').inputValue(), 'https://machatter1.github.io/rattle-queue/' + hash)
  assert.equal(await page.locator('dialog pre').textContent(), 'bazel-bin/simulator/diamondback --trace C1 C2 K1 A1 R1 A1 S101')
  const download = page.waitForEvent('download')
  await click(page, 'Download JSON')
  const records = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  assert.deepEqual(records, replay(['C1', 'C2', 'K1', 'A1', 'R1', 'A1', 'S101']))
  await page.keyboard.press('Escape')
  await page.goto(url + hash)
  await page.reload()
  assert.match(await status(page), /Duplicate ACK blocked/)
  await slider(page).press('ArrowLeft')
  await click(page, 'Claim next')
  assert.match(await status(page), /claimed #103/)
  await click(page, 'Fail job')
  assert.match(await status(page), /failed #103/)
  await page.getByLabel('Replay job').selectOption('103')
  await click(page, 'Replay stale ACK')
  assert.match(await status(page), /Stale ACK blocked for #103/)
  await scan(page)
})

test('same-tab replay navigation dismisses stale exports and trace details', async t => {
  const page = await open(t, { hash: '#retry/9' })
  await click(page, 'Share replay')
  assert.match(await page.getByLabel('Replay link').inputValue(), /#retry\/9$/)
  await page.goto(url + '#clean/6')
  await page.getByText('Event 6 / 6').waitFor()
  assert.ok(await page.locator('dialog').isHidden())
  await click(page, 'Share replay')
  assert.match(await page.getByLabel('Replay link').inputValue(), /#clean\/6$/)
  assert.equal(await page.locator('dialog pre').textContent(),
    'bazel-bin/simulator/diamondback --trace ' + scenarios.clean.join(' '))
  const download = page.waitForEvent('download')
  await click(page, 'Download JSON')
  const file = await download
  assert.equal(file.suggestedFilename(), 'diamondback-clean-6.json')
  assert.deepEqual(JSON.parse(await readFile(await file.path(), 'utf8')), replay(scenarios.clean))
  await click(page, 'Close dialog')
  await click(page, 'Native trace matched')
  await page.goto(url + '#custom/T/0')
  await page.getByText('Event 0 / 1').waitFor()
  assert.ok(await page.locator('dialog').isHidden())
  await click(page, 'Share replay')
  assert.match(await page.getByLabel('Replay link').inputValue(), /#custom\/T\/0$/)
  assert.equal(await page.locator('dialog pre').count(), 0)
})

test('expiry, failed attempts and retained dead-letter jobs', async t => {
  const page = await open(t)
  await click(page, 'Kill worker')
  await click(page, 'Expire lease')
  assert.match(await status(page), /#101 and #102 returned to the back/)
  assert.match(await page.locator('#queueLabel').textContent(), /#103/)
  await click(page, 'Expire lease')
  assert.match(await status(page), /No lease to expire/)
  await click(page, '+1 tick')
  assert.match(await status(page), /tick 4/)
  await scenario(page).selectOption('retry')
  await slider(page).press('End')
  await click(page, '#101')
  assert.match(await page.locator('#job-detail').innerText(), /Dead letter · 3 of 3/)
  await click(page, 'Claim next')
  assert.match(await status(page), /No job ready/)
  assert.equal(await page.locator('#deadCount').textContent(), '1')

  await page.goto(url + '#retry/9')
  await page.getByText('Event 9 / 11').waitFor()
  await click(page, 'Worker 2')
  await click(page, 'Kill worker')
  assert.match(await status(page), /final attempt to dead letter/)
  await click(page, 'Expire lease')
  assert.match(await status(page), /#101 moved to dead letter after three attempts/)
  await click(page, 'Replay stale ACK')
  assert.match(await status(page), /dead letter cannot be completed/)
})

test('a changed trace stops playback visibly and a missing recording cannot match', async t => {
  const page = await open(t, { clock: true })
  await page.evaluate(() => { globalThis.QUEUE_TRACES.crash[3].tick = 84 })
  await click(page, 'Play')
  await page.clock.runFor(12000)
  assert.equal(await slider(page).inputValue(), '3')
  assert.match(await status(page), /Native trace mismatch.*Event 3/s)
  await click(page, '+1 tick')
  assert.equal(await slider(page).inputValue(), '4')
  assert.match(await status(page), /Native trace mismatch.*Event 3/s)
  await click(page, 'Native trace mismatch · Trace details')
  assert.match(await page.getByRole('dialog').innerText(), /"tick":84/)
  await click(page, 'Close dialog')
  await page.evaluate(() => { delete globalThis.QUEUE_TRACES })
  await click(page, 'Reset')
  await click(page, 'Native trace unavailable')
  assert.match(await page.getByRole('dialog').innerText(), /Only the browser checks are available/)
})

test('malformed replay links fall back safely and the replay length is bounded', async t => {
  const page = await open(t, { hash: '#custom/C1-UNKNOWN/1' })
  assert.equal(await scenario(page).inputValue(), 'crash')
  assert.equal(await slider(page).inputValue(), '2')
  const list = Array(100).fill('T').join('-')
  await page.goto(url + '#custom/' + list + '/100')
  await page.getByText('Event 100 / 100').waitFor()
  await click(page, '+1 tick')
  assert.match(await status(page), /Replay full/)
  assert.equal(await page.locator('#tick').textContent(), '100')
  await click(page, 'Previous event')
  await click(page, 'Claim next')
  assert.match(await status(page), /Worker 1 claimed #101/)
})

test('touch controls, compact sorter, accessible modal and responsive resizing', async t => {
  const page = await open(t, { width: 320 })
  await button(page, 'Select worker 2 on the floor').tap()
  assert.equal(await button(page, 'Worker 2').getAttribute('aria-pressed'), 'true')
  await button(page, 'Kill worker').tap()
  assert.match(await status(page), /Worker 2 stopped/)
  await scan(page)
  await button(page, 'Share replay').tap()
  await scan(page)
  await button(page, 'Close dialog').tap()
  for (const width of [320, 390, 560, 561, 690, 691, 768, 935, 936, 1024, 1350]) {
    await page.setViewportSize({ width, height: 850 })
    const viewBox = width <= 560 ? '0 0 560 348' : '0 0 880 354'
    await page.locator('#sorter[viewBox="' + viewBox + '"]').waitFor()
    assert.equal(await page.locator('#state2').textContent(), 'Offline')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'overflow at width ' + width)
  }
})

test('the AI example links from the queue and compares both return times', async t => {
  const page = await open(t, { width: 320 })
  await page.getByRole('link', { name: /Two AI agents/ }).click()
  await page.locator('#steps button').nth(6).click()
  assert.equal(await page.innerText('#A small'), 'Rejected')
  assert.match(await page.innerText('#owner'), /Owner · B/)
  await scan(page)
  await page.click('#next')
  assert.equal(await page.innerText('#B small'), 'Accepted')
  await scan(page)
  await page.click('#early')
  await page.click('#next')
  assert.equal(await page.innerText('#A small'), 'Accepted')
  await page.click('#next')
  assert.equal(await page.innerText('#B small'), 'No job')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.setViewportSize({ width: 1300, height: 880 })
  await page.click('#reset')
  await scan(page)
})
