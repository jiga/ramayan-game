import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('output/final/layout', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 900 } })
await page.goto(pathToFileURL('dist/index.html').href + '?test#adventures')
await page.evaluate(() => document.fonts.ready)
const testSet = [
  [320, 568],
  [360, 740],
  [375, 667],
  [390, 844],
  [412, 915],
  [600, 780],
  [640, 640],
  [721, 932],
  [801, 995],
  [768, 1024],
  [1024, 768],
  [1112, 834],
  [1366, 768],
  [1440, 900],
  [1536, 864],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
  [460, 320],
  [581, 315],
  [844, 390],
  [925, 428],
  [1200, 581],
  [1152, 768],
]
const failures = []
page.setDefaultTimeout(60000)
for (const mode of ['menu', 'bow', 'leap', 'setu', 'pause']) {
  if (mode === 'pause') await page.keyboard.press('p')
  else if (mode !== 'menu') await page.goto(pathToFileURL('dist/index.html').href + '?test#' + mode)
  if (mode !== 'menu' && mode !== 'pause') {
    await page.waitForFunction(
      (mode) => window.render_game_to_text && JSON.parse(render_game_to_text()).game === mode,
      mode,
    )
    await page.evaluate(() => advanceTime(1850))
  }
  for (const [width, height] of testSet) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.dispatchEvent(new Event('resize')))
    const errors = await page.evaluate((mode) => {
      const fail = []
      const rects = []
      const selectors =
        mode === 'menu'
          ? ['h1', '.byline', '#crown', '.name', '.kind', '.launch', '#journey', '.tool']
          : mode === 'pause'
            ? ['#panel', '.tool']
            : ['.tool', '#goal', '#detail', '#hint']
      for (const selector of selectors)
        for (const el of document.querySelectorAll(selector)) {
          const box = el.getBoundingClientRect()
          if (box.width < 0.1 || box.height < 0.1) continue
          const id = el.id || el.textContent
          if (box.x < 0 || box.y < 0 || box.right > innerWidth || box.bottom > innerHeight) fail.push('outside ' + id)
          for (const { r, i } of rects) {
            if (
              Math.min(box.right, r.right) - Math.max(box.left, r.left) > 1 &&
              Math.min(box.bottom, r.bottom) - Math.max(box.top, r.top) > 1
            )
              fail.push('overlap ' + id + ' with ' + i)
          }
          rects.push({ r: box, i: id })
        }
      return fail
    }, mode)
    if (errors.length) failures.push([mode, width, height, errors])
    if ([320, 460, 801].includes(width))
      await page.screenshot({ path: 'output/final/layout/' + mode + '-' + width + '.jpg', type: 'jpeg', quality: 90 })
  }
}
await browser.close()
assert.deepEqual(failures, [])
console.log(testSet.length, 'sizes, five screens. No detected overlap or overflow.')
