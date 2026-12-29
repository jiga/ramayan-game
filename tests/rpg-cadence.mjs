// Give three displays identical input times. Compare every common frame, including the flying arrow.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const base = process.env.BASE || pathToFileURL('dist/index.html').href
const out = process.env.SAVE || 'output/rpg/cadence'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'],
})
const errors = []
let control
try {
  for (const rate of [30, 60, 120]) {
    const page = await browser.newPage({ viewport: { width: 768, height: 432 }, offline: base.startsWith('file:') })
    await page.routeWebSocket(/.*/, () => {})
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 240)))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 240))
    })
    page.setDefaultTimeout(75000)
    await page.goto(base + '?test#rpg')
    await page.waitForFunction(() => window.render_game_to_text && JSON.parse(render_game_to_text()).game === 'rpg')
    await page.keyboard.press('m')
    const frames = []
    async function step(count) {
      const segment = await page.evaluate(
        ([rate, count]) => {
          const frames = []
          for (let n = 0; n < count; n++) {
            for (let tick = 0; tick < rate / 30; tick++) advanceTime(1000 / rate)
            const { time, player, camera, foes, arrows } = JSON.parse(render_game_to_text())
            frames.push({ time, player, camera, foes, arrows })
          }
          return frames
        },
        [rate, count],
      )
      frames.push(...segment)
    }
    await step(12)
    await page.keyboard.down('w')
    await step(36)
    await page.keyboard.down('Shift')
    await step(10)
    await page.keyboard.press('c')
    await step(30)
    await step(46)
    await page.keyboard.up('w')
    await page.keyboard.up('Shift')
    await step(6)
    await page.keyboard.press('q')
    await step(10)
    await page.keyboard.down('b')
    await step(27)
    await page.keyboard.up('b')
    await step(20)
    await page.keyboard.press('Space')
    await step(22)
    await page.screenshot({ path: out + '/' + rate + '.jpg', quality: 92 })
    await page.close()
    const hit = frames.some((s) => s.foes.some((f) => f.hp < f.max))
    const flying = frames.filter((s) => s.arrows.some((a) => a.source === 'rama')).length
    const airborne = frames.filter((s) => !s.player.grounded).length
    const roll = frames.filter((s) => s.player.action === 'roll').length
    const summary = { rate, commonFrames: frames.length, airborne, flying, hit, roll }
    console.log(JSON.stringify(summary))
    writeFileSync(out + '/' + rate + '.json', JSON.stringify({ summary, frames }))
    assert.deepEqual(errors, [])
    assert(airborne && flying && hit && roll)
    if (!control) control = frames
    else
      for (const [i, current] of frames.entries()) {
        assert.deepEqual(current, control[i], rate + ' Hz differs from 30 Hz at frame ' + i)
      }
  }
  console.log('PASS positions, actions, camera, foes, health and arrows')
} finally {
  await browser.close()
}
