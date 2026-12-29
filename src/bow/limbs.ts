import * as T from 'three'
import { vec } from './art'
import { brace, drawLength } from './physics'

// The shaft runs above the grip. The hand follows the angle between the two string sections.
export const shelfX = 0.034
export const shelfY = 0.083
export const halfString = 0.79
const full = drawLength(1)
const angle = Math.atan(0.914)
// The serving sits above the grip. The two fixed string lengths differ by twice that offset.
export const upperString = halfString - shelfY
export const lowerString = halfString + shelfY
const axis = vec(0, 0, 1),
  pivot = vec(1, 0, 0)
const steps = 36

// The string, bow and arrow form two triangles. Resolve the grip pitch so the rest and nock stay on one line.
function geometry(pull: number) {
  const opening = (angle * (pull - brace)) / (full - brace)
  const c = Math.cos(opening),
    s = Math.sin(opening)
  const rise = Math.hypot(halfString * c, shelfY * s)
  const tilt = Math.asin((shelfY * (halfString / rise - 1)) / pull)
  const hook = tilt - Math.atan2(shelfY * s, halfString * c)
  const back = pull * Math.cos(tilt) - (upperString * lowerString * s * c) / rise
  return { rise, back, tilt, hook, opening }
}

// Both limbs come from one carved blank. Reflect the whole part about the centre of the grip.
const end = geometry(full)
const profilePoints = [
  [0, 0.06],
  [0.0032, 0.107],
  [0.0061, 0.152],
  [-0.0044, 0.194],
  [-0.0304, 0.234],
  [-0.0794, 0.291],
  [-0.1397, 0.344],
  [-0.1974, 0.388],
  [-0.2533, 0.437],
  [-0.2842, 0.479],
  [-0.3005, 0.51],
  [-0.266, 0.542],
  [-0.214, 0.575],
  [-0.211, 0.608],
  [-0.244, 0.619],
  [-end.back, end.rise],
]
export function profile() {
  const path = profilePoints.map(([x, y], i) => vec(x, y, (-shelfX * i) / (profilePoints.length - 1)))
  return new T.CatmullRomCurve3(path)
}

// Each joint cuts a plane across the carving. Distances to the two neighboring planes
// give the same weight on both sides of a joint, even on the inside of a tight bend.
function bind(limb: T.Group, points: T.Vector3[]) {
  const joints = points.map((p) => {
    const joint = new T.Bone()
    joint.position.copy(p)
    return joint
  })
  const rig = new T.Skeleton(
    joints,
    points.map((p) => new T.Matrix4().makeTranslation(-p.x, -p.y, -p.z)),
  )

  const planes = points.map((p, i) =>
    new T.Plane().setFromNormalAndCoplanarPoint(
      points[Math.min(steps, i + 1)]
        .clone()
        .sub(points[Math.max(0, i - 1)])
        .normalize(),
      p,
    ),
  )
  const v = vec(),
    foot = vec()
  function attach(geometry: T.BufferGeometry, station?: number) {
    const p = geometry.getAttribute('position')
    const indices = new Uint16Array(p.count * 4),
      weights = new Float32Array(p.count * 4)
    for (let i = 0; i < p.count; i++) {
      // A cast medallion turns as one piece around its rivet.
      if (station !== undefined) {
        indices[4 * i] = Math.round(station * steps)
        weights[4 * i] = 1
        continue
      }
      v.fromBufferAttribute(p, i)

      // Where the hook doubles back, choose the nearer section.
      let best = Infinity
      let right = planes[0].distanceToPoint(v)
      for (let j = 0; j < steps; j++) {
        const left = right
        right = planes[j + 1].distanceToPoint(v)
        if ((j > 0 && left < 0) || (j + 1 < steps && right > 0)) continue
        const t = left <= 0 ? 0 : right >= 0 ? 1 : left / (left - right)
        const d = foot.lerpVectors(points[j], points[j + 1], t).distanceToSquared(v)
        if (d >= best) continue
        best = d
        indices[4 * i] = j
        indices[4 * i + 1] = j + 1
        weights[4 * i] = 1 - t
        weights[4 * i + 1] = t
      }
    }
    geometry.setAttribute('skinIndex', new T.BufferAttribute(indices, 4))
    geometry.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
  }
  for (const part of [...limb.children]) {
    if (!(part instanceof T.Mesh)) continue
    const geometry = part.geometry
    // Both limbs share the carved geometry and weights. Each has its own skeleton.
    if (!geometry.hasAttribute('skinWeight')) attach(geometry, part.userData.station)
    const mesh = new T.SkinnedMesh(geometry, part.material)
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.bind(rig, new T.Matrix4())
    limb.add(mesh)
    part.removeFromParent()
  }
  limb.add(...joints)
  limb.rotation.y = Math.PI / 2
  return joints
}

