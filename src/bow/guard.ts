import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { vec, tau } from './art'
import type { Fireball, Impact } from './physics'
import { deckHeight } from './physics'
import { Batch, jewel, rod, turn } from './shape'
import type { Surfaces } from './surfaces'

function buckler({ leather, gold, relief, wood, gem }: Surfaces) {
  const b = new Batch()
  b.add(
    wood,
    turn(
      [
        [-0.01, 0.003],
        [-0.01, 0.39],
        [0, 0.42],
        [0.036, 0.404],
        [0.067, 0.28],
        [0.083, 0.001],
      ],
      48,
    ).rotateX(Math.PI / 2),
    0x63352b,
  )
  for (const side of [-1, 1]) {
    b.add(
      leather,
      turn(
        [
          [0, 0.37],
          [0.014, 0.313],
          [0.022, 0.19],
          [0.028, 0.015],
        ],
        42,
      )
        .rotateX((side * Math.PI) / 2)
        .translate(0, 0, side > 0 ? 0.069 : -0.022),
      0xca9372,
    )
    b.add(
      relief,
      turn(
        [
          [-0.025, 0.401],
          [0.008, 0.452],
          [0.04, 0.4],
        ],
        48,
      ).rotateX((side * Math.PI) / 2),
      0xfcc387,
      11,
      1,
    )
    for (const r of [0.21, 0.37, 0.42])
      b.add(gold, new T.TorusGeometry(r, 0.012, 8, 48).translate(0, 0, 0.047 * side), 0xd49f66)
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16
      b.add(gold, jewel(vec(Math.cos(a) * 0.39, Math.sin(a) * 0.39, 0.054 * side), 0.014), 0xf7dd90)
    }
    b.add(gold, jewel(vec(0, 0, 0.093 * side), 0.134, 0.134, 0.093), 0xeeaa51)
    b.add(gem, jewel(vec(0, 0, 0.163 * side), 0.071, 0.071, 0.049), 0x094b4a)
  }
  b.add(leather, rod(vec(-0.11, 0, -0.16), vec(0.11, 0, -0.16), 0.02, 0.02))
  return b.build('Vanara shield')
}

// The sole stays on its original stone as the defender lowers his weight behind the shield.
function planted(hip: T.Bone, knee: T.Bone, foot: T.Bone, side: number) {
  const upper = knee.position.length(),
    lower = foot.position.length()
  const thigh = knee.position.clone().normalize(),
    shin = foot.position.clone().normalize()
  const end = vec(side * 0.222, 0.096, side * 0.11)
  return (height: number) => {
    const reach = end.clone().sub(hip.position)
    reach.y -= height
    const distance = Math.min(upper + lower - 0.001, reach.length())
    const axis = reach.normalize()
    const pole = vec(side * 0.27, 0, 1)
    pole.addScaledVector(axis, -pole.dot(axis)).normalize()
    const along = (upper * upper + distance * distance - lower * lower) / (2 * distance)
    const upperLeg = pole
      .multiplyScalar(Math.sqrt(Math.max(0, upper * upper - along * along)))
      .addScaledVector(axis, along)
    const lowerLeg = axis.multiplyScalar(distance).sub(upperLeg)
    hip.quaternion.setFromUnitVectors(thigh, upperLeg.normalize())
    knee.quaternion.setFromUnitVectors(shin, lowerLeg.normalize().applyQuaternion(hip.quaternion.clone().invert()))
    foot.quaternion.multiplyQuaternions(hip.quaternion, knee.quaternion).invert()
  }
}

