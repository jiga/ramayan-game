import * as T from 'three'
import { blade, keeper, scabbard, flask } from './equipment'
import { haloMap, vec as v, tau } from '../../bow/art'
import { arrowLength, reloadTime } from '../../bow/physics'
import { createWeapon } from '../../bow/weapon'
import type { WeaponSurfaces } from '../../bow/surfaces'
import type { Archer } from '../../rama/archer'
import fit from '../../rama/fit.json'
import { chain, locate, type Body } from './body'
import type { HeroMotion } from '../contract'
import { jumpSpeed } from '../physics'

const q = () => new T.Quaternion()
const x = v(1, 0, 0)
const up = v(0, 1, 0)
const { smoothstep: smooth, lerp } = T.MathUtils
const grip = v(-0.044, -0.008, 0.099)
const hook = v(0.035, -0.026, 0.133)
const knuckles = v(0.044, -0.008, 0.099)
// The last pose belongs to the resting hand. The other six follow the string.
const atEase = [0, 0, 0, 0, 0, 0, 1]
const rest = v(0.353, 1.004, -0.272)

type Key = [number, number, number, number, number, number, number]
// Time, position, yaw of blade, elevation and roll about the tang.
const ready: Key = [0, 0.353, 1.004, -0.272, 0.344, -0.106, 0.135]
const slash: Key[] = [
  ready,
  [0.18, 0.561, 1.318, -0.011, 2.295, 0.63, 0],
  [0.322, 0.732, 1.39, -0.18, 1.71, 0.181, 0.16],
  [0.463, 0.243, 1.226, -0.607, 0.127, -0.05, 0.18],
  [0.555, -0.188, 1.187, -0.541, -0.611, -0.271, 0.07],
  [0.68, -0.333, 0.996, -0.26, -1.591, -0.519, 0.012],
  [0.863, 0.042, 0.953, -0.446, -0.433, -0.591, 0.26],
  [1, ...ready.slice(1)] as Key,
]
const reverse: Key[] = [
  ready,
  [0.24, -0.238, 1.04, -0.374, -1.918, -0.083, 0.117],
  [0.348, -0.274, 1.166, -0.474, -1.331, -0.11, 0.056],
  [0.459, 0.184, 1.186, -0.633, -0.072, 0.169, 0.151],
  [0.612, 0.676, 1.417, -0.143, 1.447, 0.46, 0.138],
  [0.769, 0.576, 1.368, 0.079, 2.073, 0.211, 0.067],
  [1, ...ready.slice(1)] as Key,
]
const heavy: Key[] = [
  ready,
  [0.16, 0.169, 1.328, -0.476, 0.526, 0.961, 0.28],
  [0.269, 0.082, 1.645, -0.456, 0.221, 1.589, 0.177],
  [0.399, 0.051, 1.978, -0.152, 0.18, 2.462, 0.106],
  [0.488, 0.082, 1.857, -0.332, 0.109, 1.521, 0.031],
  [0.597, 0.045, 1.356, -0.682, -0.059, 0.01, 0.114],
  [0.706, 0.066, 0.83, -0.578, -0.246, -0.761, 0.197],
  [0.844, 0.204, 0.861, -0.504, -0.042, -0.709, 0.214],
  [1, ...ready.slice(1)] as Key,
]
function sample(keys: Key[], phase: number, out: number[]) {
  let i = 0
  while (i < keys.length - 2 && keys[i + 1][0] < phase) i++
  const a = keys[i],
    b = keys[i + 1],
    before = keys[Math.max(i - 1, 0)],
    after = keys[Math.min(i + 2, keys.length - 1)]
  const width = b[0] - a[0],
    u = T.MathUtils.clamp((phase - a[0]) / width, 0, 1)
  for (let j = 1; j < 7; j++) {
    const m = ((b[j] - before[j]) / (b[0] - before[0])) * width
    const n = ((after[j] - a[j]) / (after[0] - a[0])) * width
    out[j] = lerp(a[j], b[j], u * u * (3 - 2 * u)) + u * (1 - u) * ((1 - u) * m - u * n)
  }
}

