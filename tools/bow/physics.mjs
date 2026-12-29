// Run with node --experimental-strip-types tools/bow/physics.mjs
import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import {
  Volley,
  arrowAt,
  strokeTime,
  arrowLength,
  contact,
  drawLength,
  brace,
  flight,
  incoming,
  launchSpeed,
  mass,
  releaseEnergy,
  shoot,
  solution,
} from '../../src/bow/physics.ts'

const near = (a, b, eps = 1e-7) => assert(Math.abs(a - b) < eps, a + ' versus ' + b)
const origin = new V(0.098, -0.104, -0.221)
const sample = flight(new V(), new V(0, 0, -20), 0, 1)
near(sample.position.y, -4.905)
near(sample.position.z, -20)
near(sample.velocity.y, -9.81)
const decay = flight(new V(), new V(0, 0, -20), 0.088, 1)
assert(decay.velocity.z > -20)
assert(decay.position.z > -20)
for (let i = 0; i <= 100; i++) near(0.5 * mass * launchSpeed(i / 100) ** 2, releaseEnergy(i / 100))

const loaded = shoot(1, origin, new V(0, 0, -1), 1)
near(arrowAt(loaded, 0).velocity.length(), 0)
near(arrowAt(loaded, strokeTime).velocity.length(), launchSpeed(1))
near(arrowAt(loaded, strokeTime * 0.5).velocity.length(), Math.SQRT1_2 * launchSpeed(1))
near(drawLength(0), 0.59)
near(drawLength(1), 0.815)
near(arrowAt(loaded, strokeTime).position.distanceTo(origin), drawLength(1) - brace)

// A moving target crosses the arrow path between two frames. The stationary and grazing cases must also work.
near(contact(new V(-5, 0, 0), new V(5, 0, 0), new V(0, -5, 0), new V(0, 5, 0), 1), 0.5 - Math.SQRT1_2 / 10)
near(contact(new V(-4, 1, 0), new V(4, 1, 0), new V(), new V(), 1), 0.5)
assert.equal(contact(new V(-4, 1.001, 0), new V(4, 1.001, 0), new V(), new V(), 1), Infinity)
assert.equal(contact(new V(), new V(), new V(), new V(), 1), 0)
near(contact(new V(5, 0, 0), new V(5, 0, 0), new V(), new V(), 1, 5), 0.8)

function attempt(charge, hz, lateral = 0, wall = Infinity) {
  const world = new Volley()
  const shotTime = 0.81
  const ball = incoming(1, -17, 3.24, 0.86 + shotTime)
  const next = incoming(2, 17, 3.05, 0.42 + shotTime)
  const far = incoming(3, -18, 3.16, 0.05)
  world.balls.push(ball, next, far)
  const guidance = solution(origin, ball, charge)
  const direction = guidance.direction
    .clone()
    .add(new V(lateral, 0, 0))
    .normalize()
  const arrow = shoot(1, origin.clone().addScaledVector(direction, arrowLength), direction, charge)
  world.arrows.push(arrow)
  const hits = []
  for (let i = 0; i < hz * 3.5; i++) {
    hits.push(
      ...world.update(1 / hz, (a, b) =>
        a.z > -wall && b.z <= -wall ? { surface: 'stone', fraction: (a.z + wall) / (a.z - b.z) } : undefined,
      ),
    )
  }
  return hits
}

// Perturb the target after launch. The arrow must continue on its own trajectory and miss.
const sidestep = new Volley()
const dodging = incoming(3, -16, 3.06, 0.68)
const aimed = solution(origin, dodging, 1)
const original = shoot(1, origin.clone().addScaledVector(aimed.direction, arrowLength), aimed.direction, 1)
sidestep.balls.push(dodging)
sidestep.arrows.push(original)
sidestep.update(1 / 120)
dodging.velocity.x += 14
for (let i = 1; i < 120; i++) sidestep.update(1 / 120)
assert.equal(original.hits, 0)
near(original.position.distanceTo(arrowAt(original, 1).position), 0)

// Three adjacent targets can fall to one charge. A fourth survives even inside the front.
const clustered = new Volley()
for (let i = 0; i < 4; i++) clustered.balls.push(incoming(i + 1, -8 + i * 6, 3.12, 1.1))
const central = solution(origin, clustered.balls[1], 1)
const arrow = shoot(1, origin.clone().addScaledVector(central.direction, arrowLength), central.direction, 1)
clustered.arrows.push(arrow)
for (let i = 0; i < 166; i++) clustered.update(1 / 120)
assert.equal(arrow.hits, 3)
assert.equal(clustered.balls.length, 1)

const charged = attempt(1, 120)
const weak = attempt(0, 120)
const names = (events) => events.map((e) => e.kind)
assert.deepEqual(names(charged), ['strike', 'chain', 'shield'])
assert.deepEqual(names(weak), ['strike', 'shield', 'shield'])
assert(charged[0].time < weak[0].time)
assert(charged[1].time > charged[0].time)
assert.equal(charged[2].target.id, 3)
assert.equal(attempt(1, 120, 0.12).filter((e) => e.kind === 'strike').length, 0)
assert.deepEqual(names(attempt(1, 120, 0, 8)), ['stone', 'shield', 'shield', 'shield'])
for (const hz of [24, 30, 60, 90, 144, 240, 1000]) {
  const result = attempt(1, hz)
  assert.deepEqual(names(result), names(charged))
  near(result[0].time, charged[0].time, 0.0003)
  near(result[1].time, charged[1].time, 0.0003)
}

// Cross each moving sphere early, midway and late. Vary charge, lane, age and step size.
let solved = 0
for (let j = 0; j < 160; j++) {
  const world = new Volley(),
    power = (j % 11) / 10
  const ball = incoming(j + 1, Math.sin(j) * 23, 2.95 + (j % 7) * 0.045, 0.02 + (j % 13) * 0.192)
  const plan = solution(origin, ball, power)
  assert(plan)
  const head = origin.clone().addScaledVector(plan.direction, arrowLength)
  world.balls.push(ball)
  world.arrows.push(shoot(j, head, plan.direction, power))
  let hit
  while (world.time < 2 && !hit) [hit] = world.update(1 / [30, 60, 120, 144][j % 4])
  assert.equal(hit?.kind, 'strike')
  assert(hit.time < plan.seconds)
  solved++
}
console.log(
  JSON.stringify(
    {
      weak: { speed: launchSpeed(0), energy: releaseEnergy(0), seconds: weak[0].time },
      charged: {
        speed: launchSpeed(1),
        energy: releaseEnergy(1),
        seconds: charged[0].time,
        chainSeconds: charged[1].time,
      },
      clusterHits: arrow.hits,
      strokeTime,
      gravityAfterOneSecond: sample.position.y,
      interceptionCases: solved,
      result: 'PASS',
    },
    null,
    2,
  ),
)
