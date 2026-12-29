// Drive the game from its title with browser keys. The only test hook advances the simulation clock.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { route, regions } from '../src/rpg/routes.ts'
const base = process.env.BASE || pathToFileURL('dist/index.html').href
const offerings = process.argv.includes('--offerings')
const crossing = process.argv.includes('--crossing')
const out =
  process.env.SAVE || (crossing ? 'output/rpg/bank' : offerings ? 'output/rpg/offerings/check' : 'output/rpg/journey')
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--mute-audio'],
})
const width = Number(process.env.W || 1100),
  height = Number(process.env.H || 670)
const p = await browser.newPage({ offline: base.startsWith('file:'), viewport: { width, height } })
await p.routeWebSocket(/.*/, () => {})
p.setDefaultTimeout(85000)
const errors = [],
  log = []
p.on('pageerror', (e) => {
  console.log('Page error', e.message.slice(0, 530))
  errors.push(e.message.slice(0, 530))
})
p.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text().slice(0, 510))
    console.log('Console', errors.at(-1))
  }
})
let s,
  inputs = 0,
  region,
  mission = 0
const keys = new Set()
async function step(ms = 0) {
  s = await p.evaluate((ms) => {
    if (ms > 0) advanceTime(ms)
    return JSON.parse(render_game_to_text())
  }, ms)
  assert.deepEqual(errors, [])
  return s
}
async function ready(map) {
  await p.waitForFunction((map) => {
    const s = window.render_game_to_text && JSON.parse(render_game_to_text())
    return s && ((s.game === 'rpg' && (!map || s.region === map)) || s.mode === 'lost')
  }, map)
  await step(139)
  assert.equal(s.game, 'rpg')
}
const pos = () => ({ x: s.player.position[0], z: s.player.position[2] })
const distance = (point) => Math.hypot(point.x - pos().x, point.z - pos().z)
const at = ([x, , z]) => ({ x, z })
const spot = (id) => at(s.places.find((o) => o.id === id).at)
async function shot(name) {
  await p.screenshot({ path: out + '/' + region + '-' + name + '.jpg', quality: 91 })
  log.push({ name, inputs, region, mode: s.mode, state: s.player, quest: s.goal, save: s.save })
}
async function key(k, ms = 28) {
  inputs++
  await p.keyboard.press(k)
  await step(ms)
}
async function down(k) {
  if (keys.has(k)) return
  inputs++
  keys.add(k)
  await p.keyboard.down(k)
}
async function up(k) {
  keys.delete(k)
  await p.keyboard.up(k)
}
async function hit(k, dt, after = 45) {
  await down(k)
  await step(dt)
  await up(k)
  await step(after)
}
async function click(id) {
  inputs++
  await p.locator('[data-link="' + id + '"]').click()
  await step()
}
async function face(point) {
  const angle = Math.atan2(pos().x - point.x, pos().z - point.z)
  const error = angle - s.camera.yaw
  const change = Math.atan2(Math.sin(error), Math.cos(error))
  if (Math.abs(change) > 0.022)
    await hit(change > 0 ? 'ArrowLeft' : 'ArrowRight', (Math.abs(change) * 1000) / 2.81, 111)
}
async function bow(ms = 821) {
  await down('b')
  await step(ms)
  if (s.player.action === 'draw') {
    assert(s.player.draw > 0.87)
  }
  await up('b')
  await step(511)
}
async function fight(id) {
  const initial = s.foes.find((e) => e.id === id)
  const foe = () => s.foes.find((e) => e.id === id)
  if (!initial?.hp) return
  if (s.player.locked && s.player.locked !== id) await key('q')
  if (!s.player.locked) {
    await face(at(initial.position))
    await key('q', 287)
  }
  console.log('Fight', id, initial.kind, initial.distance, 'm', s.player.locked || 'free')
  if (id === 'boss' || id === 'prince') await shot('duel-' + id)
  let lastHp = initial.hp,
    noDamage = 0
  for (let i = 0; i < 40 && foe()?.hp; i++) {
    if (s.player.hp <= 0) throw Error('Player fell against ' + id)
    if (s.player.hp < 0.32 * s.player.maxHp && s.player.flasks && s.player.action === 'move') {
      await key('r', 1159)
      continue
    }
    if (s.player.action === 'hurt' || s.player.action === 'roll') await step(481)
    if (s.player.stamina < 25) await step(1161)
    if (!s.player.locked) {
      await face(at(foe().position))
      await key('q', 181)
    }
    if (foe().distance < 2.23) {
      await key('k', 1124)
    } else await bow()
    const remaining = foe()?.hp ?? 0
    if (remaining === lastHp) noDamage++
    else noDamage = 0
    if (noDamage === 2) await hit('w', 504, 130)
    else if (noDamage === 4) await hit('d', 663, 142)
    else if (noDamage > 7) throw Error('No damage against ' + id)
    lastHp = remaining
  }
  assert(!foe()?.hp, id)
  if (s.player.locked) await key('q', 84)
  await step(481)
  if (id === 'boss' || id === 'prince') await shot('fallen-' + id)
}
async function go(point, range = 0.99, avoid = false) {
  const from = pos()
  for (let i = 0; i < 30 && distance(point) > range; i++) {
    if (s.mode !== 'play' || s.player.hp <= 0) throw Error('Cannot move, ' + s.mode + ' ' + s.player.hp)
    const target = s.foes.filter((f) => f.hp && f.active && f.distance < 24).sort((x, y) => x.distance - y.distance)[0]
    if (!avoid && target) {
      await fight(target.id)
      continue
    }
    if (s.player.locked) await key('q', 57)
    if (!['move', 'guard'].includes(s.player.action)) await step(587)
    const guide =
      s.goal.via && Math.hypot(point.x - s.goal.at[0], point.z - s.goal.at[2]) < 0.01 ? at(s.goal.via) : point
    await face(guide)
    const leg = distance(guide)
    const sprint = leg > 4.6
    if (sprint) await down('Shift')
    await hit('w', Math.max(69, Math.min(1625, ((leg - 0.512 * range + 0.228) * 1000) / (sprint ? 6.7 : 3.75))), 220)
    if (sprint) await up('Shift')
    if (distance(point) > range && distance(guide) > leg - 0.18) {
      await hit(i % 3 === 0 ? 'a' : 'd', 431, 128)
    }
  }
  assert(distance(point) <= range, 'stopped ' + JSON.stringify({ from, point, range, player: pos(), goal: s.goal }))
}
async function interact(place) {
  await go(place, 2.04)
  if (s.player.action !== 'move') await step(614)
  const foe = s.foes.find((f) => f.hp && f.active)
  if (foe) await fight(foe.id)
  if (distance(place) > 2.48) await go(place, 1.94)
  assert(s.available, 'no interaction at ' + JSON.stringify([place, pos()]))
  const object = s.available.id
  if (['pada', 'throne', 'jewel'].includes(object)) {
    await face(place)
    await hit('ArrowLeft', 203, 172)
    await shot('offer-' + object)
  }
  await key('e', 190)
  if (object === 'throne') {
    await step(487)
    await shot('royal-seat')
  }
}
async function rest() {
  if (!s.available || s.available.action !== 'Rest at the shrine') await go(spot('rest'), 2.16)
  await key('e', 860)
  assert.equal(s.mode, 'rest')
  const rank = s.save.rank
  if (s.save.merit >= s.save.cost) {
    await click('skills')
    if (region === 'hermitage') await shot('upgrade')
    const stat = rank % 3 === 0 ? 'vitality' : 'strength'
    await click('upgrade/' + stat)
    assert.equal(s.save.rank, rank + 1)
    await key('Escape')
  }
  await click('recover')
  assert.equal(s.player.hp, s.player.maxHp)
  console.log('Rest', s.save.rank, s.save.merit, 'merit')
}
async function task() {
  const id = s.goal.id
  const q = at(s.goal.at)
  if (id === 'home') {
    await shot('last-turn')
    assert(
      s.goal.via && s.goal.via[2] < s.player.position[2] && Math.abs(s.goal.via[0]) < 1,
      'Follow the central gateway',
    )
  }
  console.log('Goal', id, s.goal.title, Math.round(distance(q)) + 'm')
  if (['seal', 'web', 'tower'].includes(id)) {
    await go(q, 12.2)
    const enemy = s.foes.find((e) => e.hp && e.active)
    if (enemy) await fight(enemy.id)
    if (s.player.locked) await key('q')
    await face(q)
    await bow()
    if (s.goal.id === id) {
      await go(q, 4.72)
      await face(q)
      await bow()
    }
  } else if (id === 'sal') {
    await go(q, 0.426)
    await key('e', 385)
    await shot('before-sal')
    await bow()
  } else if (id === 'prince') {
    await go(q, 10)
    await fight('prince')
  } else await interact(q)
  assert.notEqual(s.goal.id, id, 'task ' + id)
  mission++
}
async function journey(r) {
  region = r
  const road = route(r)
  await ready(r)
  await step(420)
  await shot('start')
  if (r === 'hermitage') {
    await go(spot('ally'), 1.93)
    await key('e', 802)
    assert.equal(s.mode, 'guide')
    await shot('sage')
    await click('resume')
    await step(180)
    await key('Tab')
    await shot('journal')
    await key('Escape')
  }
  if (r === 'sarayu') {
    while (s.goal.id !== 'forward') await task()
  } else {
    await go(road.arch, 2)
    if (r === 'ayodhya') {
      // Leave the royal avenue through the gate before the turn towards Bharata.
      await go(road.layout.paths[1][0], 1.1)
      await task()
      await go(road.fork, 3.05)
      await go(road.altar, 3.02)
    } else {
      if (r === 'kishkindha') await go(road.approach, 3)
      await task()
      if (r === 'hermitage') await go(road.fork, 2)
      if (r === 'shore') await go(road.cave, 3.44)
      if (r !== 'kishkindha' && r !== 'lanka') await task()
    }
    if (r === 'dandaka' || r === 'hermitage') await go(road.altar, 3.51)
    await go(road.rest, 1.84)
    await rest()
    if (r === 'hermitage') {
      const snapshot = s.save
      await p.reload()
      await ready(r)
      assert.deepEqual(s.save, snapshot)
      assert(distance(road.rest) < 0.21)
      console.log('Checkpoint restored')
    }
    if (r === 'lanka' || r === 'kishkindha' || r === 'ayodhya') await task()
    else await go(road.court, 3)
    await go(road.road[road.road.indexOf(road.gate) - 1], 1.24)
    await go(road.gate, 1.27)
    await go(road.road[road.road.indexOf(road.gate) + 1], 1.36)
    if (s.goal.id === 'boss') {
      await go(at(s.goal.at), 17.5)
      await fight('boss')
    }
    if (r === 'shore') {
      await go({ x: 0, z: -170 }, 0.6)
      for (let i = 0; i < 7; i++) {
        const stone = () => s.stones[i]
        for (let j = 0; j < 4 && !stone().mark; j++) {
          assert.equal(s.available?.id, 'stone')
          await key('e', 638)
        }
        assert.equal(stone().mark, 'राम')
        if (i === 2 || i === 6) await shot('bridge-' + i)
        await go(stone(), 0.294)
        assert(Math.abs(s.player.position[1] - stone().y) < 0.09)
      }
    }
  }
  await interact(road.end)
  assert.equal(s.mode, r === 'sarayu' ? 'ending' : 'pass')
  await step(923)
  await shot('complete')
  console.log('PASS', r, s.save.rank, s.player.hp, inputs)
  if (s.mode === 'pass') await click('onward')
}
// The camp record unlocks travel. All gifts, enemies, upgrades and merit start untouched.
async function sidePaths(r, i) {
  region = r
  const road = route(r)
  await ready(r)
  assert(distance(road.camp) < 0.21)
  const capacity = 3 + Math.floor(i / 2)
  assert.equal(s.player.flasks, capacity)
  async function map(remaining) {
    await key('Tab')
    assert.equal(s.mode, 'journal')
    assert.equal(await p.locator('.realm-chart circle').count(), remaining + 2)
    await key('Escape')
  }
  async function collect(id) {
    const point = spot(id)
    await go(point, 2.27)
    for (const enemy of s.foes.filter((f) => f.hp && f.active)) await fight(enemy.id)
    if (distance(point) > 2.3) await go(point, 2.27)
    await face(point)
    // Look past Rama's right shoulder at the offering.
    await hit('ArrowLeft', 330, 131)
    assert.equal(s.available?.id, id)
    assert(!s.save.done.includes(r + '/' + id))
    const { merit } = s.save
    const { flasks } = s.player
    await shot(id)
    await key('e', 330)
    assert.equal(s.save.merit, merit + 44)
    assert(s.save.done.includes(r + '/' + id))
    assert.notEqual(s.available?.id, id)
    const gain = Number(id === 'spring' && i % 2 === 1)
    assert.equal(s.player.flasks, flasks + gain)
    assert.equal(await p.locator('.flasks span').textContent(), String(s.player.flasks))
    assert.equal(await p.locator('.merit span').textContent(), String(merit + 44))
    if (gain) assert.match(await p.locator('.event-label').textContent(), /\+1 flask/)
    console.log('Gift', r, id, s.save.merit, 'merit, flasks', flasks, 'to', s.player.flasks)
    if (id === 'spring') await shot('spring-collected')
    await key('e')
    assert.equal(s.save.merit, merit + 44)
    assert.equal(s.player.flasks, flasks + gain)
    mission++
  }
  await map(3)
  // The journal defines the turn points. Walk both branches from their shared junction.
  const branch = (end) => {
    const path = road.layout.paths.find((path) => path.includes(end) && path[0] !== end)
    const join = road.road.indexOf(path[0])
    assert(join >= 0)
    return [...road.road.slice(1, join), ...path.slice(0, path.indexOf(end))]
  }
  const left = branch(road.cave),
    right = branch(road.overlook)
  const common = left.filter((pt, k) => pt === right[k]).length
  for (const pt of left) await go(pt, pt === road.west ? 2 : 1.4)
  await collect('spring')
  for (const pt of left.slice(Math.max(0, common - 1)).reverse()) await go(pt, pt === road.west ? 2 : 1.4)
  for (const pt of right.slice(common)) await go(pt, 1.4)
  await collect('treasure')
  await go(road.east, 2)
  await collect('secret')
  await map(0)
  await go(road.court, 2)
  await go(road.rest, 1.7)
  await interact(spot('rest'))
  assert.equal(s.mode, 'rest')
  await shot('gifts')
  if (i < regions.length - 1) {
    await click('travel')
    await click('travel/' + regions[i + 1])
  }
}
// Start at the wayside shrine with the guardian defeated. Leave every stone unturned.
async function crossShore() {
  region = 'shore'
  const road = route(region)
  async function beach() {
    await ready(region)
    await go(road.court, 1.7)
    await go(road.gate, 1.15)
    await go(road.arena, 0.36)
    await face({ x: 0, z: -178 })
    assert(Math.abs(pos().x) < 0.42)
  }
  await beach()
  await down('w')
  await step(2334)
  await step(((-169.38 - pos().z) * -1000) / 3.75)
  await shot('before-jump')
  await key('c', 1091)
  await up('w')
  await step(180)
  await shot('after-jump')
  const landing = pos().z
  console.log('Jump', s.player.position)
  await hit('s', 1525, 300)
  assert(pos().z > landing + 3, 'Walk out after the jump')
  await down('w')
  await step(2826)
  const edge = pos().z
  const footfalls = s.player.footfalls
  await step(1300)
  await up('w')
  assert(Math.abs(pos().z - edge) < 0.008 && s.player.footfalls === footfalls)
  assert(Math.hypot(s.player.velocity[0], s.player.velocity[2]) < 0.05)
  await hit('s', 430, 740)
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < 4 && !s.stones[i].mark; j++) {
      assert.equal(s.available?.id, 'stone')
      await key('e', 677)
    }
    assert.equal(s.stones[i].mark, 'राम')
    await step(1534)
    await face(s.stones[i])
    const metres = distance(s.stones[i])
    await hit('w', (1000 * (metres + 0.104)) / 3.75, 345)
    console.log('Waited at stone', i + 1, s.player.position)
    assert(distance(s.stones[i]) < 0.435)
  }
  await shot('all-stones')
  await p.reload()
  await beach()
  assert(s.stones.every((stone) => stone.mark === 'राम'))
  await go({ x: 0, z: -169 }, 0.25)
  await face({ x: 0, z: -185 })
  for (const key of ['w', 's']) {
    await down(key)
    await step(446)
    const start = pos().z
    for (let j = 0; j < 39; j++) {
      await step(100)
      assert(Math.abs(s.player.velocity[2]) > 3.67, 'Blocked on a seam at ' + JSON.stringify(pos()))
    }
    await up(key)
    await step(400)
    console.log('Reload, straight', key, start, 'to', pos())
    assert(Math.abs(pos().z - start) > 14.5)
    await shot('straight-' + key)
  }
}
try {
  if (crossing)
    await p.addInitScript(
      (done) => {
        const key = 'ramayan.pilgrimage.v1'
        if (!localStorage.getItem(key))
          localStorage.setItem(key, JSON.stringify({ done, region: 'shore', shrine: 'rest', started: true }))
      },
      [
        ...regions.slice(0, 4).map((r) => r + '/crossed'),
        'shore/jewel',
        'shore/beacon',
        'shore/boss',
        'shore/checkpoint',
      ],
    )
  if (offerings)
    await p.addInitScript(
      (maps) => {
        const key = 'ramayan.pilgrimage.v1'
        if (!localStorage.getItem(key))
          localStorage.setItem(key, JSON.stringify({ done: maps.map((m) => m + '/crossed') }))
      },
      regions.slice(0, -1),
    )
  await p.goto(base + '?test#rpg')
  await ready()
  await p.click('#audio')
  if (crossing) await crossShore()
  else if (offerings) {
    for (const [i, r] of regions.entries()) await sidePaths(r, i)
    const snapshot = s.save
    await p.reload()
    await ready(regions.at(-1))
    assert.deepEqual(s.save, snapshot)
    assert.equal(s.save.done.filter((id) => /\/(spring|treasure|secret)$/.test(id)).length, 21)
    assert.equal(s.player.flasks, 6)
    assert.equal(mission, 21)
    console.log('All gifts persisted.', mission, 'gifts and', inputs, 'inputs')
  } else {
    for (const r of regions) await journey(r)
    assert.equal(s.save.done.filter((id) => id.endsWith('/crossed')).length, 7)
    console.log('All regions complete.', mission, 'goals and', inputs, 'inputs')
  }
} catch (e) {
  console.log('FAIL', region, e.message.slice(0, 349))
  await shot('failure').catch(() => {})
  console.log(JSON.stringify(s).slice(0, 1775))
  throw e
} finally {
  writeFileSync(out + '/states.json', JSON.stringify({ inputs, errors, log }, null, 2))
  await browser.close()
}