// The posterior deltoid loses volume when the raised arm rotates across the collarbone.
// Restore the cap around the upper arm and let it taper before the gold band.
function deltoid({ skin, model, bone }: Body) {
  const shoulder = bone('ShoulderR')
  const pivot = locate(shoulder, model, v())
  const axis = bone('ElbowR').position.clone().normalize()
  const outside = v(-axis.y, axis.x, 0).normalize()
  const { geometry } = skin
  const { position } = geometry.attributes
  const after = position.clone() as T.BufferAttribute
  const shape = new T.BufferGeometry().setIndex(geometry.index).setAttribute('position', after)
  shape.computeVertexNormals()
  const normal = shape.getAttribute('normal')
  const original = normal.clone()
  const movement = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const p = v(),
    radial = v(),
    change = v()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    if (p.x < pivot.x - 0.067) continue
    radial.subVectors(p, pivot)
    const u = radial.dot(axis)
    const weight =
      smooth(radial.x, -0.067, 0.004) * smooth(radial.dot(outside), -0.047, 0.043) * (1 - smooth(u, 0.068, 0.148))
    if (weight <= 0) continue
    // Round the transition from the joint centre into the long axis of the arm.
    const centre = 0.5 * (0.016 + 0.8 * u + Math.hypot(0.016 - 0.8 * u, 0.032))
    radial.addScaledVector(axis, -centre)
    const growth = 0.012 * (1 - smooth(radial.length(), 0.031, 0.109)) * weight
    radial.normalize().lerp(change.fromBufferAttribute(normal, i), 0.26).setLength(growth)
    movement.setXYZ(i, radial.x, radial.y, radial.z)
    p.add(radial)
    after.setXYZ(i, p.x, p.y, p.z)
  }
  shape.computeVertexNormals()
  for (let i = 0; i < position.count; i++) {
    change.fromBufferAttribute(normal, i).sub(p.fromBufferAttribute(original, i)).multiplyScalar(0.6)
    normal.setXYZ(i, change.x, change.y, change.z)
  }
  geometry.morphTargetsRelative = true
  geometry.morphAttributes.position = [movement]
  geometry.morphAttributes.normal = [normal]
  skin.updateMorphTargets()
  return () => {
    const arm = p.copy(axis).applyQuaternion(shoulder.quaternion)
    skin.morphTargetInfluences![0] = smooth(-arm.z, 0.55, 0.92) * smooth(arm.y, -0.55, 0.174)
  }
}

