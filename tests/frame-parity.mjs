// Render the same game inputs and compare every channel of the two WebGL canvases before image compression.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const {
  PRIOR = 'http://127.0.0.1:5367/',
  BASE = 'http://127.0.0.1:5366/',
  SAVE = 'output/sixty/parity',
  DPR = '3',
  W = '393',
  H = '852',
  LIST = 'bow,rpg,leap,setu',
  DESKTOP,
} = process.env
const b = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-gpu',
    '--use-angle=metal',
    '--mute-audio',
    '--disk-cache-size=1572864',
    '--disable-gpu-shader-disk-cache',
  ],
})
const errors = [],
  reports = []
mkdirSync(SAVE, { recursive: true })
const cache = new Map()
try {
  for (const test of [false, true]) {
    const p = await b.newPage({
      viewport: { width: +W, height: +H },
      hasTouch: !DESKTOP,
      isMobile: !DESKTOP,
      deviceScaleFactor: +DPR,
      offline: (test ? BASE : PRIOR).startsWith('file:'),
    })
    p.setDefaultTimeout(85000)
    await p.routeWebSocket(/.*/, () => {})
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 250)))
    p.on('console', (m) => {
      if (m.type() === 'error' || m.text().includes('GL_INVALID')) errors.push(m.text().slice(0, 240))
    })
    await p.goto((test ? BASE : PRIOR) + '?test#adventures')
    await p.click('#audio')
    const tick = (ms) => p.evaluate((ms) => advanceTime(ms), ms)
    const shot = async (label) => {
      const s = await p.evaluate(() => JSON.parse(render_game_to_text()))
      assert.deepEqual([s.picture.width, s.picture.height], [+W * DPR, +H * DPR])
      assert(s.picture.native)
      if (test) assert.equal(s.picture.quality, 'Native')
      delete s.picture.quality
      const key = label.replaceAll('/', '-')
      if (!test) {
        const data = await p.evaluate(() => document.querySelector('#world').toDataURL())
        cache.set(key, { s, data })
        return
      }
      const ref = cache.get(key)
      const stateMatch = JSON.stringify(ref.s) === JSON.stringify(s)
      if (!stateMatch)
        writeFileSync(SAVE + '/' + key + '-state.json', JSON.stringify({ before: ref.s, after: s }, null, 2))
      const diff = await p.evaluate(async (data) => {
        const world = document.querySelector('#world'),
          w = world.width,
          h = world.height,
          c = document.createElement('canvas')
        c.width = w
        c.height = h
        const image = new Image()
        image.src = data
        await image.decode()
        const ctx = c.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(image, 0, 0)
        const prior = ctx.getImageData(0, 0, w, h).data
        ctx.drawImage(world, 0, 0)
        const fresh = ctx.getImageData(0, 0, w, h).data
        let delta = 0,
          rms = 0,
          max = 0,
          changed = 0,
          major = 0,
          quite = 0
        for (let n = 0; n < fresh.length; n += 4) {
          let peak = 0
          for (let c = 0; c < 3; c++) {
            const a = Math.abs(fresh[n + c] - prior[n + c])
            delta += a
            rms += a * a
            peak = Math.max(peak, a)
          }
          if (peak) changed++
          if (peak >= 8) major++
          if (peak >= 32) quite++
          max = Math.max(max, peak)
        }
        const count = w * h
        const thumbnail = () => {
          const view = document.createElement('canvas')
          view.width = world.clientWidth
          view.height = world.clientHeight
          const z = view.getContext('2d')
          z.imageSmoothingQuality = 'high'
          z.drawImage(c, 0, 0, view.width, view.height)
          return view.toDataURL('image/jpeg', 0.95).split(',')[1]
        }
        const after = thumbnail()
        ctx.drawImage(image, 0, 0)
        const before = thumbnail()
        return {
          max,
          count,
          changed,
          major,
          quite,
          mae: delta / (count * 3),
          rms: Math.sqrt(rms / (count * 3)),
          after,
          before,
        }
      }, ref.data)
      const { after, before, ...stats } = diff
      writeFileSync(SAVE + '/' + key + '.jpg', Buffer.from(after, 'base64'))
      if (stats.changed) writeFileSync(SAVE + '/' + key + '-previous.jpg', Buffer.from(before, 'base64'))
      reports.push({ key, stateMatch, ...stats })
      console.log(
        key,
        'state',
        stateMatch,
        'RMS',
        stats.rms.toFixed(4),
        'changed',
        stats.changed,
        '>=8',
        stats.major,
        '>=32',
        stats.quite,
        'peak',
        stats.max,
      )
      cache.delete(key)
      assert.deepEqual(errors, [])
    }
    for (const route of LIST.split(',')) {
      await p.evaluate((route) => (location.hash = route), route)
      await p.waitForFunction((id) => JSON.parse(render_game_to_text()).game === id, route.split('/').at(-1))
      await tick(1500)
      await shot(route)
      if (route === 'bow') {
        await p.keyboard.down('Space')
        await tick(260)
        await p.keyboard.up('Space')
        await tick(853)
        await shot('impact')
        await tick(1800)
        await shot('shoulder')
        await p.keyboard.down('Space')
        await tick(527)
        await shot('aim')
        await p.keyboard.up('Space')
      } else if (route === 'rpg') {
        await p.keyboard.down('w')
        await tick(1530)
        await p.keyboard.up('w')
        await tick(280)
        await shot('walk')
        await p.keyboard.down('b')
        await tick(910)
        await shot('target')
        await p.keyboard.up('b')
        await tick(180)
        await shot('arrow')
      } else if (route === 'leap' || route === 'setu') {
        await p.touchscreen?.tap?.(200, 349).catch(() => p.mouse.click(200, 349))
        await tick(1830)
        await shot(route + '-moving')
      }
    }
    await p.close()
  }
} finally {
  writeFileSync(SAVE + '/result.json', JSON.stringify({ BASE, PRIOR, W, H, DPR, errors, reports }, null, 2))
  await b.close()
}
// A filtered depth lookup can round a shadow edge differently across drivers.
// Require equal game states. Allow at most one strong difference in 100,000 pixels.
assert.deepEqual(errors, [])
assert(reports.length > 0)
for (const r of reports) {
  assert(r.stateMatch, r.key + ' changed gameplay')
  assert(r.rms < 0.15 && r.major <= Math.ceil(r.count / 100000), r.key + ' changed the picture')
}
