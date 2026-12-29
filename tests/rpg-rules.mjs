import assert from 'node:assert/strict'
import { body, cylinder, edgeContact, Space, v, separate, gravity, jumpSpeed } from '../src/rpg/physics.ts'
import { journey, upgrades } from '../src/rpg/save.ts'
import { regions, route } from '../src/rpg/routes.ts'
import { chapters, encounters } from '../src/rpg/campaign.ts'
const offers = journey()
assert(offers.finish('gift', 32000))
assert.deepEqual(upgrades.map(offers.preview), ['120 → 142', '100% → 114%', '108 → 121'])
for (const id of upgrades) {
  for (let n = 0; n < 12; n++) {
    const before = offers.preview(id)
    assert(offers.upgrade(id))
    const after = { vitality: offers.hp, strength: Math.round(100 * offers.damage) + '%', focus: offers.stamina }[id]
    assert.equal(before.split(' → ')[1], String(after))
  }
  assert(offers.preview(id).includes('Max'))
  assert(!offers.upgrade(id))
}
let stored = null
const store = {
  getItem: () => stored,
  setItem: (_, x) => {
    stored = x
  },
}
const j = journey(store)
assert(!j.travel('lanka'))
assert(!j.upgrade('strength'))
for (const r of regions) {
  assert(j.travel(r))
  const plan = route(r)
  for (const goal of chapters[r].tasks) assert(plan[goal.site])
  assert.equal(encounters(r).filter((e) => e.boss).length, Number(!!chapters[r].foe))
  assert(j.finish('spring', 48))
  assert(!j.finish('spring', 48))
  j.finish('crossed', 85)
  for (const stat of upgrades) {
    const balance = j.merit,
      price = j.cost()
    const can = balance >= price
    assert.equal(j.upgrade(stat), can)
    assert.equal(j.merit, can ? balance - price : balance)
  }
  assert.deepEqual(journey(store).state(), j.state())
}
assert(j.complete)
assert.equal(j.flasks, 6)
const solid = { x: 0, z: 0, r: 0.68, bottom: 0, top: 3 }
const field = new Space({ floor: () => 0, water: -2, solids: [solid] })
assert.equal(field.ray(v(0, 1, 2), v(0, 1, -2), 0.12), 0.3)
assert.equal(field.ray(v(0, 4, 2), v(0, 4, -2), 0.12), 1)
const porch = new Space({ floor: () => 0, water: -1, solids: [] })
porch.box(v(4, 0, -35), 3.44, 3.68, 4.3)
assert(Math.abs(porch.ray(v(2.39, 1, -32), v(2.39, 1, -37)) - 0.232) < 1e-7)
assert.equal(porch.ray(v(2.01, 1, -32), v(2.01, 1, -37), 0.21), 1)
assert.equal(porch.ray(v(4, 6, -35), v(4, 5, -35)), 1)
assert.equal(porch.ray(v(4, 1, -35), v(4, 1, -31)), 0)
const corner = v(2.18, 0, -33.06)
porch.slide(corner, 0.33, 1.826)
assert(Math.abs(corner.distanceTo(v(2.28, 0, -33.16)) - 0.3301) < 1e-6)
const inside = v(4, 0, -35)
porch.slide(inside, 0.33, 1.826)
assert(inside.x > 6.049 && inside.x < 6.052)
assert.equal(cylinder(v(0, 3, 0), v(0, 1, 0), v(), 0.5, 0.25, 2), 0.5)
const a = body({ x: 0, z: 4 }, 0, 1.8, 0.33)
for (let i = 0; i < 120; i++) {
  a.velocity.z = -7
  field.advance(a, 1 / 120)
}
assert(a.p.z >= 1.01 && a.p.z < 1.011)
assert.equal(gravity, 9.81)
a.velocity.set(0, jumpSpeed, 0)
a.grounded = false
let peak = 0,
  t = 0
while (!a.grounded && t < 180) {
  field.advance(a, 1 / 120)
  peak = Math.max(peak, a.p.y)
  t++
}
assert(Math.abs(peak - jumpSpeed ** 2 / (2 * gravity)) < 0.0003)
assert(Math.abs(peak - 0.6) < 0.001)
assert(t === 84 && a.p.y === 0)
const b = body(a.p, 0, 1.8, 0.45)
separate(a, b)
assert(Math.abs(a.p.distanceTo(b.p) - 0.78) < 1e-7)
assert(edgeContact(v(-1, 1, -1), v(1, 1, -1), v(-1, 1, 2), v(1, 1, 2), a, 0.03))
assert(!edgeContact(v(-1, 3, -1), v(1, 3, -1), v(-1, 3, 2), v(1, 3, 2), a, 0.03))
console.log(
  'Seven routes, one-time rewards, upgrades and save restoration passed. Jump peak',
  peak,
  'm after',
  t,
  'steps in flight. Wall, camera, separation and swept weapon tests passed.',
)
stored = null
const other = journey(store),
  stale = journey(store)
other.travel('hermitage')
other.finish('boss', 117)
assert(other.upgrade('focus'))
other.finish('crossed')
assert(other.travel('ayodhya'))
assert(stale.changed())
assert(!stale.travel('hermitage'))
assert(!stale.finish('watch'))
assert(!stale.upgrade('strength'))
stale.reload()
assert.deepEqual(stale.state(), other.state())
stored = '{not JSON'
const clean = journey(store)
assert(clean.persistent)
assert(clean.travel('hermitage'))
assert(JSON.parse(stored).started)
const blocked = journey({
  getItem() {
    throw Error('blocked')
  },
  setItem() {
    throw Error('blocked')
  },
})
assert(!blocked.persistent)
blocked.finish('votive', 48)
assert(blocked.upgrade('focus'))
assert.equal(blocked.merit, 20)
console.log('Prior tab cannot overwrite a newer save. Damaged JSON and session-only storage passed.')
