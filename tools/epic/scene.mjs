import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { episodes } from '../../src/epic/books.ts'
import assert from 'node:assert/strict'
const out = process.env.SAVE || 'output/epic/studio/frames'
const root = process.env.BASE || 'http://127.0.0.1:5363/'
const W = +(process.env.W || 1160),
  H = +(process.env.H || 714)
const list = process.argv.length > 2 ? process.argv.slice(2) : episodes.map((e) => e.id)
const mark = process.env.COVERS === '1'
const timing = { leap: 2330, setu: 1870, bow: 1533 }
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] })
mkdirSync(out, { recursive: true })
const failures = []
try {
  const p = await b.newPage({
    viewport: { width: W, height: H },
    offline: root.startsWith('file:'),
    deviceScaleFactor: +(process.env.DPR || 1),
  })
  p.on('pageerror', (e) => failures.push(e.message.slice(0, 490)))
  p.on('console', (m) => {
    if (m.type() === 'error') failures.push(m.text().slice(0, 550))
  })
  await p.routeWebSocket(/.*/, () => {})
  await p.goto(root + '?test#epic/' + list[0])
  await p.keyboard.press('m')
  for (const [i, id] of list.entries()) {
    if (i) await p.goto(root + '?test#epic/' + id)
    await p.waitForFunction((id) => window.render_game_to_text && JSON.parse(render_game_to_text()).game === id, id, {
      timeout: 48000,
    })
    const [state, frame] = await p.evaluate(
      (ms) => {
        advanceTime(ms)
        const c = document.querySelector('#world')
        return [JSON.parse(render_game_to_text()), c.toDataURL('image/jpeg', 0.976).split(',')[1]]
      },
      +(process.env.MS || timing[id] || 1590),
    )
    assert.equal(state.game, id)
    console.log(id, state.episode?.level, state.hud.goal, state.hud.hint)
    writeFileSync(out + '/' + id + '.json', JSON.stringify(state, null, 2))
    const pic = out + '/' + id + '.jpg'
    writeFileSync(pic, Buffer.from(frame, 'base64'))
    if (!process.env.RAW) await p.screenshot({ path: out + '/' + id + '-play.jpg', quality: 94, scale: 'css' })
    if (mark) execFileSync('cwebp', ['-quiet', '-q', '82', pic, '-o', 'src/epic/covers/' + id + '.webp'])
    if (failures.length) throw Error(failures.join(' ').slice(0, 1100))
  }
} finally {
  if (failures.length) console.log(failures.slice(0, 3))
  await b.close()
}
