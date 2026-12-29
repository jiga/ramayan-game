// Run node --experimental-strip-types tests/epic-tour.mjs after the offline build.
// One fresh browser page. Only the menu, the level controls and Next can move the player.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { books, episodes } from '../src/epic/books.ts'

const base = process.env.BASE || pathToFileURL('dist/index.html').href
const out = process.env.SAVE || 'output/epic/tour'
const stills = process.env.STILLS === '1'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'],
})
const width = stills ? 1160 : 1080,
  height = stills ? 714 : 675
const page = await browser.newPage({ viewport: { width, height }, offline: base.startsWith('file:') })
page.setDefaultTimeout(60000)
await page.routeWebSocket(/.*/, () => {})
const errors = [],
  wins = [],
  documents = []
page.on('request', (request) => {
  if (request.isNavigationRequest()) documents.push(request.url())
  if (base.startsWith('file:') && request.url().startsWith('http')) errors.push(request.url())
})
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 500))
})
let s, level, inputs
const capture = (name) => page.screenshot({ path: out + '/' + name + '.jpg', quality: 72 })
async function frame(id, scene) {
  if (!stills) return
  const pixels = await page.evaluate(
    () => document.getElementById('world').toDataURL('image/jpeg', 0.978).split(',')[1],
  )
  writeFileSync(out + '/' + id + '-' + scene + '.jpg', Buffer.from(pixels, 'base64'))
}
const save = (data) =>
  writeFileSync(out + '/tour.json', JSON.stringify({ base, documents, wins, errors, ...data }, null, 2))
async function step(ms = 0) {
  s = await page.evaluate((ms) => {
    if (ms) window.advanceTime(ms)
    return JSON.parse(window.render_game_to_text())
  }, ms)
  assert.deepEqual(errors, [])
}
async function until(ready, interval, limit = 50) {
  for (let i = 0; !ready() && i < limit && s.shell === 'play'; i++) await step(interval)
  assert(ready(), 'Timed out at ' + s.game + ' · ' + s.hud.goal)
}
async function hit(target, after, hold = 0) {
  inputs++
  const keyboard = typeof target === 'string'
  if (keyboard) await page.keyboard.down(target)
  else {
    assert(target.x > 0 && target.x < 1 && target.y > 0 && target.y < 1, 'Target outside the game')
    await page.mouse.move(target.x * width, target.y * height)
    await page.mouse.down()
  }
  if (hold) await step(hold)
  if (keyboard) await page.keyboard.up(target)
  else await page.mouse.up()
  await step(after)
}
// Keep a direction pressed until the path or the obstacle changes.
async function steer(direction, interval) {
  let held
  for (let k = 0; k < 210 && s.shell === 'play' && !s.done && s.mode !== 'victory'; k++) {
    const next = direction()
    if (held !== next) {
      if (held) await page.keyboard.up(held)
      if (next) {
        inputs++
        await page.keyboard.down(next)
      }
      held = next
    }
    await step(interval)
  }
  if (held) await page.keyboard.up(held)
}