export function bendLimbs(upper: T.Group, lower: T.Group) {
  const points = profile().getSpacedPoints(steps)
  const joints = bind(upper, points)
  const mirror = bind(lower, points)
  lower.scale.y = -1
  const start = points[0]
  const lengths = new Float64Array(steps),
    heading = new Float64Array(steps)
  // Preserve the length and lateral offset of every link. Only its angle changes.
  for (let i = 0; i < steps; i++) {
    const d = points[i + 1].clone().sub(points[i])
    lengths[i] = Math.hypot(d.x, d.y)
    let a = Math.atan2(d.y, d.x)
    if (i) a = heading[i - 1] + Math.atan2(Math.sin(a - heading[i - 1]), Math.cos(a - heading[i - 1]))
    heading[i] = a
  }

  // Spread the change in angle across neighboring links. The carved hook keeps its local curve.
  const spread = heading.map((_, i) => {
    let total = 0
    for (let j = -3; j <= 3; j++) total += heading[T.MathUtils.clamp(i + j, 0, steps - 1)]
    return total / 7
  })
  const chord = new T.Vector2()
  function spanSquared(scale: number) {
    let x = 0,
      y = 0
    for (let i = 0; i < steps; i++) {
      const a = heading[i] + spread[i] * (scale - 1)
      x += lengths[i] * Math.cos(a)
      y += lengths[i] * Math.sin(a)
    }
    return chord.set(x, y).lengthSq()
  }
  function solve(side: number, rise: number) {
    const x = side - start.x,
      y = rise - start.y
    const distanceSq = x * x + y * y
    // A shallower curve spans a longer chord. Solve the bend, then align that chord to the notch.
    let lo = 0,
      hi = 1.02
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) * 0.5
      if (spanSquared(mid) > distanceSq) lo = mid
      else hi = mid
    }
    const bend = 0.5 * (lo + hi)
    spanSquared(bend)
    const turn = Math.atan2(chord.x * y - chord.y * x, chord.x * x + chord.y * y)
    let u = start.x,
      v = start.y
    for (let i = 0; i <= steps; i++) {
      const left = Math.max(0, i - 1),
        right = Math.min(steps - 1, i)
      joints[i].position.set(u, v, points[i].z)
      joints[i].quaternion.setFromAxisAngle(axis, turn + (bend - 1) * (spread[left] + spread[right]) * 0.5)
      mirror[i].position.copy(joints[i].position)
      mirror[i].quaternion.copy(joints[i].quaternion)
      if (i < steps) {
        const a = heading[i] + spread[i] * (bend - 1) + turn
        u += lengths[i] * Math.cos(a)
        v += lengths[i] * Math.sin(a)
      }
    }
    return bend
  }
  const tip = vec(),
    tail = vec(),
    state = { tip, tail, tilt: 0, hook: 0, opening: 0, flex }
  function flex(pull: number) {
    const { rise, back, tilt, hook, opening } = geometry(pull)
    state.tilt = tilt
    state.hook = hook
    state.opening = opening
    tip.set(0, rise - shelfY, back).applyAxisAngle(pivot, tilt)
    tail.set(0, -rise - shelfY, back).applyAxisAngle(pivot, tilt)
    return solve(-back, rise)
  }
  return state
}
