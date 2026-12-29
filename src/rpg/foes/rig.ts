import * as T from 'three'
import { tau, vec } from '../../bow/art'
import type { Floor, FoeMotion } from '../contract'

const { clamp, smoothstep, lerp, damp } = T.MathUtils
const yAxis = vec(0, 1, 0)
export type Side = 'L' | 'R'
export type Joint = (name: string) => T.Object3D

// All calculations use the actor's own space. The exact two-bone solution preserves limb lengths.
function chain(upper: T.Object3D, lower: T.Object3D, end: T.Object3D) {
  const a = lower.position.length(),
    b = end.position.length()
  const first = lower.position.clone().normalize(),
    second = end.position.clone().normalize()
  const point = vec(),
    direction = vec(),
    plane = vec(),
    top = vec(),
    bottom = vec()
  const q1 = new T.Quaternion(),
    q2 = new T.Quaternion(),
    inv = new T.Quaternion()
  function solve(origin: T.Vector3, pose: T.Quaternion, target: T.Vector3, pole: T.Vector3, orientation: T.Quaternion) {
    point.copy(upper.position).applyQuaternion(pose).add(origin)
    direction.subVectors(target, point)
    const length = clamp(direction.length(), Math.abs(a - b) + 0.004, a + b - 0.00018)
    direction.normalize()
    const along = (a * a - b * b + length * length) / (2 * length)
    plane.copy(pole).addScaledVector(direction, -pole.dot(direction))
    if (plane.lengthSq() < 1e-7) plane.set(0, 1, 0).addScaledVector(direction, -direction.y)
    plane.setLength(Math.sqrt(Math.max(0, a * a - along * along)))
    top.copy(direction).multiplyScalar(along).add(plane)
    bottom.copy(direction).multiplyScalar(length).sub(top)
    q1.setFromUnitVectors(first, top.normalize())
    q2.setFromUnitVectors(second, bottom.normalize())
    upper.quaternion.multiplyQuaternions(inv.copy(pose).invert(), q1)
    lower.quaternion.multiplyQuaternions(inv.copy(q1).invert(), q2)
    end.quaternion.multiplyQuaternions(inv.copy(q2).invert(), orientation)
    // Give the caller the reachable point, including the joint clamp.
    return point.addScaledVector(direction, length)
  }
  return { solve, span: a + b }
}

export function arm(joint: Joint, side: Side) {
  const bones = chain(joint('Arm' + side), joint('Elbow' + side), joint('Palm' + side))
  const sign = side === 'L' ? -1 : 1
  const wrist = vec(),
    offset = vec(),
    pole = vec(),
    q = new T.Quaternion()
  return (base: T.Vector3, rotation: T.Quaternion, palm: T.Vector3, axis: T.Vector3, force: number) => {
    q.setFromUnitVectors(yAxis, axis.normalize())
    wrist.copy(palm).add(offset.set(0, 0, 0.096).applyQuaternion(q))
    pole.set(sign * (0.89 + 0.96 * force), -0.824 + 0.337 * force, 0.834)
    return bones.solve(base, rotation, wrist, pole, q).sub(offset)
  }
}

