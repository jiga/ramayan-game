// Check the actual campaign controls and every book entry at each window size.
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { books, episodes } from '../src/epic/books.ts'

const sizes = [
  [320, 568],
  [360, 640],
  [390, 844],
  [412, 915],
  [460, 320],
  [568, 320],
  [640, 360],
  [844, 390],
  [932, 430],
  [600, 780],
  [640, 640],
  [752, 992],
  [768, 1024],
  [801, 995],
  [1024, 768],
  [1024, 1366],
  [1011, 620],
  [1112, 834],
  [1200, 581],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
]
const url = (process.env.BASE || pathToFileURL('dist/index.html').href) + '?test#adventures'
const folder = 'output/epic/layout/' + (process.env.RUN || 'checked')
mkdirSync(folder, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const errors = []
const results = []
const page = await browser.newPage({ offline: url.startsWith('file:'), viewport: { width: 1440, height: 900 } })
await page.routeWebSocket(/.*/, () => {})
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 500))
})
const shot = (tag) => page.screenshot({ path: folder + '/' + tag + '.jpg', quality: 86, animations: 'disabled' })
const read = () => page.evaluate(() => JSON.parse(render_game_to_text()))
const waitForFonts = () =>
  page.evaluate(async () => {
    await document.fonts.ready
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
async function inspect({ books, episodes, menu }) {
  const $ = (selector) => document.querySelector(selector)
  const many = (selector) => Array.from(document.querySelectorAll(selector))
  const box = (el) => el.getBoundingClientRect()
  const show = (el) => box(el).width > 0 && box(el).height > 0
  const problems = []
  const geometry = []
  let entry = ''
  const issue = (msg) => problems.push({ entry, msg })
  const label = (el) => el.id || el.dataset.level || el.getAttribute('aria-label') || el.textContent.trim().slice(0, 28)
  function contained(el, inset = 0, area = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }) {
    const r = box(el)
    return (
      r.left >= area.left + inset - 1 &&
      r.right <= area.right - inset + 1 &&
      r.top >= area.top + inset - 1 &&
      r.bottom <= area.bottom - inset + 1
    )
  }
  function verify(selectors) {
    const elements = many(selectors).filter(show)
    for (const [i, el] of elements.entries()) {
      const a = box(el)
      if (!contained(el)) issue(label(el) + ' outside viewport')
      for (const prev of elements.slice(0, i)) {
        const b = box(prev)
        const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (dx > 1 && dy > 1) issue(label(el) + ' overlaps ' + label(prev))
      }
      if (el.matches('button,select')) {
        const at = document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2)
        if (!el.contains(at)) issue(label(el) + ' blocked by ' + (at && label(at)))
      }
      // The two decorative lines extend beyond the menu sun.
      if (el.id !== 'crown' && el.scrollWidth - el.clientWidth > 1) issue(label(el) + ' overflows horizontally')
    }
  }
  if (menu) {
    verify('#crown,h1,.byline,.name,.kind,.launch,#open-epic,#journey,#open-credits,.tool')
    verify('#chapters .adventure,#open-epic,#journey,#open-credits,.tool')
    const adventures = many('.adventure')
    if (adventures.length !== 3 || adventures.some((el) => !contained(el))) issue('quick game grid clipped')
    if (!$('#open-epic').textContent.includes(String(episodes.length))) issue('missing level count')
    for (const el of many('#choose-route button span,#choose-route small'))
      if (!contained(el, 0, box(el.parentElement))) issue('route text outside button')
    for (const img of many('#chapters img')) await img.decode()
    return { problems, geometry }
  }
  const levels = $('#levels'),
    pick = $('#all-books'),
    picture = $('#picture-book')
  const sources = new Set()
  for (const book of books.keys()) {
    const tab = many('#volumes button')[book]
    if (show(tab)) tab.click()
    else {
      pick.value = String(book)
      pick.dispatchEvent(new Event('change', { bubbles: true }))
    }
    await document.fonts.ready
    const group = episodes.filter((e) => e.book === book)
    if (!show(tab) && !(show(pick) && show($('#older')) && show($('#newer')))) issue('missing book selector')
    if (
      tab.getAttribute('aria-pressed') !== 'true' ||
      pick.value !== String(book) ||
      $('#book-title').textContent !== books[book].name
    )
      issue('wrong book')
    if (many('.level').length !== group.length) issue('wrong number of entries')
    for (const episode of group) {
      entry = episode.id
      const button = $('[data-level="' + entry + '"].level')
      button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      const r = box(button)
      if (!button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)))
        issue('entry cannot be clicked')
      button.click()
      await picture.decode()
      sources.add(picture.currentSrc)
      const row = $('.level[aria-current=true]')
      if (row?.dataset.level !== entry || $('#epic').dataset.level !== entry || document.activeElement !== row)
        issue('selection lost focus')
      if (!contained(row, 0, box(levels))) issue('selection outside scroll area')
      if (!contained(row)) issue('selection outside window')
      if ($('#selected-title').textContent !== episode.title || $('#premise').textContent !== episode.premise)
        issue('wrong title or premise')
      if (!picture.naturalWidth || !show(picture) || !show($('#read'))) issue('missing preview')
      if (!picture.currentSrc.startsWith('data:')) {
        const file = new URL(picture.currentSrc).pathname.split('/').pop()
        // Published covers carry an eight-character Vite content hash.
        if (file.replace(/-[\w-]{8}(?=\.webp$)/, '') !== entry + '.webp') issue('mismatched preview')
      }
      if (!contained($('#read span'), 0, box($('#read')))) issue('Play label clipped')
      if (levels.scrollWidth > levels.clientWidth + 1) issue('level list overflows')
      if ($('#epic').scrollTop !== 0 || $('#epic').scrollLeft !== 0) issue('page shifted')
      verify(
        '#back-quick,#tally,#volumes button,#older,#script,#book-title,#newer,#book-progress,#selected-type,#selected-title,#premise,#read,.index-panel [data-credits],.tool',
      )
      for (const el of many(
        '.level[aria-current=true] span,.level[aria-current=true] strong,.level[aria-current=true] i',
      ).filter(show)) {
        if (!contained(el, 0, box(row))) issue('entry text or icon clipped')
      }
      const y = (el) => +box($(el)).top.toFixed(2)
      const lines = (el) => Math.round(box($(el)).height / parseFloat(getComputedStyle($(el)).lineHeight))
      geometry.push({
        entry,
        book,
        cta: y('#read'),
        left: +box($('#read')).x.toFixed(2),
        list: y('#levels'),
        title: y('#selected-title'),
        premise: y('#premise'),
        titleLines: lines('#selected-title'),
        premiseLines: lines('#premise'),
        space: levels.clientHeight,
      })
    }
  }
  if (geometry.length !== episodes.length) issue('incomplete episode test')
  if (sources.size !== episodes.length) issue('duplicate or missing covers')
  return { problems, geometry }
}

