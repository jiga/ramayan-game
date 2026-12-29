// Verify live menu and HUD control geometry. Also inspect the corresponding screenshots.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const base = process.env.BASE || pathToFileURL('dist/index.html').href
const out = process.env.SAVE || 'output/rpg/layout'
mkdirSync(out, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'] })
const profiles = [
  [320, 568, true],
  [360, 640, true],
  [390, 844, true],
  [412, 915, true],
  [460, 320, true],
  [568, 320, true],
  [640, 360, true],
  [844, 390, true],
  [932, 430, true],
  [752, 992, false],
  [768, 1024, true],
  [810, 640, false],
  [1024, 768, false],
  [1080, 675, false],
  [1280, 720, false],
  [1366, 768, false],
  [1920, 1080, false],
  [2560, 1440, false],
]
const problems = []
let count = 0
try {
  for (const touch of [true, false]) {
    const page = await b.newPage({
      offline: base.startsWith('file:'),
      hasTouch: touch,
      isMobile: touch,
      viewport: { width: touch ? 390 : 1080, height: touch ? 844 : 720 },
    })
    page.setDefaultTimeout(59000)
    await page.routeWebSocket(/.*/, () => {})
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(m.text().slice(0, 241))
    })
    page.on('pageerror', (m) => problems.push(m.message.slice(0, 339)))
    await page.goto(base + '?test')
    await page.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).mode === 'title')
    await page.keyboard.press('m')
    const cases = profiles.filter(([, , mobile]) => mobile === touch)
    async function walk(key, ms) {
      await page.keyboard.down(key)
      await page.evaluate((dt) => advanceTime(dt), ms)
      await page.keyboard.up(key)
      await page.evaluate(() => advanceTime(320))
    }
    for (const mode of [
      'title',
      'play',
      'photo',
      'pause',
      'help',
      'journal',
      'rest',
      'skills',
      'travel',
      'book',
      'guide',
    ]) {
      if (mode === 'play') await page.click('[data-link=begin]')
      if (mode === 'photo') await page.keyboard.press('z')
      if (mode === 'pause') {
        await page.keyboard.press('Escape')
        await page.keyboard.press('p')
      }
      if (mode === 'help') await page.click('[data-link=help]')
      if (mode === 'journal') {
        await page.keyboard.press('Escape')
        await page.click('[data-link=journal]')
      }
      if (mode === 'rest') {
        await page.keyboard.press('Escape')
        await walk('w', 473)
        await walk('a', 302)
        await page.keyboard.press('e')
      }
      if (mode === 'skills') await page.click('[data-link=skills]')
      if (mode === 'travel' || mode === 'book') {
        await page.keyboard.press('Escape')
        await page.click('[data-link=' + mode + ']')
      }
      if (mode === 'guide') {
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')
        await walk('d', 943)
        await walk('w', 340)
        await page.keyboard.press('e')
      }
      await page.evaluate((ms) => advanceTime(ms), mode === 'play' ? 4967 : 913)
      const actual = await page.evaluate(() => JSON.parse(render_game_to_text()).mode)
      assert.equal(actual, mode)
      for (const [width, height] of cases) {
        await page.setViewportSize({ width, height })
        const found = await page.evaluate((mode) => {
          window.dispatchEvent(new Event('resize'))
          advanceTime(0)
          const selectors = [
            '#tools button',
            ...(mode === 'play'
              ? [
                  '.condition',
                  '.objective',
                  '.navigation button',
                  '.beacon',
                  '.bottom-belt',
                  '.mobile-input button',
                  '[data-stick]',
                  '.learn',
                ]
              : mode === 'photo'
                ? ['[data-photo]', '.photo-strip label']
                : [
                    '.menu-copy .choice',
                    '.menu-copy h1',
                    '.menu-copy h2',
                    '.menu-copy p',
                    '.title-script',
                    '.title-crest',
                    '.title-age',
                  ]),
          ]
          const items = [],
            errors = []
          if (mode === 'book') {
            const scroll = document.querySelector('.story-scroll')
            const copy = scroll.closest('.menu-copy')
            for (const el of [...scroll.children, copy.querySelector('[data-link=back]')]) {
              el.scrollIntoView({ block: 'nearest' })
              const rect = el.getBoundingClientRect()
              const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
              if (!el.contains(hit)) errors.push([el.dataset.link, 'unreachable'])
            }
            scroll.scrollTop = copy.scrollTop = 0
          }
          for (const el of document.querySelectorAll(selectors.join(','))) {
            // Compare the part inside the scroll viewport. Check every link for reach above.
            let r = el.getBoundingClientRect()
            if (!r.width || !r.height) continue
            const name = el.dataset.button || el.dataset.link || el.dataset.photo || el.id || el.className || el.tagName
            if (el.matches('.title-age')) {
              const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
              if (!el.contains(hit) || r.width < 44 || r.height < 44 || innerHeight - r.bottom > 0.1 * innerHeight)
                errors.push([name, 'badge outside the bottom tap area'])
            }
            if (el.offsetWidth > 0 && el.scrollWidth > el.clientWidth + 3)
              errors.push([name, 'text overflow', el.scrollWidth, el.clientWidth])
            const list = el.closest('.story-scroll')
            if (list) {
              const clip = list.getBoundingClientRect()
              const y = Math.max(r.top, clip.top)
              const height = Math.min(r.bottom, clip.bottom) - y
              if (height <= 0) continue
              r = new DOMRect(r.x, y, r.width, height)
            }
            if (r.x < -0.5 || r.right > innerWidth + 0.5 || r.y < -0.5 || r.bottom > innerHeight + 0.5) {
              const box = el.closest('.menu-copy')
              if (!box || box.scrollHeight <= box.clientHeight + 1)
                errors.push([
                  name,
                  'bounds',
                  Math.round(r.x),
                  Math.round(r.y),
                  Math.round(r.width),
                  Math.round(r.height),
                ])
            }
            for (const [k, t, prior] of items) {
              if (
                Math.min(t.right, r.right) - Math.max(t.x, r.x) > 2 &&
                Math.min(t.bottom, r.bottom) - Math.max(t.y, r.y) > 2
              ) {
                if (el.closest('.mobile-input') && prior.closest('.mobile-input')) {
                  const d = Math.hypot(
                    (r.left + r.right - t.left - t.right) / 2,
                    (r.top + r.bottom - t.top - t.bottom) / 2,
                  )
                  if (d > (r.height + t.height) / 2 - 1) continue
                }
                errors.push([name, 'over', k])
              }
            }
            items.push([name, r, el])
          }
          return errors
        }, mode)
        if (found.length) {
          console.log(mode, width, height, JSON.stringify(found).slice(0, 356))
          problems.push({ mode, width, height, found })
        }
        count++
        if ([320, 390, 460, 752, 844, 1366].includes(width)) {
          // Chrome can still show tiles from the previous size immediately after a viewport change.
          // Keep the immediate layout checks above and let the compositor finish before the screenshot.
          await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
          await page.screenshot({ path: out + '/' + mode + '-' + width + '.jpg', quality: 85 })
        }
      }
    }
    await page.close()
  }
} finally {
  writeFileSync(out + '/layout.json', JSON.stringify({ count, problems }, null, 2))
  await b.close()
}
console.log(count, 'views,', problems.length, 'with issues')
assert.equal(problems.length, 0)