async function court(id) {
  switch (s.modeName) {
    case 'lamps':
      for (let i = 0; i < 8 && !s.finished; i++) {
        await until(() => s.launch && s.target >= 0 && !s.lamps[s.target].on, 150)
        await hit('Space', 521)
      }
      return
    case 'dial':
      for (let i = s.bands.length - 1; i >= 0; i--) {
        if (s.focus !== i) await hit('ArrowDown', 0)
        for (let k = 0; k < s.stops && s.bands[i].offset; k++)
          await hit(s.bands[i].offset > s.stops / 2 ? 'ArrowRight' : 'ArrowLeft', 125)
        assert.equal(s.bands[i].offset, 0)
      }
      return
    case 'mithila':
      for (const hold of [617, 813, 954]) await hit('Space', 421, hold)
      return
    case 'wedding':
      for (let i = 0; i < 12; i++)
        await hit(
          s.blooms.find((b) => b.color === s.next),
          321,
        )
      return
    case 'slide': {
      const moves = { sandals: 'URUL', kingship: 'LURDUL', token: 'RULUDLUR', crown: 'LULRDLURDU' }[id]
      for (const m of moves) await hit('Arrow' + { L: 'Left', R: 'Right', U: 'Up', D: 'Down' }[m], 778)
      assert.equal(s.cell, s.home)
      return
    }
    case 'memory': {
      const preview = s.tiles
      const faces = id === 'anklet' ? ['anklet'] : new Set(preview.map((t) => t.face))
      await hit('Space', 530)
      assert(s.tiles.every((tile) => tile.face === null))
      for (const face of faces) {
        const [a, b] = preview.filter((t) => t.face === face)
        await hit(s.tiles[a.i], 280)
        await hit(s.tiles[b.i], 720)
      }
      return
    }
    case 'signals':
      if (id === 'recital') {
        for (const symbol of ['bow', 'sandals', 'anklet', 'jewel', 'arrows', 'crown'])
          await hit(
            s.tiles.find((t) => t.face === symbol),
            244,
          )
        return
      }
      await hit('Space', 40)
      for (let round = 0; round < 5 && !s.finished; round++) {
        const order = []
        for (let i = 0; i < 40 && s.waiting; i++) {
          await step(168)
          if (s.active >= 0 && s.pulse >= 0) order[s.pulse] = s.active
        }
        assert.equal(order.length, s.goal)
        for (const index of order) await hit(s.tiles[index], 153)
      }
      return
    default:
      throw Error('Unknown puzzle ' + s.modeName)
  }
}

async function battle(id) {
  for (let i = 0; i < 18 && !s.result; i++) {
    if (id === 'kabandha') await hit(s.targets[0], 350, 1030)
    else if (id === 'grove') await hit(s.targets[0], 1590, 870)
    else if (id === 'angada') {
      const t = s.targets[0]
      await hit(t, 220, t.label === 'Guard' ? t.secondsLeft * 1000 + 35 : 870)
    } else {
      await until(() => s.result || (s.ready && s.targets.length), 150)
      if (s.result) break
      const [target] = s.targets
        .filter((t) => !['Illusion', 'Sugriva', 'Parashurama'].includes(t.label))
        .sort((a, b) => a.secondsLeft - b.secondsLeft)
      const full = id === 'khara' || ['Ravana', 'Breastplate', 'Ruby', 'Sal 1', 'Lavana'].includes(target.label)
      await hit(target, id === 'sala' ? 2100 : 740, full ? 820 : 280)
    }
  }
  if (id === 'kabandha') {
    assert.equal(s.contacts.length, 2)
    assert(s.contacts.every((distance) => distance <= 0.304))
  } else assert.equal(s.lives, 3)
}

async function trail(id) {
  if (['exile', 'ashoka', 'deer'].includes(id)) {
    const [threshold, interval] = { exile: [0.52, 117], ashoka: [0.24, 135], deer: [0.28, 207] }[id]
    await page.keyboard.down('ArrowUp')
    inputs++
    await steer(() => {
      const cart = s.carts?.find((c) => c.s >= s.player.s - 4.78)
      const x = cart ? -Math.sign(cart.x) * 1.98 : (s.trackX ?? s.flowerX ?? 0)
      const dx = x - s.player.x
      return dx < -threshold ? 'ArrowLeft' : dx > threshold ? 'ArrowRight' : ''
    }, interval)
    await page.keyboard.up('ArrowUp')
  } else if (['sampati', 'lanka', 'nikumbhila'].includes(id)) {
    await steer(() => {
      const d = s.player.s
      if (s.rocks) {
        const danger = s.rocks.some((f) => !f.hit && f.s - d > 1.1 && f.s - d < 4.25 && f.x > -3.67 && f.x < 0.71)
        return danger ? '' : 'ArrowUp'
      }
      const lamp = s.lights.find((l) => l.s - d > 1.04)
      const clear =
        !lamp || lamp.s - d >= 2.1 || (lamp.x * lamp.vx > 0 && Math.abs(lamp.x) > 0.91 && Math.abs(lamp.x) < 2.2)
      return clear ? 'ArrowUp' : ''
    }, 150)
  } else if (id === 'horse') {
    await hit('Space', 120)
    for (let i = 0; i < s.count; i++) {
      await until(() => s.logs[0]?.gap < 4.62 && s.logs[0].gap > 3.4, 120)
      await hit('Space', 1196)
    }
    assert.equal(s.cleared, s.count)
  } else if (id === 'search') {
    for (let room = 0; room < 3; room++) {
      const pattern = []
      for (let i = 0; i < 35 && s.phase === 'show'; i++) {
        const previous = s.lit
        await step(184)
        if (s.lit >= 0 && s.lit !== previous) pattern.push(s.lit)
      }
      assert.equal(pattern.length, s.lights)
      for (const index of pattern) await hit(s.targets[index], 139)
      await step(2960)
    }
  } else if (id === 'shabari') {
    for (let i = 0; i < 12 && !s.done; i++) {
      const { red, screen, dropX, delay } = s.fruit
      const x = red ? screen.x : dropX > 0.1 ? 0.25 : 0.75
      // Keep the basket under the selected branch until the fruit drops.
      await hit({ x, y: 0.71 }, 113, delay * 1000 + 450)
      await until(() => s.done || s.spot !== i, 143)
    }
    assert.equal(s.collected, s.goal)
  } else {
    for (let i = 0; i < s.count; i++) {
      if (id === 'panchavati')
        await hit(
          s.targets.find((t) => s.hud.detail.startsWith(t.material)),
          818,
        )
      else if (id === 'bharata' || id === 'trail')
        await hit(
          s.targets.find((t) => t.mark !== 'hooves'),
          1954,
        )
      else {
        await until(() => s.targets.some((t) => t.safe), 88)
        await hit(
          s.targets.find((t) => t.safe),
          1018,
        )
      }
    }
  }
}

