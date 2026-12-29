import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { DECK, PI, seeded, v, type Materials } from './materials'
import { soleOf } from './support'
import { stepOn } from './dynamics'
import type { Gait, Landing, Plant } from './passage'
import type { Wake } from './ripples'
import type { Host } from '../game'

function fibers(cloth = false) {
  const n = 256
  const data = new Uint8Array(n * n * 4)
  const random = seeded(81)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = 4 * (x + n * y),
        strand = Math.sin(x * 2.73 + 0.09 * y + 4.16 * Math.sin(y * 0.038 + x * 0.18))
      data[k] = 120 + strand * 61 + random() * 12
      data[k + 1] = 119 + random() * 19
      data[k + 2] = 242
      if (cloth) {
        const thread = 0.81 + random() * 0.127 + 0.04 * Math.sin((x + y) * PI * 0.5)
        const border = (x > 4 && x < 10) || (x > 245 && x < 251)
        data[k] = 255 * thread
        data[k + 1] = Math.min(255, (border ? 319 : 238) * thread)
        data[k + 2] = (border ? 183 : 235) * thread
      }
      data[k + 3] = 255
    }
  const map = new T.DataTexture(data, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.anisotropy = 4
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

export function vanaras(scene: T.Scene, asset: Materials) {
  const nap = fibers(),
    weave = fibers(true)
  const skeletons = new Set<T.Skeleton>()
  const members = Array.from({ length: 3 }, (_, index) => {
    const actor = index === 0 ? asset.vanara : clone(asset.vanara)
    actor.name = 'Runner ' + index
    const bone: Record<string, T.Bone> = {}
    actor.traverse((node) => {
      if (node instanceof T.Bone) bone[node.name] = node
      if (!(node instanceof T.SkinnedMesh)) return
      node.castShadow = node.receiveShadow = true
      node.frustumCulled = false
      skeletons.add(node.skeleton)
      const material = node.material as T.MeshStandardMaterial
      if (material.name === 'silk' || material.name === 'mane') {
        const hair = material.name === 'mane'
        const fabric = new T.MeshPhysicalMaterial({
          name: material.name,
          side: material.side,
          vertexColors: material.vertexColors,
          color: hair ? 0xfff7ee : [0xdafbea, 0xb6f7f9, 0xe0c48a][index],
          roughness: hair ? 0.54 : 0.681,
          sheen: hair ? 0.41 : 0.33,
          sheenRoughness: hair ? 0.48 : 0.67,
          sheenColor: hair ? 0x775434 : 0xc4885b,
          normalMap: nap,
          map: hair ? null : weave,
        })
        fabric.normalScale.setScalar(hair ? 0.71 : 0.34)
        node.material = fabric
      } else if (material.name === 'fur') {
        material.normalMap = nap
        material.normalScale.setScalar(0.68)
        material.roughness = 0.73
      }
    })
    scene.add(actor)
    return runner(index, actor, bone)
  })
  return { members, dispose: () => skeletons.forEach((s) => s.dispose()) }
}

function ready(index: number): Gait {
  const x = index ? -5.15 : -4.371,
    z = index === 0 ? 0 : index === 1 ? -0.334 : 0.334
  const position = v(x, DECK - 0.008, z)
  const yaw = PI / 2
  const plant = (side: number) => ({
    position: position.clone().add(v(0, 0, -side * 0.056)),
    rotation: new T.Quaternion().setFromAxisAngle(v(0, 1, 0), yaw),
  })
  return { position, yaw, feet: [plant(-1), plant(1)], phase: 0, speed: 0, bank: 0, acceleration: 0 }
}

function leg(side: number, hip: T.Bone, knee: T.Bone, foot: T.Bone) {
  const upper = knee.position.length(),
    lower = foot.position.length()
  const thighAxis = knee.position.clone().normalize(),
    shinAxis = foot.position.clone().normalize()
  const axis = v(0, 0, 0),
    pole = v(0, 0, 0),
    rotation = new T.Quaternion()
  const sole = v(side * 0.017, -0.092, 0.071)
  let previous: Landing | undefined
  const target = v(0, 0, 0),
    position = v(0, 0, 0),
    orientation = new T.Quaternion()
  let error = 0
  function prepare(plant: Plant, hips: T.Bone, actor: T.Object3D, scale: number) {
    const local = rotation.multiplyQuaternions(actor.quaternion, hips.quaternion).invert()
    orientation.multiplyQuaternions(local, plant.rotation)
    position.copy(plant.position)
    target
      .copy(position)
      .sub(actor.position)
      .applyQuaternion(local)
      .divideScalar(scale)
      .sub(axis.copy(sole).applyQuaternion(orientation))
      .sub(hip.position)
    if (!plant.contact) return Infinity
    // Lower the pelvis before the planted knee approaches full extension.
    return target.y + Math.sqrt(Math.max(0, (upper + lower - 0.002) ** 2 - target.x * target.x - target.z * target.z))
  }
  function solve(hips: T.Bone) {
    target.y -= hips.position.y
    const distance = T.MathUtils.clamp(target.length(), 0.061, upper + lower - 0.001)
    axis.copy(target).normalize()
    // The knee bends toward travel. Solve its height with the two fixed bone lengths.
    pole.set(side * 0.11, 0, 1).applyQuaternion(orientation)
    pole.addScaledVector(axis, -pole.dot(axis)).normalize()
    const along = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance)
    const kneeAt = pole.multiplyScalar(Math.sqrt(Math.max(0, upper ** 2 - along ** 2))).addScaledVector(axis, along)
    const rest = axis.multiplyScalar(distance).sub(kneeAt)
    hip.quaternion.setFromUnitVectors(thighAxis, kneeAt.normalize())
    knee.quaternion.setFromUnitVectors(
      shinAxis,
      rest.normalize().applyQuaternion(rotation.copy(hip.quaternion).invert()),
    )
    foot.quaternion.multiplyQuaternions(hip.quaternion, knee.quaternion).invert().multiply(orientation)
    const ankle = knee.position
      .clone()
      .applyQuaternion(hip.quaternion)
      .add(foot.position.clone().applyQuaternion(knee.quaternion).applyQuaternion(hip.quaternion))
    error = ankle.distanceTo(target)
  }
  function contact(mark: Landing | undefined) {
    const hit = mark && mark !== previous
    previous = mark
    return hit
  }
  return {
    prepare,
    solve,
    contact,
    position,
    foot,
    sole,
    state: () => ({ planted: !!previous, tile: previous?.stone?.index, error: +error.toFixed(6) }),
  }
}

