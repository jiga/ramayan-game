// Open each credit entry through its real menu. Keep the title, checkpoint and active controller intact.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const root = process.env.BASE || pathToFileURL('dist/index.html').href
const folder = process.env.SAVE || 'output/sixty/credits/test'
mkdirSync(folder, { recursive: true })
const offline = root.startsWith('file:')
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio', '--disk-cache-size=1572864'],
})
const errors = []
try {
  const ctx = await browser.newContext({
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    offline,
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(60000)
  await p.routeWebSocket(/.*/, () => {})
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 220)))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 280))
  })
  const sent = []
  p.on('request', (r) => {
    if (/^https:\/\/(srivec|nijidiary)\.com/.test(r.url())) sent.push(r.url())
  })
  await p.addInitScript(() => {
    window.pad = {
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] })
  })
  const read = () => p.evaluate(() => JSON.parse(render_game_to_text()))
  const tick = (ms) => p.evaluate((ms) => advanceTime(ms), ms)
  const wait = (mode) =>
    p.waitForFunction((mode) => window.render_game_to_text && JSON.parse(render_game_to_text()).mode === mode, mode)
  const trigger = p.locator('[data-credits]:visible')
  const badge = p.getByRole('button', { name: /Recommended for ages 13\+/ })
  const dialog = p.locator('#credits')
  const advisory = dialog.locator('#credit-advisory')
  const exit = dialog.locator('.credit-top button[aria-label="Back"]')
  const settle = () => p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  const snap = async (label) => {
    await settle()
    await p.screenshot({ path: folder + '/' + label + '.jpg', type: 'jpeg', quality: 92, scale: 'css' })
  }
  const storage = () => p.evaluate(() => JSON.stringify({ ...localStorage }))
  async function review(label, more = false) {
    const before = label === 'characters' ? null : await read()
    const url = p.url(),
      save = await storage()
    assert.equal(await trigger.count(), 1, label)
    assert.equal(await badge.count(), label === 'title' ? 1 : 0, label)
    if (label === 'title') {
      await trigger.focus()
      await p.keyboard.press('Enter')
    } else await trigger.tap()
    await dialog.waitFor({ state: 'visible' })
    assert.equal(await dialog.evaluate((el) => el.matches(':modal')), true)
    assert.equal(await advisory.innerText(), 'Recommended for ages 13+')
    assert.doesNotMatch(await dialog.innerText(), /violence|frightening|abduction|death/i)
    assert.equal(await dialog.locator('dd').first().textContent(), 'j2p2')
    assert.deepEqual(await dialog.locator('.credit-studio a').evaluateAll((a) => a.map((el) => el.href)), [
      'https://srivec.com/',
      'https://nijidiary.com/',
    ])
    assert(
      await dialog
        .locator('a')
        .evaluateAll((items) =>
          items.every(
            (a) => a.target === '_blank' && a.relList.contains('noopener') && a.relList.contains('noreferrer'),
          ),
        ),
    )
    await dialog.evaluate((el) => Promise.all(Array.from(el.querySelectorAll('img'), (i) => i.decode())))
    assert(
      await dialog.evaluate(
        (el) =>
          el.querySelectorAll('img').length === 3 &&
          Array.from(el.querySelectorAll('img')).every((i) => i.naturalWidth > 0),
      ),
    )
    await p.keyboard.press('ArrowDown')
    await p.keyboard.press('p')
    await p.keyboard.press('m')
    await p.keyboard.press('m')
    if (before) {
      await tick(1710)
      assert.deepEqual(await read(), before, label + ' moved behind Credits')
    }
    if (more) {
      await snap(label)
      await p.tap('#credit-more')
      await p.waitForSelector('#credit-sources:visible')
      await p.waitForFunction(() => document.activeElement === document.querySelector('#credit-sources h2'))
      await snap(label + '-sources')
      const lists = dialog.locator('details')
      await lists.first().locator('summary').tap()
      assert.equal(await lists.first().locator('a').count(), 32)
      await lists.last().locator('summary').tap()
      const notices = await lists.last().locator('pre').innerText()
      for (const name of ['three.js authors', 'Kapoulkine', 'Cinzel', 'Noto', 'Lato'])
        assert(notices.includes(name), name)
      await p.keyboard.press('Escape')
      await p.waitForSelector('#credit-cover:visible')
      assert(await p.evaluate(() => document.activeElement.id === 'credit-more'))
    }
    if (label === 'rpg-pause')
      await p.evaluate(() => {
        window.pad.index = 1
        window.pad.buttons[9].pressed = true
      })
    if (label === 'title') await p.keyboard.press('Escape')
    else await exit.tap()
    await dialog.waitFor({ state: 'hidden' })
    await settle()
    assert(await trigger.evaluate((el) => el === document.activeElement), label + ' lost focus')
    assert.equal(p.url(), url)
    if (before) assert.deepEqual(await read(), before, label + ' changed the game state')
    assert.equal(await storage(), save)
    assert.deepEqual(errors, [])
    console.log('PASS', label)
  }
  await p.goto(root + '?test#title')
  await wait('title')
  assert.equal(await p.locator('#realm nav .choice:last-child').innerText(), 'Credits')
  assert.equal(await p.locator('#tools [data-credits]').count(), 0)
  await tick(1100)
  if (!offline)
    assert.equal(
      await p.evaluate(
        () => performance.getEntriesByType('resource').filter((r) => /\/(niji|srivec)-/.test(r.name)).length,
      ),
      0,
    )
  await review('title', true)
  const title = await read()
  assert.equal(await badge.innerText(), '13+')
  for (const activate of [() => badge.tap(), () => badge.press('Enter'), () => badge.press('Space')]) {
    await activate()
    await advisory.waitFor({ state: 'visible' })
    assert.equal(await dialog.getAttribute('aria-describedby'), 'credit-advisory')
    await p.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    await settle()
    assert(await badge.evaluate((el) => el === document.activeElement))
    assert.deepEqual(await read(), title)
  }
  console.log('PASS 13+ opens the advisory by touch, Enter and Space and returns to the title')
  await p.tap('[data-link=begin]')
  await wait('play')
  await tick(2000)
  assert.equal(await trigger.count(), 0)
  assert.equal(await badge.count(), 0)
  await p.tap('[data-button=pause]')
  await wait('pause')
  await review('rpg-pause')
  await tick(120)
  assert.equal((await read()).mode, 'pause')
  await p.evaluate(() => (window.pad.buttons[9].pressed = false))
  await tick(120)
  await p.tap('[data-link=books]')
  await wait('library')
  await p.keyboard.press('5')
  await p.keyboard.press('ArrowDown')
  await review('story')
  await p.tap('#back-quick')
  await wait('menu')
  await review('adventures')
  await p.tap('#bow')
  await p.waitForFunction(() => JSON.parse(render_game_to_text()).game === 'bow')
  await tick(1450)
  assert.equal(await trigger.count(), 0)
  await p.keyboard.press('Space')
  await tick(1330)
  await p.tap('#pause')
  await p.waitForSelector('#curtain:not([hidden])')
  await review('bow-pause')
  await p.tap('#primary')
  for (let step = 0; step < 40 && (await read()).shell === 'play'; step++) await tick(700)
  assert.equal((await read()).shell, 'lost')
  await review('result')
  await p.goto(root + '#credits')
  await p.waitForSelector('#credits[open]')
  await exit.tap()
  await p.waitForURL((url) => url.hash === '#adventures')
  await wait('menu')
  assert.equal(
    await p.evaluate(() => performance.getEntriesByType('resource').some((entry) => entry.name.includes('.glb'))),
    false,
  )
  console.log('PASS share link and return to Adventures')
  if (!offline) {
    await p.goto(root + 'characters.html')
    await p.waitForSelector('#figure.ready')
    await review('characters', true)
  }
  assert.deepEqual(sent, [], 'An external destination loaded before a click')
  console.log('PASS links, source credits, notices, images, gamepad, saved state and focus')
} finally {
  await browser.close()
}