async function flight(id) {
  switch (id) {
    case 'dasharatha':
      for (let i = 0; i < 4; i++) {
        await until(() => !s.floating && s.aligned, 93, 100)
        await hit('Space', 1564)
      }
      return
    case 'ganga':
    case 'guha':
    case 'valmiki':
    case 'sarayu':
      for (let i = 0; i < 22 && s.next; i++) await hit(s.next, (1000 * (s.next.d - s.distance + 0.38)) / s.speed)
      assert.equal(s.miss, 0)
      return
    case 'jatayu':
    case 'garuda':
      for (let i = 0; i < 4; i++) await hit('Space', id === 'jatayu' ? 1083 : 333, id === 'garuda' ? 820 : 0)
      return
    case 'jewels':
      await until(() => s.onTarget, 175, 60)
      return hit('Space', 1354)
    case 'surasa':
      for (let i = 0; i < 3; i++) await hit('Space', 460, s.releaseWindow.open * 1000 + 198)
      return
    case 'simhika':
    case 'burn':
      for (const mark of s.roofs ?? s.links) await hit(mark.screen, 1333)
      return
    case 'return':
    case 'pushpaka':
      for (let i = 0; i < 8; i++) {
        const x = s.next.x ?? (s.next.left + s.next.right) / 2
        const ms = (1000 * s.next.distance) / (id === 'return' ? 18.81 : 13.7)
        await hit({ x: 0.5 + x / (2.57 * s.hero.range), y: 0.66 }, ms + (i ? 122 : 690))
      }
      return
    case 'vibhishana':
      for (let i = 0; i < 7; i++) {
        const ms = ((s.next.distance + 8.472) * 1000) / 13.79 + (i ? 0 : 500)
        if (s.next.close) await hit('Space', 0, ms)
        else await step(ms)
      }
      return
    case 'mountain':
      return steer(() => {
        const aim = (s.ahead.lower + s.ahead.upper) / 2 + 0.567
        return !s.started || s.height + 0.566 * s.vy < aim ? 'Space' : ''
      }, 278)
    default:
      throw Error('Unknown flight ' + id)
  }
}

