import * as T from 'three'
import { DECK, PI, PITCH, smooth, v } from './materials'
import { step, type Visit } from './puzzle'
import { surfaceAt } from './support'
import { quarter } from './dynamics'
import type { Stone } from './slabs'

const up = v(0, 1, 0)
const clamp = T.MathUtils.clamp

export type Landing = { point: T.Vector3; normal: T.Vector3; forward: T.Vector3; stone?: Stone }
export type Plant = { position: T.Vector3; rotation: T.Quaternion; contact?: Landing }
export type Gait = {
  position: T.Vector3
  yaw: number
  phase: number
  speed: number
  bank: number
  acceleration: number
  feet: [Plant, Plant]
}

// Intersect the triangles that the player sees, in stone-local coordinates.
// The hit stays attached to the same vertex neighborhood while the stone pitches and sinks.
function landing(stone: Stone | undefined, at: T.Vector3, forward: T.Vector3, sole: T.Vector3[]): Landing {
  const point = at.clone()
  if (!stone) {
    point.y = DECK - 0.008
    return { point, normal: up, forward }
  }
  point.x -= stone.x
  point.z -= stone.z
  point.applyAxisAngle(up, stone.rotation * quarter)
  const g = stone.tile.geometry
  const h = (dx: number, dz: number) => surfaceAt(g, point.x + dx, point.z + dz)
  const normal = v(h(-0.036, 0) - h(0.036, 0), 0.072, h(0, -0.036) - h(0, 0.036)).normalize()
  const tangent = forward.clone().applyAxisAngle(up, stone.rotation * quarter)
  const right = normal.clone().cross(tangent).normalize()
  tangent.crossVectors(right, normal).normalize()
  const basis = new T.Matrix4().makeBasis(right, normal, tangent)
  const delta = v(0, 0, 0)
  point.y = -Infinity
  for (const p of sole) {
    delta.copy(p).applyMatrix4(basis)
    point.y = Math.max(point.y, h(delta.x, delta.z) - delta.y)
  }
  if (!Number.isFinite(point.y)) throw new Error('A planned footstep missed its stone.')
  return { point, normal, forward: tangent, stone }
}

function worldPose(target: Landing) {
  const { stone, point, forward } = target
  const position = point.clone(),
    normal = target.normal.clone(),
    tangent = forward.clone()
  if (stone) {
    const { quaternion, position: offset } = stone.tile
    position.applyQuaternion(quaternion).add(offset)
    normal.applyQuaternion(quaternion)
    tangent.applyQuaternion(quaternion)
  }
  const right = normal.clone().cross(tangent).normalize()
  const basis = new T.Matrix4().makeBasis(right, normal, tangent.crossVectors(right, normal).normalize())
  return { position, rotation: new T.Quaternion().setFromRotationMatrix(basis) }
}

export function pathForParty(path: Visit[], stones: Stone[], footprints: T.Vector3[][][]) {
  const board: { point: T.Vector3; stone: Stone }[] = []
  const half = PITCH / 2
  for (const { index, enter, exit } of path) {
    const stone = stones[index]
    const from = step[enter],
      to = step[exit]
    // Three contacts per stone. The center of a bend is its shared corner.
    for (const f of [1 / 6, 0.5, 5 / 6]) {
      const u = stone.bend ? 1 - Math.sin(f * quarter) : 1 - f
      const w = stone.bend ? 1 - Math.cos(f * quarter) : f
      const point = v(stone.x + half * (u * from[0] + w * to[0]), 0, stone.z + half * (u * from[1] + w * to[1]))
      board.push({ point, stone })
    }
  }
  return [0, 1, 2].map((index) => plan(board, index, footprints[index]))
}