export function arms(b: Body, a: WeaponSurfaces) {
  const { model, bone, hands } = b
  const flex = deltoid(b)
  const halo = haloMap()
  const sword = blade(a)
  const sheath = scabbard(a)
  const water = flask(a)
  model.add(water.bottle)
  b.chest.add(keeper(a))
  b.pelvis.add(sheath)
  const pivot = new T.Group()
  const wristL = v(),
    wristR = v(),
    swordHold = v(),
    p = v(),
    slack = v(),
    aim = q(),
    swordQ = q(),
    twist = q(),
    handQ = q()
  const left = chain(model, bone('ShoulderL'), bone('ElbowL'), bone('WristL'), true)
  const right = chain(model, bone('ShoulderR'), bone('ElbowR'), bone('WristR'), true)
  const collarL = bone('ClavicleL'),
    collarR = bone('ClavicleR')
  const quiver = bone('Quiver')
  const poleL = v(),
    poleR = v()
  // Seat the draw fingers against the RPG jaw. The grip and the arrow move with the hand.
  const restEye = v()
    .fromArray(fit.eye)
    .add(v(0.00255, -0.0012, 0))
  // The original bow solver seats the hands, flexes both limbs and moves the nock.
  const adapter: Pick<Archer, 'root' | 'pose' | 'measure'> = {
    root: pivot,
    pose(_dt, _t, pitch, handle, anchor, slope, _draw, _kick, since, _look, orientation, tilt, hookPitch) {
      aim.setFromAxisAngle(x, pitch)
      hands.pose(
        orientation!,
        p.copy(handle).applyQuaternion(aim),
        slack.copy(anchor).applyQuaternion(aim),
        since,
        slope,
        tilt,
        hookPitch,
      )
    },
    measure() {
      const where = (n: T.Object3D) => n.getWorldPosition(v()).toArray()
      return {
        eye: where(b.head.skull),
        grip: where(handL),
        hook: where(handR),
        leftWrist: where(bone('WristL')),
        rightWrist: where(bone('WristR')),
        leftElbow: where(bone('ElbowL')),
        rightElbow: where(bone('ElbowR')),
      }
    },
  }
  const bow = createWeapon(model, halo, a, adapter)
  const arrow = pivot.getObjectByName('Divine arrow')!
  const glow = bow.arrowLight
  glow.color.setHex(0xffc47c)
  glow.distance = 1.16
  glow.decay = 1.26
  const nock = new T.Object3D(),
    point = new T.Object3D()
  point.position.y = arrowLength
  arrow.add(nock, point)
  // Texture and mesh requests may finish in either order. Only the hook has finger morph targets.
  const handL = hands.group.getObjectByName('grip') as T.Mesh
  const handR = hands.group.getObjectByName('hook') as T.Mesh
  const swordHand = handL.clone()
  swordHand.scale.x = -1
  sword.root.add(swordHand)
  const open = handR.clone()
  open.scale.x = -1
  open.morphTargetInfluences = atEase.slice()
  const off = v(-0.035, -0.026, 0.133)
  const posed = v(),
    swing = q(),
    sheathed = v(),
    rack = q(),
    target = v()
  const carryPoint = v(),
    carryRotation = q(),
    mountPoint = v(),
    mountRotation = q()
  const sampleAt: number[] = Array(7)
  let equipped = false,
    released = false,
    recovery = reloadTime,
    shoulder = 0,
    holster = 0
  // Keep the real power stroke. The hand settles before the next 480 ms attack.
  const clock = (t: number) => t + (reloadTime - 0.448) * smooth(t, 0.112, 0.448)
  model.add(sword.root, open)

  function graspLeft(position: T.Vector3, orientation: T.Quaternion, amount: number) {
    handL.quaternion.copy(orientation)
    wristL.lerp(target.copy(grip).applyQuaternion(orientation).add(position), amount)
    handL.visible = amount > 0.736
    open.visible = !handL.visible
    if (handL.visible) handL.position.copy(wristL).sub(p.copy(grip).applyQuaternion(orientation))
    else {
      open.quaternion.slerp(orientation, amount)
      open.position.copy(wristL).sub(p.copy(off).applyQuaternion(open.quaternion))
    }
  }
  function pose(
    m: HeroMotion,
    phase: number,
    weight: number,
    bob: number,
    tuck: number,
    settled: number,
    down: number,
    lift: number,
  ) {
    const { time, dt, action } = m
    // Both rear attachments pivot on their saddles during a shoulder roll.
    quiver.rotation.z = -0.601 * tuck
    const battle = action === 'draw' || action === 'release'
    const held = action === 'guard' || action === 'parry'
    const lower = Math.max(settled, down)
    const resting = action === 'rest' || settled > 0.03
    const shooting =
      (m.weapon === 'bow' && !held && !resting && action !== 'roll' && action !== 'down' && action !== 'heal') || battle
    const stowed = shooting || resting || m.weapon === 'travel'
    // The hands reach the hilt and the saddle before the two weapons change places.
    const attacking = action === 'cut' || action === 'reverse' || action === 'heavy'
    const duration = battle ? 0.127 : attacking ? 0.139 : held || action === 'roll' ? 0.117 : resting ? 0.314 : 0.736
    const travel = dt / duration
    // Start with the chosen weapon in hand, including the first frame of the portrait.
    if (!equipped) {
      shoulder = Number(shooting)
      holster = Number(stowed)
      equipped = dt > 0
    }
    shoulder = T.MathUtils.clamp(shoulder + (shooting ? travel : -travel), 0, 1)
    // Return the sword before the torso turns all the way into the shot.
    holster = T.MathUtils.clamp(holster + (battle ? dt / 0.094 : stowed ? travel : -travel), 0, 1)
    if (battle && m.age >= 0.135) shoulder = holster = 1
    if (attacking && m.age > 0.14) shoulder = holster = 0
    const transfer = smooth(shoulder, 0.128, 1)
    const grasp = smooth(shoulder, 0, 0.423)
    const insert = smooth(holster, 0.337, 0.871)
    const releaseGrip = smooth(holster, 0.552, 0.989)
    b.palms.visible = false
    if (action === 'release' && !released) {
      bow.fire(m.draw)
      recovery = 0
    }
    released = action === 'release'
    const pitch = m.pitch * lift
    const line = p.set(0, Math.sin(pitch), -Math.cos(pitch))
    pivot.quaternion.identity()
    const step = recovery < reloadTime ? clock(recovery + dt) - clock(recovery) : dt
    recovery += dt
    bow.align(step, time, line, battle && !released ? m.draw : 0, undefined, battle && !released ? 1 : 0)
    // Align the same rest frame with the jaw under the moving neck.
    locate(b.head.skull, model, posed.setScalar(0))
    pivot.position.copy(posed).sub(slack.copy(restEye).applyQuaternion(aim))
    const carrying = grasp > 0.999
    const clearance = smooth(weight, 0, 1) * smooth(transfer, 0.74, 1)
    // When the sword stays on the belt, lift the lower limb over the scabbard.
    const overBelt = smooth(holster - shoulder, 0.267, 0.437) * Math.sin(Math.PI * transfer)
    if (action !== 'draw') {
      arrow.visible = false
      glow.intensity = 0
    } else {
      // The luminous shaft lights the fingers and jaw as Rama draws it back.
      glow.position
        .set(0, arrowLength * 0.52, 0)
        .applyQuaternion(arrow.quaternion)
        .add(arrow.position)
      glow.intensity = 0.025 + 0.49 * m.draw * m.draw
    }
    if (!battle || lift < 1) {
      const chestPosition = locate(b.chest, model, p.setScalar(0), rack)
      sheathed.set(0.046, -0.107, 0.324).applyQuaternion(rack).add(chestPosition)
      swing.setFromEuler(e.set(-0.086, 0, 0.701 + 0.957 * tuck, 'XYZ'))
      swing.multiply(twist.setFromAxisAngle(up, -1.236 * tuck)).premultiply(rack)
      // Move the bow outside the rising knee. Lead with the grip to clear the pommel.
      const stride = Math.sin(phase * tau) * weight
      carryPoint.set(
        -0.225 - 0.17 * clearance,
        1.237 + bob + 0.024 * stride + 0.03 * clearance,
        -0.474 - 0.06 * clearance - 0.175 * Math.sin(Math.PI * clearance),
      )
      carryRotation.setFromEuler(
        e.set(0.109 - 0.046 * stride + 0.1 * clearance, 0.296 + 0.11 * clearance, -0.029 - 0.16 * clearance, 'YXZ'),
      )
      sheathed.lerp(carryPoint, transfer)
      // Move the string past the pommel before the lower limb swings around the hip.
      const arc = Math.sin(Math.PI * transfer)
      const sweep = Math.sin(tau * transfer)
      sheathed.x -= 0.545 * arc + 0.19 * sweep + 0.075 * overBelt
      sheathed.z -= 0.245 * arc - 0.249 * sweep
      sheathed.y += 0.21 * arc + 0.244 * overBelt
      swing.slerp(carryRotation, transfer)
      handQ.copy(handL.quaternion).invert()
      pivot.quaternion.multiplyQuaternions(swing, handQ)
      pivot.quaternion.slerp(identity, lift)
      const mount = slack.copy(handL.position).applyQuaternion(pivot.quaternion)
      sheathed.sub(mount)
      pivot.position.lerp(sheathed, 1 - lift)
    }
    handL.position.applyQuaternion(pivot.quaternion).add(pivot.position)
    handL.quaternion.premultiply(pivot.quaternion)
    // Roll the wrist around the handle as the bow returns to the saddle.
    if (grasp && lift < 1) handL.rotateY((2.197 * smooth(1 - transfer, 0.04, 0.91) + 0.17 * clearance) * (1 - lift))
    handR.position.applyQuaternion(pivot.quaternion).add(pivot.position)
    handR.quaternion.premultiply(pivot.quaternion)
    handL.visible = carrying
    handR.visible = releaseGrip > 0.204
    swordHand.visible = !handR.visible
    open.visible = !carrying
    const swingOut = smooth(holster, 0, 0.338) * (1 - insert)
    sheath.position.set(-0.303, 0.067, -0.188)
    sheath.rotation.set(
      2.158 - 0.248 * lower - 0.453 * tuck + 0.129 * swingOut,
      -0.163 - 1.236 * tuck - 0.775 * swingOut,
      0.034,
      'YXZ',
    )
    const moving = Math.cos(tau * (phase - 0.093)) * weight
    // The wrists swing around the shoulders. A sprint draws the arms closer to the chest.
    const run = smooth(Math.hypot(m.forward, m.side), 3.42, 6.58) * weight
    const reach = 0.588 - 0.044 * weight - 0.069 * run
    const swingR = 0.155 + 0.14 * weight + 0.517 * moving
    const swingL = 0.085 + 0.19 * weight - 0.517 * moving
    const leap = action === 'jump' && !m.grounded ? smooth(1 - Math.abs(m.vertical) / jumpSpeed, 0, 0.85) : 0
    const guard = held ? smooth(m.age, 0, 0.113) : 0
    if (carrying) {
      wristL.copy(grip).applyQuaternion(handL.quaternion).add(handL.position)
    } else {
      wristL.set(-0.401 - 0.015 * weight, 1.435 + bob - (reach - 0.035) * Math.cos(swingL), -reach * Math.sin(swingL))
      wristL.lerp(target.set(-0.476, 1.295 + bob, -0.465), leap)
      wristL.lerp(target.set(-0.207, 1.226 + bob, -0.453), guard)
      wristL.lerp(target.set(-0.319, 0.842, -0.491), tuck)
      wristL.lerp(target.set(-0.306, 0.721, -0.338), lower)
      open.rotation.set(swingL - 1.417 + 0.206 * weight + 0.39 * guard, 0.094, 0.105, 'YXZ')
      if (grasp > 0) {
        wristL.lerp(target.copy(grip).applyQuaternion(handL.quaternion).add(handL.position), grasp)
        wristL.x -= 0.213 * Math.sin(grasp * Math.PI)
        open.quaternion.slerp(handL.quaternion, grasp)
      }
      open.position.copy(wristL).sub(p.copy(off).applyQuaternion(open.quaternion))
    }
    // The same handle drives the visible fingers and the world-space blade segment.
    const animation = action === 'cut' ? slash : action === 'reverse' ? reverse : action === 'heavy' ? heavy : null
    if (animation) {
      sample(animation, m.phase, sampleAt)
      const [, px, py, pz, yaw, angle, bank] = sampleAt
      swordHold.set(px, py + bob, pz)
      swordQ.setFromEuler(e.set(angle - Math.PI / 2, -yaw, bank, 'YXZ'))
    } else {
      swordHold.copy(rest)
      swordHold.x += 0.054 * weight
      swordHold.y += bob + 0.21 * weight + 0.106 * Math.abs(moving)
      swordHold.z -= 0.204 * moving
      const recoil = action === 'hurt' ? Math.sin(m.phase * Math.PI) : 0
      const heal = action === 'heal' ? Math.sin(m.phase * Math.PI) : 0
      swordHold.lerp(p.set(-0.082, 1.328 + bob - 0.183 * recoil, -0.49), guard)
      swordHold.lerp(p.set(0.388, 0.762, -0.084), tuck)
      swordHold.lerp(p.set(0.298, 0.632, -0.311), lower)
      swordQ.setFromEuler(e.set(-1.677 + 0.87 * weight + 0.313 * recoil, -0.344 - 0.292 * weight, 0.135, 'YXZ'))
      swordQ.slerp(twist.setFromEuler(e.set(-0.213, 0.142, 0.814, 'YXZ')), guard)
      swordQ.slerp(twist.setFromEuler(e.set(-1.57, -1.57, -0.16, 'YXZ')), tuck)
      swordQ.slerp(twist.setFromEuler(e.set(-1.747, -0.332, -0.36, 'YXZ')), lower + heal * (1 - lower))
    }
    if (holster > 0) {
      // Draw the blade through the mouth of the sheath. The belt loop pivots with it.
      locate(sheath, model, mountPoint.set(0, -0.896 * (1 - insert), 0), mountRotation)
      const pull = smooth(holster, 0, 0.328)
      swordHold.lerp(mountPoint, pull)
      swordQ.slerp(mountRotation, pull)
    }
    sword.root.position.copy(swordHold)
    sword.root.quaternion.copy(swordQ)
    wristR.copy(knuckles).applyQuaternion(swordQ).add(swordHold)
    if (releaseGrip > 0) {
      const hold = action === 'draw' ? lift : released ? 1 - smooth(m.phase, 0.266, 0.91) : 0
      const keys = handR.morphTargetInfluences!
      for (let i = 0; i < keys.length - 1; i++) keys[i] *= hold
      keys[keys.length - 1] = 1 - hold
      const relaxed = twist.setFromEuler(e.set(swingR - 1.42 + 0.201 * weight, 0.02 + 0.107 * weight, -0.115, 'YXZ'))
      carryPoint.set(0.324, 1.435 + bob - reach * Math.cos(swingR), -reach * Math.sin(swingR))
      carryPoint.lerp(target.set(0.496, 1.132 + bob, 0.148), leap)
      carryPoint.lerp(target.copy(hook).applyQuaternion(handR.quaternion).add(handR.position), hold)
      carryPoint.x += 0.155 * Math.sin(Math.PI * hold)
      wristR.lerp(carryPoint, releaseGrip)
      wristR.z -= 0.214 * Math.sin(Math.PI * releaseGrip)
      handR.quaternion.slerp(relaxed, 1 - hold)
      handR.position.copy(wristR).sub(p.copy(hook).applyQuaternion(handR.quaternion))
    }
    const assist =
      (action === 'heavy' ? smooth(m.phase, 0.034, 0.221) * (1 - smooth(m.phase, 0.612, 0.867)) : guard) * (1 - holster)
    if (assist > 0) graspLeft(handL.position.set(0, -0.097, 0).applyQuaternion(swordQ).add(swordHold), swordQ, assist)
    const grab = water.pose(b, action === 'heal' ? m.phase : 0)
    if (grab > 0) graspLeft(water.bottle.position, water.bottle.quaternion, grab)
    if (resting) {
      const prayer = smooth(settled, 0.014, 0.933)
      wristL.lerp(locate(b.chest, model, p.set(-0.058, 0.018, -0.286)), prayer)
      wristR.lerp(locate(b.chest, model, p.set(0.052, 0.018, -0.286)), prayer)
      b.palms.visible = prayer > 0.932
      handR.visible = !b.palms.visible && !swordHand.visible
      open.visible = !b.palms.visible
      if (!b.palms.visible) {
        handR.quaternion.slerp(twist.setFromEuler(e.set(1.174, 0.199, -0.416)), prayer)
        open.quaternion.slerp(twist.setFromEuler(e.set(1.174, -0.199, 0.416)), prayer)
        open.position.copy(wristL).sub(p.copy(off).applyQuaternion(open.quaternion))
        handR.position.copy(wristR).sub(p.copy(hook).applyQuaternion(handR.quaternion))
      }
    }
    const load = lift * m.draw
    // Let the shoulder blade follow the sword hand as it crosses the chest strap.
    const reachHilt = smooth(holster, 0, 0.185) * (1 - smooth(holster, 0.821, 1))
    const across = smooth(-wristR.x, -0.29, 0.25) * (Number(attacking) + reachHilt)
    const liftArc = Math.sin(Math.PI * lift)
    const follow = 0.5 * across + 0.51 * liftArc * smooth(1 - holster, 0, 0.16)
    collarR.rotation.set(0.26 * pitch, follow - 0.371 * load, -0.053 * load, 'YXZ')
    collarL.rotation.set(0.361 * pitch, -0.036 * load - 0.2 * assist, 0, 'YXZ')
    poleL.set(-0.325, -Math.sin(swingL), Math.cos(swingL)).lerp(target.set(-0.379, -0.693, 0.942), transfer)
    poleR.set(0.566, -0.98, 0.671).lerp(target.set(0.39, -Math.sin(swingR), Math.cos(swingR)), releaseGrip)
    poleL.lerp(target.set(-1, -0.24, 0.011).applyQuaternion(aim), lift)
    poleR.lerp(target.set(0.16, -0.141, 1).applyQuaternion(aim), lift)
    poleL.lerp(target.set(-0.94, -0.61, -0.653), assist)
    poleR.lerp(target.set(0.91, -0.68, -0.674), Math.max(assist, smooth(-wristR.x, -0.167, 0.071) * (1 - lift)))
    poleR.z = lerp(poleR.z, Math.min(-0.618, poleR.z), reachHilt)
    // Guide the elbow outside the rib cage as the hand reaches behind the shoulder.
    if (shoulder > 0 && shoulder < 1) poleL.lerp(target.set(-1.11, -0.5, -0.41), Math.sin(Math.PI * shoulder))
    poleL.addScaledVector(target.set(0.59, 2.32, 1.27), overBelt)
    if (grab > 0) poleL.lerp(target.set(-1, -1, -0.373), grab)
    // Preserve the palm contact while the elbows clear the diagonal fold of the sash.
    if (settled > 0) {
      poleL.lerp(target.set(-0.64, -1, -0.27), settled)
      poleR.lerp(target.set(0.64, -1, -0.27), settled)
    }
    left.solve(wristL, poleL)
    right.solve(wristR, poleR)
    flex()
  }
  const identity = q(),
    e = new T.Euler()
  return {
    pose,
    base: sword.base,
    tip: sword.tip,
    nock,
    point,
    dispose() {
      halo.dispose()
    },
  }
}