async function layoutKeys() {
  const key = (code) => page.keyboard.press(code)
  const focused = () => page.evaluate(() => document.activeElement?.dataset.level)
  const target = page.locator('.level[aria-current=true]')
  const visible = async () => {
    const info = await target.evaluate((el) => {
      const clip = el.parentElement.getBoundingClientRect(),
        r = el.getBoundingClientRect()
      return { top: r.top - clip.top, remaining: clip.bottom - r.bottom, id: el.dataset.level }
    })
    assert(info.top >= -1 && info.remaining >= -1, JSON.stringify(info))
    assert.equal(info.id, (await read()).selected)
  }
  await key('Enter')
  assert.equal((await read()).mode, 'library')
  await target.focus()
  await key('Tab')
  const next = episodes[1].id
  assert.equal(await focused(), next)
  assert.equal((await read()).selected, episodes[0].id)
  await key('Enter')
  assert.equal((await read()).selected, next)
  assert.equal(await focused(), next)
  await key('Enter')
  await page.waitForFunction(
    (id) => {
      const s = JSON.parse(render_game_to_text())
      return s.game === id && s.shell === 'play'
    },
    next,
    { timeout: 60000 },
  )
  await page.locator('#home').click()
  await page.locator('#epic').waitFor()
  assert.equal((await read()).selected, next)
  await key('Digit6')
  await target.focus()
  for (let i = 0; i < books[5].levels.length - 1; i++) {
    await key('ArrowDown')
    assert.equal((await read()).selected, books[5].levels[i + 1][0])
    await visible()
  }
  const last = await focused()
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [752, 992],
    [1366, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await waitForFonts()
    await visible()
    assert.equal(await focused(), last)
  }
  await shot('resize')
  await key('ArrowRight')
  assert.equal(await focused(), books[6].levels[0][0])
  await key('ArrowUp')
  assert.equal(await focused(), last)
  await key('ArrowLeft')
  assert.equal(await focused(), books[4].levels[0][0])
  await page.locator('#all-books').selectOption('3')
  assert.equal((await read()).book, 4)
  await page.locator('#newer').click()
  assert.equal((await read()).book, 5)
  await page.locator('#older').click()
  assert.equal((await read()).book, 4)
  await key('Escape')
  await page.locator('#menu').waitFor()
  assert.equal((await read()).mode, 'menu')
  console.log('PASS first Enter selects, second starts, arrow keys, focus, scroll and rotation')
}

