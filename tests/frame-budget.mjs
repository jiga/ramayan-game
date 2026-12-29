import { FrameBudget, FrameRate } from '../src/frame-budget.ts'
import assert from 'node:assert/strict'

const b = new FrameBudget()
const rate = new FrameRate()
for (const hz of [60, 30, 120, 19]) {
  rate.clear()
  assert.equal(rate.fps, undefined)
  for (let i = 0; i < 480; i++) rate.add(400 + (i * 1000) / hz)
  assert(Math.abs(rate.fps - hz) < 1e-8)
}
rate.clear()
rate.add(15)
rate.add(300)
assert.equal(rate.fps, undefined)
function simulate(dt, count, photo = false) {
  let changes = 0
  for (let i = 0; i < count; i++) changes += +b.sample(dt, photo)
  return changes
}
assert.equal(simulate(1 / 60, 400), 0)
assert.equal(simulate(1 / 30, 400), 0)
b.clear()
b.sample(0.47)
assert.equal(simulate(1 / 60, 250), 0)
assert.equal(simulate(1 / 17, 150), 4)
assert.equal(b.scale, 0.48)
assert(b.sample(1 / 60, true))
assert.equal(b.scale, 1)
assert.equal(simulate(1 / 5, 50, true), 0)
assert(b.sample(1 / 60, false))
assert.equal(b.scale, 0.48)
assert.equal(simulate(1 / 60, 200), 1)
assert.equal(simulate(1 / 60, 2400), 3)
assert.equal(b.scale, 1)
b.clear()
let changes = 0
for (let i = 0; i < 900; i++) changes += +b.sample(b.scale === 1 ? 1 / 18 : 1 / 60)
assert(changes < 9)
console.log(
  'PASS stable 30 and 60 Hz, isolated stall, sustained load, full photo resolution, recovery and repeated pressure',
  changes,
)
