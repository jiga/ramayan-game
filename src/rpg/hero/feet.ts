import * as T from 'three'
import { vec as v, tau } from '../../bow/art'
import { chain, locate, type Body } from './body'
import type { Floor, HeroMotion } from '../contract'
import { takeoff } from '../physics'

const { clamp, smoothstep: smooth, lerp, damp } = T.MathUtils
const up = v(0, 1, 0)
const toe = v(0, 0, -1)

// Keep the lowest vertices of the scan in each small square. The forefoot bends independently.
function step(side: number, body: Body) {
  const end = side > 0 ? 'R' : 'L'
  const { bone, model, skin } = body
  const hip = bone('Hip' + end),
    ankle = bone('Ankle' + end),
    toe = bone('Toe' + end)
  const leg = chain(model, hip, bone('Knee' + end), ankle, false)
  const origin = locate(ankle, model, v())
  const slot = skin.skeleton.bones.indexOf(toe)
  const cells = new Map<number, { offset: T.Vector3; bend: number }>()
  const { position, skinIndex, skinWeight } = skin.geometry.attributes
  for (let i = 0; i < position.count; i++) {
    if (position.getX(i) * side < 0 || position.getY(i) > 0.061) continue
    const p = v().fromBufferAttribute(position, i).sub(origin)
    const key = Math.round(p.x / 0.019) * 128 + Math.round(p.z / 0.019)
    const prior = cells.get(key)
    if (prior && prior.offset.y < p.y) continue
    let bend = 0
    for (let n = 0; n < 4; n++) if (skinIndex.getComponent(i, n) === slot) bend = skinWeight.getComponent(i, n)
    cells.set(key, { offset: p, bend })
  }
  return {
    leg,
    side,
    toe,
    hip,
    sole: [...cells.values()],
    target: v(),
    rotation: new T.Quaternion(),
    point: v(),
    plant: v(),
    from: v(),
    phase: side > 0 ? 0.5 : 0,
    stance: 0.62,
    planted: false,
    yaw: 0,
    lift: 0,
    swing: false,
  }
}

