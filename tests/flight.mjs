// Exercise the pilot without a camera, audio device or GPU.
import assert from 'node:assert/strict'
import { Flight, course, finishLine, mountainRise, seaLevel } from '../src/leap/flight.ts'
const step = 1 / 120
function simulate(pilot, n) {
  for (let i = 0; i < n; i++) pilot.step(step)
}
const ocean = () => -100
const events = []
const pilot = new Flight(ocean, (name) => events.push(name))
assert.equal(pilot.distance, 0)
simulate(pilot, 120)
assert.equal(pilot.distance, 0)
pilot.active = true
pilot.setTarget(5.5, 10)
simulate(pilot, 1)
assert(pilot.x > 0 && pilot.x < 0.02)
simulate(pilot, 46)
const vx = pilot.vx,
  x = pilot.x
pilot.setTarget(-5.5, 5)
simulate(pilot, 1)
assert(pilot.x > x && pilot.vx > 0 && pilot.vx < vx)
simulate(pilot, 118)
assert(pilot.x < 0)
function start() {
  const p = new Flight(ocean, () => {})
  p.active = true
  simulate(p, 500)
  return p
}
const dive = start(),
  climb = start()
dive.setTarget(-3, 1.1)
climb.setTarget(-3, 16)
simulate(dive, 70)
simulate(climb, 70)
assert(dive.speed > climb.speed)
console.log('Airspeed in m/s at matching time', { dive: dive.speed, climb: climb.speed })
let minGap = Infinity
for (let i = 0; i < 2000; i++) {
  dive.step(step)
  minGap = Math.min(minGap, dive.y - seaLevel(dive.x, dive.distance, dive.clock))
}
assert(minGap > 1.05999)
assert.equal(mountainRise(0), 0)
assert.equal(mountainRise(343), 1)
for (const hits of [0, 9, 10, 16]) {
  const events = []
  const p = new Flight(ocean, (event) => events.push(event))
  p.active = true
  while (!p.ended && p.clock < 60) {
    if (p.gate) {
      if (p.next < hits) p.setTarget(p.gate.x, p.gate.y)
      else p.setTarget(13, 21)
    }
    p.step(step)
  }
  assert.equal(p.score, hits)
  assert.equal(p.next, course.length)
  assert.equal(events.filter((e) => e === 'gate').length, hits)
  assert.equal(events.at(-1), 'arrival')
  assert.equal(p.distance, finishLine)
  console.log('Intended hits', hits, 'score', p.score, 'time', p.elapsed.toFixed(3))
}
let seed = 730
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
let contacts = 0
for (let i = 0; i < 60; i++) {
  const p = new Flight(
    (x, d, rise) => (d > 330 && d < 350 && Math.abs(x) < 10 ? 15 * rise : -100),
    () => {},
  )
  p.active = true
  for (let n = 0; !p.ended && n < 7600; n++) {
    if (n % 144 === 0) p.setTarget(50 * (random() - 0.5), random() * 36 - 6)
    p.step(step)
    assert(Number.isFinite(p.y) && Math.abs(p.bank) <= 1 && p.speed >= 0 && p.speed <= 47)
    assert(p.y >= p.water + 1.06 - 1e-5)
    assert(p.score <= p.next)
  }
  assert(p.ended)
  contacts += p.touches
}
assert(contacts > 0)
console.log('60 seeded input sequences reached Lanka. Rock contacts', contacts, 'water gap', minGap)