function plan(board: { point: T.Vector3; stone: Stone }[], runner: number, feet: T.Vector3[][]) {
  const lane = runner === 0 ? 0 : runner === 1 ? -0.334 : 0.334
  const steps: { point: T.Vector3; stone?: Stone }[] = [
    ...(runner ? [{ point: v(-5.15, 0, lane) }, { point: v(-4.77, 0, lane * 0.79) }] : []),
    { point: v(-4.371, 0, lane * 0.41) },
    { point: v(-4.061, 0, lane * 0.132) },
    ...board,
    { point: v(4.073, 0, lane * 0.45) },
    { point: v(runner ? 4.394 : 4.462, 0, lane * 0.91) },
    { point: v(runner ? 4.557 : 4.792, 0, lane) },
  ]
  const count = steps.length - 1
  const curve = new T.CatmullRomCurve3(steps.map((s) => s.point))
  const entry = runner === 2 ? 0.28 : 0
  const clock = [entry],
    distance = [0],
    speed = [0]
  // Limit lateral acceleration on bends. A backward pass starts braking before each bend and the gate.
  for (let i = 1; i <= count; i++) {
    const ds = steps[i].point.distanceTo(steps[i - 1].point)
    distance[i] = distance[i - 1] + ds
    const cap = steps[i].stone?.bend ? 1.974 : 2.528
    speed[i] = i === count ? 0 : Math.min(cap, Math.sqrt(speed[i - 1] ** 2 + 9.2 * ds))
  }
  for (let i = count - 1; i > 0; i--) {
    speed[i] = Math.min(speed[i], Math.sqrt(speed[i + 1] ** 2 + 10.1 * (distance[i + 1] - distance[i])))
  }
  for (let i = 1; i <= count; i++)
    clock[i] = clock[i - 1] + (2 * (distance[i] - distance[i - 1])) / (speed[i] + speed[i - 1])

  // Solve a landing when that foot first needs it. The runner alternates feet between stones.
  const marks: [Landing?, Landing?][] = steps.map(() => [])
  function mark(i: number, side: number) {
    const known = marks[i][side]
    if (known) return known
    const { point, stone } = steps[i]
    const forward = i === 0 || i === count ? v(1, 0, 0) : curve.getTangent(i / count)
    const spread = (side ? 1 : -1) * (i === 0 || i === count ? 0.056 : 0.034)
    const at = point.clone().add(v(forward.z * spread, 0, -forward.x * spread))
    const target = landing(stone, at, forward, feet[side])
    marks[i][side] = target
    return target
  }

  function motion(t: number) {
    t = clamp(t, 0, clock[count])
    let i = 0
    while (i < count - 1 && clock[i + 1] < t) i++
    const elapsed = Math.max(0, t - clock[i])
    const acceleration = (speed[i + 1] - speed[i]) / (clock[i + 1] - clock[i])
    const s = (speed[i] + acceleration * elapsed * 0.5) * elapsed
    const f = clamp(s / (distance[i + 1] - distance[i]), 0, 1)
    return {
      i,
      f,
      u: (i + f) / count,
      speed: speed[i] + acceleration * elapsed,
      acceleration: t <= entry || t >= clock[count] ? 0 : acceleration,
    }
  }
  function stride(t: number, side: number, i: number): Plant {
    const previous = Math.max(0, i - (i % 2 === side ? 0 : 1))
    const next = Math.min(count, i + (i % 2 === side ? 2 : 1))
    const from = mark(previous, side),
      to = mark(next, side)
    const release = clock[previous] + (previous === 0 ? 0.103 : 0.048)
    const plant = clock[next] - (next === count ? 0.091 : 0.048)
    if (t <= release) return { ...worldPose(from), contact: from }
    if (t >= plant) return { ...worldPose(to), contact: to }
    const f = (t - release) / (plant - release)
    const a = worldPose(from),
      b = worldPose(to)
    const arc = Math.sin(f * PI)
    a.position.lerp(b.position, smooth(f, 0, 1))
    a.position.y += arc * (0.081 + 0.067 * (1 - f) + 0.04 * Math.min(1, a.position.distanceTo(b.position)))
    a.rotation.slerp(b.rotation, f).multiply(new T.Quaternion().setFromAxisAngle(v(1, 0, 0), 0.72 * arc * (1 - f)))
    return a
  }
  function sample(t: number): Gait {
    const state = motion(t),
      { i, f, u, speed: velocity } = state
    const before = curve.getTangent(Math.max(0, u - 0.77 / count)),
      after = curve.getTangent(Math.min(1, u + 0.77 / count))
    const bank = clamp(before.z * after.x - before.x * after.z, -1, 1)
    const direction = before.add(after).normalize()
    const yaw = PI / 2 + Math.atan2(-direction.z, direction.x)
    const position = curve.getPoint(u)
    const feet: [Plant, Plant] = [stride(t, 0, i), stride(t, 1, i)]
    position.y = T.MathUtils.lerp(
      worldPose(mark(i, i % 2)).position.y,
      worldPose(mark(i + 1, (i + 1) % 2)).position.y,
      smooth(f, 0, 1),
    )
    return { position, yaw, feet, phase: (i + f) * PI, speed: velocity, bank, acceleration: state.acceleration }
  }
  return { duration: clock[count], sample, point: (t: number) => curve.getPoint(motion(t).u) }
}

export type Passage = ReturnType<typeof pathForParty>