export function feet(body: Body, floor: Floor) {
  const steps = [step(-1, body), step(1, body)]
  const footfall = { count: 0, position: v() }
  let phase = 0,
    weight = 0,
    base = 0,
    landing = 0,
    rested = 0
  let initialized = false
  let grounded = true
  const velocity = v(),
    right = v(),
    world = v(),
    pole = v(),
    home = v(),
    forward = v()
  const basis = new T.Matrix4()
  const normal = v()
  let lastY = 0
  const at = v()
  const behind = v()
  const sample = v(),
    bent = v(),
    atHip = v(),
    plantQ = new T.Quaternion(),
    orient = new T.Quaternion()
  const lastRoot = v()
  function support(s: (typeof steps)[number], root: T.Group) {
    at.copy(s.target).applyQuaternion(root.quaternion).add(root.position)
    orient.multiplyQuaternions(root.quaternion, s.rotation)
    let level = -Infinity
    for (const { offset, bend } of s.sole) {
      sample.copy(offset)
      if (bend > 0) {
        bent.subVectors(offset, s.toe.position).applyQuaternion(s.toe.quaternion).add(s.toe.position)
        sample.lerp(bent, bend)
      }
      sample.applyQuaternion(orient)
      const x = at.x + sample.x,
        z = at.z + sample.z
      const y = floor(x, z)
      if (y - sample.y > level) {
        level = y - sample.y
        s.point.set(x, y, z)
      }
    }
    return level - root.position.y
  }
  function place(root: T.Group, m: HeroMotion) {
    const { dt, action, grounded: onGround } = m
    if (lastRoot.distanceToSquared(root.position) > 1.44) {
      initialized = false
      for (const s of steps) {
        s.planted = s.swing = false
      }
    }
    lastRoot.copy(root.position)
    const speed = Math.hypot(m.forward, m.side)
    const jog = smooth(speed, 0.42, 3.28),
      run = smooth(speed, 3.42, 6.58)
    const cadence = 0.936 + 0.527 * jog + 0.386 * run
    const duty = Math.min(0.62, ((0.633 + 0.15 * jog + 0.061 * run) * cadence) / Math.max(speed, 0.002))
    const lead = lerp(0.395, 0.312, jog)
    const amplitude = smooth(speed, 0.05, 0.89)
    const active = action === 'move' || action === 'guard' || action === 'draw' || action === 'release'
    if (!initialized) weight = active ? amplitude : 0
    else weight = damp(weight, active ? amplitude : 0, 14, dt)
    phase = (phase + dt * cadence * clamp(weight * 2.8, 0, 1)) % 1
    if (onGround && !grounded) {
      landing = Math.min(0.128, 0.02 + Math.max(0, -lastY) * 0.021)
      // The left foot leads in flight. Its landing starts a new support phase.
      if (weight < 0.25) phase = 0
    }
    if (dt > 0) {
      grounded = onGround
      lastY = m.vertical
      landing = damp(landing, 0, 14, dt)
    }
    velocity.set(m.side, 0, -m.forward).applyQuaternion(root.quaternion)
    const yaw = root.rotation.y
    rested = action === 'rest' ? smooth(m.age, 0, 0.471) : action === 'move' ? Math.max(0, rested - dt * 3.72) : 0
    const settled = rested
    const tumble = action === 'roll' ? smooth(m.phase, 0, 0.23) * (1 - smooth(m.phase, 0.73, 1)) : 0
    const death = action === 'down' ? smooth(m.phase, 0.014, 0.635) : 0
    const stanceShift = smooth(m.draw, 0, 0.7) * Number(action === 'draw' || action === 'release')
    const demand = stanceShift * 0.118
    const stride = 0.154 - 0.039 * weight + 0.019 * settled + 0.031 * tumble
    let limit = 0.09,
      average = 0
    for (const s of steps) {
      const { side } = s
      const footPhase = (phase + (side > 0 ? 0.5 : 0)) % 1
      const turn = clamp(Math.atan2(m.side, Math.max(1, Math.abs(m.forward))), -1, 1)
      const legX = stride * side
      const standZ = side * (0.056 + demand)
      home
        .set(legX, 0, standZ * (1 - weight))
        .applyQuaternion(root.quaternion)
        .add(root.position)
      world.copy(home)
      // Braking lengthens the next step on the ground. It cannot rewind a foot that has already lifted.
      if (!initialized || !onGround || s.planted || footPhase < s.phase) s.stance = duty
      else s.stance = Math.min(s.stance, duty)
      const stance = s.stance
      const plant = footPhase < stance && onGround && weight > 0.25
      if (plant) {
        if (!s.planted || !initialized || footPhase < s.phase) {
          s.plant.copy(home).addScaledVector(velocity, (stance * lead - footPhase) / cadence)
          s.yaw = yaw - turn * 0.41
        }
        at.subVectors(s.plant, home)
        const len = Math.hypot(at.x, at.z)
        if (len > 0.555) {
          at.multiplyScalar(0.555 / len)
          s.plant.copy(home).add(at)
        }
        world.copy(s.plant)
        s.from.copy(world)
      } else {
        const u = clamp((footPhase - stance) / (1 - stance), 0, 1)
        const p = smooth(u, 0, 1)
        if (s.planted || !initialized) s.from.copy(s.plant)
        if (!initialized) s.from.copy(home).addScaledVector(velocity, (-stance * (1 - lead)) / cadence)
        behind.copy(home).addScaledVector(velocity, (1 - footPhase + stance * lead) / cadence)
        if (onGround && u > 0 && weight > 0.02) world.lerpVectors(s.from, behind, p)
        s.yaw = yaw - turn * 0.41
      }
      const swing = clamp((footPhase - stance) / (1 - stance), 0, 1)
      const height = Math.sin(swing * Math.PI)
      s.planted = plant
      s.phase = footPhase
      s.target.copy(home).lerp(world, smooth(weight, 0, 0.85))
      const x = s.target.x,
        z = s.target.z
      const delta = 0.074
      const terrain = floor(x, z)
      const dx = (floor(x + delta, z) - floor(x - delta, z)) / (2 * delta)
      const dz = (floor(x, z + delta) - floor(x, z - delta)) / (2 * delta)
      normal.set(-clamp(dx, -0.55, 0.55), 1, -clamp(dz, -0.55, 0.55)).normalize()
      normal.applyAxisAngle(up, -yaw)
      forward.copy(toe).applyAxisAngle(up, s.yaw - yaw + side * 0.201)
      right.crossVectors(forward, normal).normalize()
      forward.crossVectors(right, normal).normalize()
      s.rotation.setFromRotationMatrix(basis.makeBasis(right, normal, forward))
      const pressure = footPhase / stance
      const tilt = lerp(
        (0.129 * (1 - smooth(pressure, 0, 0.139)) -
          0.638 * smooth(pressure, 0.54, 1) * (1 - smooth(swing, 0.239, 0.896)) -
          0.352 * height * (1 - swing) * run) *
          weight,
        -0.829,
        Math.max(death, settled),
      )
      const ankle = tilt < 0 ? -0.142 : 0.052
      const pull = ankle * (1 - Math.cos(tilt)) + 0.087 * Math.sin(tilt)
      s.target.sub(root.position).applyAxisAngle(up, -yaw).addScaledVector(forward, pull)
      s.rotation.multiply(footQ.setFromAxisAngle(xAxis, tilt))
      s.toe.rotation.x = -tilt * (tilt < 0 ? 0.955 : 0.04)
      // The ankle rises early during recovery. Extend the knee before the next footfall.
      s.lift = (0.068 + 0.149 * jog + 0.147 * run) * height ** 1.31 * (1 + 0.79 * (0.5 - swing)) * weight
      if (settled > 0) s.target.lerp(at.set(side * 0.173, 0, 0.23), settled)
      if (death > 0) s.target.lerp(at.set(side * 0.171, 0, 0.213), death)
      s.target.y = support(s, root) + s.lift
      if (!onGround) {
        const t =
          smooth(m.age, takeoff, takeoff + 0.174) *
          (m.vertical >= 0 ? 1 : smooth(root.position.y - terrain, 0.02, 0.428))
        s.target.set(legX, 0.086 + 0.216 * t + 0.066 * side * t, 0.039 + side * 0.282 * t)
        s.rotation.setFromAxisAngle(xAxis, -0.482 * t)
        s.toe.rotation.x = 0.097 * t
      }
      if (tumble > 0) s.target.lerp(at.set(side * 0.134, 0.296 + 0.065 * side, 0.075 + side * 0.126), tumble)
      if (dt > 0) {
        // An airborne foot travels with the body. Start the next stride from its last pose.
        if (!onGround || (!active && weight < 0.1))
          s.from.copy(s.target).applyQuaternion(root.quaternion).add(root.position)
        if (onGround && s.lift > 0.031 && tumble === 0) s.swing = true
        if (s.swing && s.lift < 0.001 && plant) {
          s.swing = false
          footfall.count++
          footfall.position.copy(s.point)
        }
        if (!onGround || !active || weight < 0.12) s.swing = false
      }
      const hipX = 0.099 * side
      const vertical = Math.sqrt(
        Math.max(0.084, 0.836 ** 2 - (s.target.x - hipX) ** 2 - (s.target.z - 0.071 * run) ** 2),
      )
      // Only a load-bearing foot can lower the pelvis. The other knee is free to flex.
      if (onGround && (s.planted || s.lift <= 0.004)) limit = Math.min(limit, vertical + s.target.y - 0.93)
      average += terrain - root.position.y
    }
    const pulse = lerp(0.029 * Math.cos(2 * tau * phase), 0.041 * Math.cos(2 * tau * (phase - 0.5 * duty)), jog)
    const bounce = -0.038 + 0.004 * Math.sin(m.time * 2.4) - weight * (0.021 + 0.029 * jog + pulse)
    const ready = action === 'guard' || action === 'parry' ? 0.064 : 0
    const hit = action === 'hurt' ? 0.078 * Math.sin(Math.PI * m.phase) : 0
    const coil = action === 'jump' ? 0.119 * Math.sin(Math.PI * clamp(m.age / takeoff, 0, 1)) : 0
    const height = Math.min(limit, bounce + clamp(average * 0.25, -0.132, 0.072) - landing - hit - ready - coil)
    base = initialized ? Math.min(limit + 0.001, damp(base, height, 30, dt)) : height
    initialized = true
    const shift = lerp(base, -0.251, tumble)
    return {
      phase,
      weight,
      run,
      jog,
      roll: tumble,
      settled,
      down: death,
      bob: lerp(lerp(shift, -0.414, settled), -0.405, death),
    }
  }
  const xAxis = v(1, 0, 0),
    footQ = new T.Quaternion()
  function solve() {
    let sink = 0
    for (const s of steps) {
      if (!s.planted && s.lift > 0.004) continue
      locate(s.hip.parent!, body.model, atHip.copy(s.hip.position), plantQ)
      const dx = s.target.x - atHip.x,
        dz = s.target.z - atHip.z
      const reach = s.leg.upper + s.leg.lower - 0.0011
      const rise = Math.sqrt(Math.max(0.16, reach * reach - dx * dx - dz * dz))
      sink = Math.min(sink, rise + s.target.y - atHip.y)
    }
    body.pelvis.position.y += sink
    for (const s of steps) {
      pole.set(0.133 * s.side, -0.113, -1)
      s.leg.solve(s.target, pole, s.rotation)
    }
  }
  return { place, solve, steps, footfall }
}