export function guards(scene: T.Scene, s: Surfaces) {
  const shield = buckler(s)
  const models = [s.vanara, clone(s.vanara)]
  const actors = models.map((model, i) => {
    const side = i ? -1 : 1
    const joints: Record<string, T.Bone> = {}
    model.traverse((node) => {
      if (node instanceof T.Bone) joints[node.name] = node
      if (!(node instanceof T.SkinnedMesh)) return
      node.castShadow = node.receiveShadow = true
      node.frustumCulled = false
      const mat = node.material as T.MeshStandardMaterial
      if (mat.name === 'silk') {
        const dye = mat.clone()
        dye.color.setHex(i ? 0xffc467 : 0xfe5428)
        dye.roughness = 0.57
        node.material = dye
      } else if (mat.name === 'fur' || mat.name === 'mane') {
        mat.normalMap = s.leather.normalMap
        mat.normalScale.setScalar(0.35)
        mat.roughness = 0.83
      }
    })
    const plate = shield.clone()
    const shieldArm = side > 0 ? 'R' : 'L'
    const elbow = joints['Elbow' + shieldArm]
    elbow.add(plate)
    const legs = [
      planted(joints.KneeBaseR, joints.KneeR, joints.FootR, -1),
      planted(joints.KneeBaseL, joints.KneeL, joints.FootL, 1),
    ]
    model.scale.setScalar(i ? 0.87 : 0.96)
    model.position.set(side * (i ? 2.05 : 1.83), deckHeight - 0.00245 * model.scale.y, -5.49 - (i ? 0.19 : 0))
    model.rotation.y = Math.PI + side * 0.29
    scene.add(model)
    let weight = 0.32,
      spring = 0,
      shock = 0,
      look = 0
    return {
      hit(e: Impact) {
        const d = e.point.distanceTo(model.position)
        if (d < 14) shock = Math.max(shock, Math.exp(-d * 0.17))
      },
      update(dt: number, t: number, balls: Fireball[]) {
        let danger = 0,
          angle = 0
        for (const b of balls) {
          const distance = b.position.distanceTo(model.position)
          const attention = 1 / (1 + distance * 0.069)
          if (attention > danger) {
            danger = attention
            angle = Math.atan2(model.position.x - b.position.x, Math.max(1, model.position.z - b.position.z))
          }
        }
        const breath = Math.sin(t * 2.43 + i * 1.53)
        const target = Math.min(1, 0.086 + 0.09 * i + danger * 0.69 + shock * 0.87)
        spring += (125 * (target - weight) - 18 * spring) * dt
        weight += spring * dt
        shock *= Math.exp(-dt * 3.82)
        look = T.MathUtils.damp(look, angle - side * 0.23, 9, dt)
        const hips = joints.Hips
        hips.position.y = 0.804 - 0.168 * weight + 0.005 * breath
        for (const plant of legs) plant(hips.position.y)
        joints.Chest.rotation.set(
          0.043 + 0.176 * weight - 0.19 * shock + 0.014 * breath,
          0.29 * look,
          0.061 * side * weight,
        )
        joints.Head.rotation.set(
          -0.104 - 0.36 * danger + 0.25 * shock,
          0.54 * look + 0.032 * Math.sin(t * 1.22 + i),
          0.027 * breath,
        )
        for (const label of ['R', 'L']) {
          const arm = joints['Arm' + label],
            forearm = joints['Elbow' + label]
          const sign = label === 'L' ? 1 : -1
          if (label === shieldArm) {
            arm.rotation.set(-0.36 - 0.83 * weight + 0.034 * breath, side * (0.16 + 0.59 * weight), 0.044 * sign)
            forearm.rotation.set(-1.09 - 0.23 * weight, 0, -0.11 * sign)
          } else {
            arm.rotation.set(0.22 + 0.21 * shock, 0, -0.098 * sign)
            forearm.rotation.set(-0.51 - 0.97 * weight, 0, -0.15 * sign)
          }
        }
        const arm = joints['Arm' + shieldArm]
        const rotation = new T.Quaternion().setFromEuler(
          new T.Euler(-0.26 - 0.59 * weight, -side * (0.82 - 0.53 * weight), 0.26 * side),
        )
        plate.quaternion.multiplyQuaternions(arm.quaternion, elbow.quaternion).invert().multiply(rotation)
        plate.position.set(-side * 0.062, -0.241, 0.013).add(vec(0, 0, 0.152).applyQuaternion(plate.quaternion))
        for (let j = 0; j < 6; j++)
          joints['Tail' + j].rotation.set(
            0.025 * breath + 0.05 * weight,
            0.085 * Math.sin(t * 2.65 + i - j * 0.8) - 0.045 * side,
            0,
          )
        for (let j = 0; j < 4; j++)
          joints['Sash' + j].rotation.set(0.067 * Math.sin(t * 7.4 + j), 0.18 + 0.071 * Math.sin(t * 4.63 - j), 0)
      },
    }
  })
  return {
    hit(e: Impact) {
      for (const guard of actors) guard.hit(e)
    },
    update(dt: number, t: number, balls: Fireball[]) {
      for (const guard of actors) guard.update(dt, t, balls)
    },
  }
}