async function progressViews() {
  for (const complete of [false, true]) {
    const done = episodes.filter((_, i) => complete || i % 2 === 0).map((e) => e.id)
    await page.evaluate((done) => localStorage.setItem('ramayan.books.v1', JSON.stringify({ done })), done)
    await page.reload()
    await page.locator('#open-epic small').waitFor()
    for (const [width, height] of [
      [320, 568],
      [460, 320],
      [390, 844],
      [752, 992],
      [1366, 768],
    ]) {
      await page.setViewportSize({ width, height })
      await waitForFonts()
      if (width === 320) await shot(complete ? 'menu-complete' : 'menu-resume')
      const menu = await page.evaluate(inspect, { menu: true, books, episodes })
      assert.deepEqual(menu.problems, [], 'Saved menu ' + width + ' ' + JSON.stringify(menu.problems))
      await page.locator('#open-epic').click()
      await waitForFonts()
      assert.equal((await read()).completed.length, done.length)
      const play = await page.locator('#read').boundingBox()
      await page.locator('.level[data-level=birth]').click()
      const replay = await page.locator('#read').boundingBox()
      assert.equal(await page.locator('#read span').textContent(), 'Replay level')
      assert(
        Math.abs(play.x - replay.x) < 1 && Math.abs(play.y - replay.y) < 1 && Math.abs(play.width - replay.width) < 1,
        'Replay moved at ' + width,
      )
      const overflows = await page.evaluate(() => {
        const el = document.querySelector('#read')
        const label = el.querySelector('span').getBoundingClientRect(),
          b = el.getBoundingClientRect()
        const tally = document.querySelector('#tally').getBoundingClientRect()
        return (
          label.left < b.left ||
          label.right > b.right ||
          tally.right > document.querySelector('#tools').getBoundingClientRect().left
        )
      })
      if (width === 320 || width === 1366) await shot('saved-' + width + (complete ? '-complete' : '-partial'))
      assert.equal(overflows, false, 'Completed controls clipped at ' + width)
      await page.locator('#back-quick').click()
      await page.locator('#menu').waitFor()
    }
  }
  console.log('PASS partial and complete campaigns at five sizes')
}

try {
  await page.goto(url)
  await page.locator('#open-epic small').waitFor()
  await waitForFonts()
  assert.equal((await read()).campaign.levels, episodes.length)
  await layoutKeys()
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await waitForFonts()
    const name = width + 'x' + height
    await page.mouse.move(2, 2)
    const menu = await page.evaluate(inspect, { episodes, books, menu: true })
    await shot(name + '-menu')
    await page.locator('#open-epic').click()
    await waitForFonts()
    const library = await page.evaluate(inspect, { episodes, books, menu: false })
    const problems = [...menu.problems, ...library.problems]
    const range = (k) => Math.max(...library.geometry.map((x) => x[k])) - Math.min(...library.geometry.map((x) => x[k]))
    const motion = Object.fromEntries(['cta', 'left', 'list', 'title', 'premise'].map((k) => [k, +range(k).toFixed(2)]))
    if (Object.values(motion).some((v) => v > 1)) problems.push({ msg: 'preview moved', motion })
    const counts = Object.groupBy(problems, (p) => p.msg)
    console.log(name, JSON.stringify(motion), JSON.stringify(Object.keys(counts).map((k) => [k, counts[k].length])))
    results.push({ name, problems, motion, geometry: library.geometry })
    await page.keyboard.press('3')
    await page.locator('.level[data-level=surpanakha]').click()
    await page.locator('#picture-book').evaluate((img) => img.decode())
    await shot(name + '-long')
    await page.keyboard.press('4')
    await page.locator('.level[data-level=vali]').click()
    await page.locator('#picture-book').evaluate((img) => img.decode())
    await shot(name + '-title')
    await page.locator('#back-quick').click()
    await page.locator('#menu').waitFor()
  }
  await progressViews()
  assert.deepEqual(errors, [])
  assert(
    results.every((s) => !s.problems.length),
    'A visible control or preview failed. See ' + folder + '/report.json',
  )
  assert.equal(results.length, sizes.length)
  console.log(
    'PASS ' +
      results.reduce((total, r) => total + r.geometry.length, 0) +
      ' episode previews at ' +
      results.length +
      ' sizes',
  )
} finally {
  writeFileSync(folder + '/report.json', JSON.stringify({ results, errors }, null, 2))
  await browser.close()
}