function runner(index: number, actor: T.Object3D, bone: Record<string, T.Bone>) {
  const legs = [leg(-1, bone.KneeBaseR, bone.KneeR, bone.FootR), leg(1, bone.KneeBaseL, bone.KneeL, bone.FootL)]
  const rest = ready(index)
  const scale = index === 0 ? 0.36 : 0.321
  const footprints = legs.map((l) => soleOf(actor, l.foot, l.sole, scale))
  let lean = 0,
    turn = 0,
    weight = 0
  const scarf = new Float32Array(4),
    flutter = new Float32Array(4)
  const tail = new Float32Array(6),
    sway = new Float32Array(6)
  let contacts = 0,
    worst = 0
  function pose(time: number, dt: number, plan: Gait | undefined, visibility: number, host: Host, wake: Wake) {
    const state = plan ?? rest
    const speed = Math.min(1, state.speed / 2.24)
    const phase = state.phase
    const breath = Math.sin(time * 2.68 + index * 0.94)
    const stride = Math.cos(phase) * speed
    const response = 1 - Math.exp(-dt * 12)
    turn += (state.bank * speed - turn) * response
    lean += (speed * 0.257 + state.acceleration * 0.025 - lean) * response
    weight += (speed + 0.42 * Math.abs(state.acceleration) - weight) * response
    actor.scale.setScalar(scale * visibility)
    actor.position.copy(state.position)
    actor.rotation.y = state.yaw
    bone.Hips.rotation.set(0, stride * 0.096, 0)
    const hips = bone.Hips
    hips.position.y = 0.832 + breath * 0.003 - speed * (0.055 + 0.082 * Math.cos(phase * 2))
    for (let j = 0; j < 2; j++) {
      const mark = state.feet[j].contact
      const contact = legs[j].contact(mark)
      hips.position.y = Math.min(hips.position.y, legs[j].prepare(state.feet[j], hips, actor, scale))
      if (mark?.stone) {
        const s = mark.stone,
          p = state.feet[j].position
        s.motion.load += 1.62 + speed * 0.698
        if (contact) {
          contacts++
          stepOn(s, p.x, p.z, 0.074 + state.speed * 0.061)
          if (index === 0) {
            host.sound('step', 0.91 + j * 0.148 + state.speed * 0.044)
            wake.displace(s.x, s.z, 0.064 + speed * 0.069, time)
          }
        }
      }
    }
    for (const l of legs) {
      l.solve(hips)
      const result = l.state()
      if (result.planted) worst = Math.max(worst, result.error * scale)
    }
    bone.Chest.rotation.set(0.038 + 0.018 * breath + lean, -0.318 * stride, -turn * 0.41 + 0.027 * stride)
    bone.Head.rotation.set(
      -0.068 - 0.61 * lean,
      0.155 * stride + turn * 0.27 + 0.082 * Math.sin(time * 1.26 + index),
      turn * 0.161,
    )
    for (const label of ['R', 'L']) {
      const sign = label === 'L' ? 1 : -1
      bone['Arm' + label].rotation.set(
        0.13 + 0.58 * speed - sign * stride * 0.716 + 0.04 * breath,
        -sign * speed * 0.156,
        -0.253 * sign + 0.064 * turn,
      )
      bone['Elbow' + label].rotation.set(-0.25 - 0.976 * speed, 0, -0.083 * sign)
    }
    for (let j = 0; j < 6; j++) {
      const target = (j ? tail[j - 1] * 0.74 : -turn * 0.29) + Math.sin(time * 2.68 - j * 0.74 + index) * 0.062
      sway[j] += ((target - tail[j]) * 141 - sway[j] * 13.1) * dt
      tail[j] += sway[j] * dt
      bone['Tail' + j].rotation.set(
        0.033 * breath - 0.032 * weight + 0.036 * stride,
        tail[j],
        0.018 * Math.sin(phase * 2 + j),
      )
    }
    for (let j = 0; j < 4; j++) {
      const wind = 0.092 * Math.sin(time * 7.73 + 0.22 * actor.position.x - index - j * 0.83)
      const target = (j ? scarf[j - 1] * 0.47 : 0.219 * speed) + wind - 0.026 * weight + 0.077 * stride
      flutter[j] += ((target - scarf[j]) * 205 - flutter[j] * 11.7) * dt
      scarf[j] += flutter[j] * dt
      bone['Sash' + j].rotation.set(scarf[j], 0.113 * Math.sin(time * 4.31 + j * 1.98) - turn * 0.182, 0)
    }
  }
  return {
    actor,
    pose,
    footprints,
    feet: legs.map((l) => l.position),
    state: () => ({
      x: +actor.position.x.toFixed(4),
      z: +actor.position.z.toFixed(4),
      contacts,
      feet: legs.map((l) => l.state()),
      maxPlantError: +worst.toFixed(6),
    }),
  }
}