function foot(root: T.Group, joint: Joint, side: Side, size: number, floor: Floor) {
  const sign = side === 'R' ? 1 : -1
  const hip = joint('Hip' + side)
  const ankle = joint('Foot' + side)
  const leg = chain(hip, joint('Knee' + side), ankle)
  const sole = vec(),
    pole = vec(),
    anchor = vec(),
    start = vec(),
    target = vec(),
    world = vec(),
    mid = vec()
  const q = new T.Quaternion(),
    turn = new T.Quaternion(),
    normal = vec(),
    toes = vec()
  const toeOut = new T.Quaternion().setFromAxisAngle(yAxis, -sign * 0.081)
  const fall = new T.Quaternion().setFromEuler(new T.Euler(-0.89, sign * 0.28, sign * 0.37))
  const pitchAxis = vec(1, 0, 0)
  let swinging = false,
    first = 0
  let initialized = false
  let lift = 0,
    settling = 1,
    hop = 0
  return {
    place(
      m: FoeMotion,
      walk: number,
      phase: number,
      stride: number,
      bodyY: number,
      feetApart: number,
      hips: T.Object3D,
    ) {
      const p = (phase + (sign > 0 ? 0.5 : 0)) % 1
      const speed = Math.hypot(m.forward, m.side)
      const lateral = Math.abs(m.side) / Math.max(0.001, speed)
      const support = 0.548 - 0.113 * walk - 0.057 * lateral
      const step = (p - support) / (1 - support)
      const moving = speed > 0.06 && walk > 0.05
      const reach = ((0.5 * support + (moving && step > 0 ? 1 - p : 0)) * stride * walk) / Math.max(speed, 0.001)
      const stagger = sign * (0.098 - 0.07 * walk + 0.111 * lateral)
      // A planted foot keeps its world position. It only relocates during swing or a turn in place.
      target.set(sign * feetApart + m.side * reach, 0.0, stagger - m.forward * reach)
      target.multiplyScalar(size).applyQuaternion(root.quaternion).add(root.position)
      if (!initialized || !m.grounded || anchor.distanceToSquared(root.position) > size * size * 1.72) {
        anchor.copy(target)
        start.copy(target)
        initialized = true
        settling = 1
      }
      lift = 0
      if (moving && m.grounded) {
        settling = 1
        if (step > 0) {
          if (!swinging) {
            start.copy(anchor)
            first = Math.min(step, 0.811)
          }
          swinging = true
          const travel = (step - first) / (1 - first)
          anchor.lerpVectors(start, target, smoothstep(travel, 0, 1))
          lift = walk * (0.072 + 0.093 * clamp(speed / (size * 4), 0, 1)) * Math.sin(travel * Math.PI)
        } else swinging = false
      } else {
        const distance = Math.hypot(target.x - anchor.x, target.z - anchor.z) / size
        if (m.grounded && settling === 1 && distance > 0.062) {
          start.copy(anchor)
          hop = Math.min(0.093, distance * 0.368)
          settling = 0
        }
        if (settling < 1) {
          settling = Math.min(1, settling + m.dt * 4.49)
          anchor.lerpVectors(start, target, smoothstep(settling, 0, 1))
          lift = hop * Math.sin(Math.PI * settling)
        }
        swinging = false
      }
      ankle.userData.planted = m.grounded && !swinging && settling === 1
      // A sudden turn must not pull a planted foot beyond the knee's reach.
      world.copy(anchor).sub(root.position)
      world.y = 0
      world.applyQuaternion(turn.copy(root.quaternion).invert()).divideScalar(size)
      world.x = sign * clamp(world.x * sign, 0.033 - 0.129 * lateral, 0.418)
      const gap = Math.hypot(world.x - hip.position.x, world.z - hip.position.z)
      if (gap > 0.411) world.lerp(hip.position, 1 - 0.411 / gap)
      sole.set(world.x, 0, world.z)
      world.copy(sole).multiplyScalar(size).applyQuaternion(root.quaternion).add(root.position)
      let height = 0
      if (m.grounded) {
        const h = floor(world.x, world.z)
        const radius = 0.119 * size
        const dx = (floor(world.x + radius, world.z) - h) / radius
        const dz = (floor(world.x, world.z + radius) - h) / radius
        normal.set(-dx, 1, -dz).normalize().applyQuaternion(turn)
        q.setFromUnitVectors(yAxis, normal).multiply(toeOut)
        height = (h - root.position.y) / size + 0.073 / normal.y
        // Curved ground can rise above the local tangent. Test the actual heel and toe extents.
        for (let j = 0; j < 2; j++) {
          const d = toes
            .set(0, -0.073, j === 0 ? -0.193 : 0.078)
            .applyQuaternion(q)
            .applyQuaternion(root.quaternion)
          const y = floor(world.x + size * d.x, world.z + size * d.z)
          height = Math.max(height, (y - root.position.y) / size - d.y)
        }
      } else {
        height = 0.158 + (sign === 1 ? 0.123 : 0.018)
        sole.z += sign * 0.153
        q.copy(toeOut)
      }
      q.multiply(turn.setFromAxisAngle(pitchAxis, 0.86 * lift))
      sole.y = height + lift
      mid.copy(hip.position).applyQuaternion(hips.quaternion).add(hips.position)
      const horizontal = (sole.x - mid.x) ** 2 + (sole.z - mid.z) ** 2
      return Math.min(bodyY, sole.y - mid.y + Math.sqrt(Math.max(0.092, leg.span ** 2 - horizontal)) - 0.002)
    },
    pose(hips: T.Object3D, drop: number) {
      pole.set(sign * 0.127, 0, -1)
      if (drop > 0) {
        toes.set(sign * 0.276, 0.103, -0.536 + sign * 0.112)
        sole.lerp(toes, drop)
        q.slerp(fall, drop)
      }
      leg.solve(hips.position, hips.quaternion, sole, pole, q)
    },
  }
}

export function locomotion(root: T.Group, joint: Joint, size: number, floor: Floor) {
  const feet = [foot(root, joint, 'L', size, floor), foot(root, joint, 'R', size, floor)]
  const hips = joint('Hips')
  let phase = 0,
    walk = 0
  let priorTime = -1,
    priorForward = 0,
    priorSide = 0
  const motion = { walk: 0, cycle: 0 }
  return (m: FoeMotion, weight: number, yaw: number, drop: number) => {
    const speed = Math.hypot(m.forward, m.side) / size
    const lateral = Math.abs(m.side) / Math.max(speed * size, 0.001)
    const stride = clamp(0.827 + speed * 0.253, 0.8, 1.473) * (1 - 0.259 * lateral)
    if (m.dt > 0 && priorTime !== m.time) {
      priorTime = m.time
      // Begin on the leading foot. A reversal takes a fresh step instead of dragging the previous plant.
      const reversed = priorForward * m.forward + priorSide * m.side < -0.02
      if ((walk < 0.04 || reversed) && speed > 0.06) {
        const support = reversed ? 0.314 : 0.192
        phase = support + (m.forward >= 0 ? 0 : 0.5)
      }
      priorForward = m.forward
      priorSide = m.side
      walk = damp(walk, clamp(speed / 0.92, 0, 1), 14.8, m.dt)
      phase = (phase + (speed * m.dt) / stride) % 1
    }
    const cycle = tau * phase
    const horizontal = Math.sin(cycle) * walk
    hips.rotation.set(0.036 * walk, yaw * 0.273 + 0.105 * horizontal, walk * 0.039 * Math.cos(cycle), 'YXZ')
    let height = 0.802 - weight - 0.024 * walk + 0.019 * walk * Math.cos(2 * cycle)
    const apart = 0.214 + 0.037 * clamp(weight / 0.12, 0, 1) - 0.067 * walk + 0.03 * lateral
    hips.position.set(-0.011 * horizontal, 0, -0.013)
    for (const f of feet) height = Math.min(height, f.place(m, walk, phase, stride, height, apart, hips))
    hips.position.set(-0.011 * horizontal, lerp(height, 0.194, drop), lerp(-0.013, 0.027, drop))
    for (const f of feet) f.pose(hips, drop)
    motion.walk = walk
    motion.cycle = cycle
    return motion
  }
}