async function classic(id) {
  if (id === 'leap') {
    for (let i = 0; i < 16; i++) {
      await hit({ x: s.next.u, y: s.next.v }, 350)
      await until(() => s.passed > i, 240)
      assert.equal(s.score, i + 1)
    }
  } else if (id === 'setu') {
    const routes = [
      [6, 2, 8],
      [1, 2, 2, 7, 12, 14, 9],
      [5, 0, 6, 11, 11, 12, 7, 7, 8, 8, 4, 4, 4, 9, 9],
    ]
    for (const route of routes) {
      for (const index of route)
        await hit(
          s.stones.find((t) => t.i === index),
          540,
        )
      assert.equal(s.phase, 'crossing')
      const marked = s.stones.filter((t) => t.mark === 'राम').map((t) => t.i)
      assert.deepEqual(
        marked,
        [...s.linked].sort((a, b) => a - b),
      )
      await step(13300)
    }
  } else {
    assert.equal(id, 'bow')
    for (let i = 0; i < 210 && s.shell === 'play'; i++) {
      const t = s.targets[0]
      if (!t || s.arrows.length || !s.ready || s.view !== 'bow') await step(180)
      else await hit(t, 110, t.secondsLeft <= 1.62 ? 0 : 820)
    }
    assert.equal(s.stopped, 18)
    assert.equal(s.lives, 3)
  }
}

async function ready({ id, number, book, title }) {
  await page.locator('#loading').waitFor({ state: 'hidden' })
  await step()
  assert.equal(new URL(page.url()).hash, '#epic/' + id)
  assert.equal(s.shell, 'play')
  assert.equal(s.game, id)
  assert.deepEqual(s.episode, { level: number, book: book + 1, title, completed: number - 1 })
  assert(s.muted)
  await step(s.battle ? 710 : id === 'search' ? 0 : id === 'bow' ? 440 : 1780)
}

async function checkBooks() {
  await page.waitForSelector('#epic:not([hidden])')
  await step()
  assert.equal(s.mode, 'library')
  assert.equal(s.total, 70)
  assert.deepEqual(
    s.completed,
    episodes.map((e) => e.id),
  )
  assert.equal(await page.locator('#volumes .passed').count(), 7)
  assert.equal(await page.locator('#tally').textContent(), 'All levels complete')
}

try {
  assert.equal(episodes.length, 70)
  assert.equal(books.length, 7)
  await page.goto(base + '?test#adventures')
  await page.click('#audio')
  await page.click('#open-epic')
  await step()
  assert.equal(s.selected, 'birth')
  assert.deepEqual(s.completed, [])
  await page.click('#read')
  for (level of episodes) {
    const { id, book, number, title, outcome } = level
    const next = episodes[number]
    await ready(level)
    await frame(id, 'start')
    let attempts = 1
    inputs = 0
    // Check one real loss. The retry must stay on this level and preserve previous wins.
    if (id === 'parashurama') {
      await hit(
        s.targets.find((t) => t.label === 'Parashurama'),
        1950,
        220,
      )
      assert.equal(s.shell, 'lost')
      assert.equal(s.episode.completed, number - 1)
      assert.equal(await page.textContent('#primary'), 'Play again')
      await page.click('#primary')
      await ready(level)
      attempts++
    }
    const play = s.battle ? battle : s.trailId ? trail : s.encounter ? flight : s.modeName ? court : classic
    await play(id)
    if (s.shell === 'play') await step(6800)
    assert(inputs > 0)
    assert.equal(s.shell, 'won', id + ' · ' + s.dialog)
    await frame(id, 'won')
    assert.equal(s.episode.completed, number)
    assert.equal(await page.textContent('#chapter'), books[book].name + ' · ' + number + ' / 70')
    assert.equal(await page.textContent('#result'), title)
    assert.equal(await page.textContent('#description'), outcome)
    const button = await page.textContent('#primary')
    assert.equal(button, next ? 'Next · ' + next.title : 'Seven books')
    assert.equal(documents.length, 1)
    wins.push({ ...s.episode, id, inputs, button, attempts })
    console.log('PASS', number, id, button)
    if (next?.book !== book) await capture('book-' + (book + 1))
    await page.click('#primary')
  }
  await checkBooks()
  await page.reload()
  await checkBooks()
  assert.equal(documents.length, 2)
  await capture('after-reload')
  save({ refreshed: s.completed })
  console.log('Seven books, 69 Next buttons and 70 wins. All 70 survived a reload.')
} catch (error) {
  await capture('failure').catch(() => {})
  save({ failed: level?.id, message: String(error), state: s })
  console.error(
    'Failure at',
    level?.id,
    '· See',
    out + '/tour.json',
    '· Retry with node --experimental-strip-types tests/epic-tour.mjs',
  )
  throw error
} finally {
  await browser.close()
}
