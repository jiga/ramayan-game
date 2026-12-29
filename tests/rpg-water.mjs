import assert from 'node:assert/strict'
import { field } from '../src/rpg/terrain/ground.ts'
import { route } from '../src/rpg/routes.ts'
import { body, Space, v, damp, jumpSpeed } from '../src/rpg/physics.ts'

const terrain = field(route('shore').layout)
const space = new Space({ ...terrain, solids: [] })
const dt = 1 / 120
const start = (x, z) => body({ x, z }, terrain.floor(x, z), 1.826, 0.328)
function walk(actor, velocity) {
  const u = actor.velocity
  u.z = damp(u.z, velocity, actor.grounded ? 11.6 : 3.46, dt)
  space.advance(actor, dt)
}
let stranded = 0,
  attempts = 0,
  submerged = 0
for (const bank of [-1, 1])
  for (const x of [-1, 0, 1])
    for (let i = -16; i <= 16; i++) {
      const actor = start(x, -178 + bank * (8.62 + i * 0.02))
      actor.velocity.z = -bank * 3.75
      for (let j = 0; j < 180; j++) {
        if (j === 12) {
          actor.velocity.y = jumpSpeed
          actor.grounded = false
        }
        walk(actor, -bank * 4.17)
        if (j >= 12 && actor.grounded) break
      }
      attempts++
      if (actor.p.y < terrain.water - 0.43) submerged++
      const edge = actor.p.z
      for (let j = 0; j < 240; j++) walk(actor, bank * 3.75)
      if ((actor.p.z - edge) * bank < 2) stranded++
    }
const actor = start(0, -170)
for (let j = 0; j < 230; j++) walk(actor, -3.75)
const z = actor.p.z
for (let j = 0; j < 240; j++) walk(actor, -3.75)
const drift = Math.abs(actor.p.z - z)
const speed = Math.abs(actor.velocity.z)
const contact = space.ray(v(0, 0.01, -177), v(0, -0.09, -177))
function approach(floor) {
  const trial = new Space({ floor, water: -2, solids: [] })
  const h = body({ x: 0, z: 0.72 }, 0, 1.826, 0.328)
  for (let i = 0; i < 90; i++) {
    h.velocity.z = -3.75
    trial.advance(h, dt)
  }
  return h.p.z
}
const steps = approach((_x, z) => (z >= 0 ? 0 : 0.096))
const ramp = approach((_x, z) => Math.max(0, -1.3 * z))
const wall = approach((_x, z) => (z >= 0 ? 0 : 0.42))
const thin = approach((_x, z) => (z < 0 && z > -0.13 ? 0.12 : 0))
console.log({ attempts, submerged, stranded, drift, speed, contact, steps, ramp, wall, thin })
assert(submerged > 0)
assert.equal(stranded, 0)
assert(drift < 0.001 && speed < 0.001)
assert(Math.abs(contact - 0.1) < 1e-9)
assert.equal(space.ray(v(0, 0.4, -177), v(0, 0.1, -177)), 1)
assert(steps < -1.9)
assert(wall >= 0 && ramp > -0.035 && thin >= 0)
const edge = v(86, 0, 24),
  speedOut = v(2, 0, 4)
space.slide(edge, 0.328, 1.826, speedOut)
assert.equal(speedOut.length(), 0)
