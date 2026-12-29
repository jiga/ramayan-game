import * as T from 'three'
import { chain, locate, type Body } from '../hero/body'
import { feet } from '../hero/feet'
import { sash } from '../hero/silk'
import { vec as v } from '../../bow/art'
import type { HeroMotion } from '../contract'
import type { Person } from './likeness'
import fit from '../../rama/fit.json'

const up = v(0, 1, 0)
const { clamp } = T.MathUtils

// Use the archer's actual wrist sockets. The fingers carry the prop, or meet at the sternum.
function gesture(actor: Body, role: Person) {
  const { model, bone, hands, palms } = actor
  const prayer = role === 'ayodhya',
    elder = role === 'hermitage',
    king = role === 'lanka'
  const left = chain(model, bone('ShoulderL'), bone('ElbowL'), bone('WristL'), true)
  const right = chain(model, bone('ShoulderR'), bone('ElbowR'), bone('WristR'), true)
  const grip = hands.group.getObjectByName('grip') as T.Mesh
  const hand = hands.group.getObjectByName('hook') as T.Mesh
  const prop = model.getObjectByName(elder ? 'Sage’s staff' : king ? 'Vibhishana’s gada' : 'Lakshmana’s bow')
  grip.visible = !!prop
  hand.visible = !prayer
  palms.visible = prayer
  const wristL = v(),
    wristR = v(),
    poleL = v(),
    poleR = v(),
    hook = v()
  const gripPoint = v(-0.044, -0.008, 0.099)
  const turn = new T.Quaternion(),
    aim = new T.Euler()
  const distal = v(),
    follow = v()
  function seat(palm: T.Mesh, wrist: T.Vector3, forearm: T.Vector3, bend: number, flex: number) {
    // Share the gesture with the elbow. Only the remaining bend belongs at the wrist.
    distal.set(0, 0, -1).applyQuaternion(palm.quaternion)
    follow.lerpVectors(forearm, distal, bend).normalize()
    palm.quaternion.premultiply(turn.setFromUnitVectors(distal, follow))
    palm.position.copy(wrist).sub(hook.set(0.035 * palm.scale.x, -0.026, 0.133).applyQuaternion(palm.quaternion))
    const w = clamp(flex, 0, 1)
    palm.morphTargetInfluences![0] = w
    palm.morphTargetInfluences![1] = 4 * w * (1 - w)
  }
  return (t: number, listen: number, breath: number) => {
    const rise = Math.sin(1.52 * t)
    const emphasis = listen * (0.66 + 0.25 * rise + 0.09 * Math.sin(t * 3.1))
    if (prayer) {
      locate(actor.chest, model, wristL.set(-0.058, 0.018, -0.286))
      locate(actor.chest, model, wristR.set(0.052, 0.018, -0.286))
      poleL.set(-0.64, -1, -0.27)
      poleR.set(0.64, -1, -0.27)
    } else {
      if (prop) {
        if (king) {
          prop.position.set(-0.424, 0.005, -0.38)
          prop.rotation.set(-0.012 + 0.007 * breath, 0.35, -0.092 + 0.01 * rise, 'ZXY')
          grip.position.set(0, 1.194, 0).applyQuaternion(prop.quaternion).add(prop.position)
        } else if (elder) {
          // The foot of the staff stays planted while the sage leans in.
          prop.position.set(-0.376, 0.002, -0.331)
          prop.rotation.set(-0.015 + 0.007 * breath, 0.4, -0.073 + 0.009 * rise, 'ZXY')
          grip.position.set(0, 1.227, 0).applyQuaternion(prop.quaternion).add(prop.position)
        } else {
          prop.position.set(-0.384, 0.989 + 0.013 * breath, -0.375)
          prop.rotation.set(0.022 + 0.036 * breath, -0.45, 0.338 + 0.023 * rise, 'YXZ')
          grip.position.copy(prop.position)
        }
        grip.quaternion.copy(prop.quaternion).multiply(turn.setFromAxisAngle(up, elder || king ? -0.48 : 0.28))
        wristL.copy(gripPoint).applyQuaternion(grip.quaternion).add(grip.position)
        poleL.set(-0.54, -0.9, 0.81)
      }
      if (elder) {
        // The sage holds the right palm outward at shoulder level. Only a slight sway accompanies speech.
        wristR.set(0.203 - 0.027 * emphasis, 1.351 + 0.043 * emphasis + 0.007 * breath, -0.254 - 0.051 * emphasis)
        hand.rotation.set(1.452 + 0.071 * emphasis, -1.415 + 0.042 * rise, -0.026, 'YXZ')
        poleR.set(0.116, -0.97, 0.24)
      } else {
        // The king offers a palm. The archer brings his hand up from his side.
        const lift = king ? 0.49 + 0.22 * listen + 0.21 * emphasis : 0.115 + 0.53 * listen + 0.256 * emphasis
        const across = king ? 0.225 : 0.202
        wristR.set(0.327 - across * lift - 0.023 * listen, 0.885 + 0.416 * lift + 0.008 * breath, -0.163 - 0.214 * lift)
        wristR.y += listen * 0.013 * Math.cos(3.86 * t)
        hand.rotation.set(-1.347, 0.03, -0.094, 'YXZ')
        aim.set(king ? 0.235 : 0.406, king ? -0.327 : -0.118, king ? -1.463 : -1.19, 'YXZ')
        hand.quaternion.slerp(turn.setFromEuler(aim), lift)
        poleR.set(0.346, -0.91, 0.82 - 0.64 * lift)
      }
    }
    left.solve(wristL, poleL)
    right.solve(wristR, poleR)
    if (!prayer) {
      const flex = elder ? 0.12 - 0.107 * emphasis : king ? 0.45 - 0.27 * emphasis : 0.94 - 0.71 * emphasis
      seat(hand, wristR, right.axis, elder ? 0.68 : 0.48, flex + 0.021 * Math.sin(2.3 * t))
    }
  }
}

export function posture(actor: Body, root: T.Group, role: Person) {
  const phase = role.charCodeAt(0) * 0.037
  const elder = role === 'hermitage'
  const host = actor.model
  const limbs = gesture(actor, role)
  const legs = feet(actor, () => 0)
  const cloth = sash(actor, legs, () => root.position.y)
  const hips = new T.Euler(),
    lean = new T.Euler(),
    chest = new T.Euler()
  const look = new T.Quaternion(),
    angles = new T.Euler()
  const eye = v(),
    gaze = v(),
    facing = new T.Quaternion()
  const still: HeroMotion = {
    time: 0,
    dt: 0,
    vertical: 0,
    side: 0,
    forward: 0,
    grounded: true,
    action: 'move',
    age: 0,
    phase: 0,
    weapon: 'travel',
    draw: 0,
    pitch: 0,
  }
  let previous = 0
  // Both sandals stay on the plinth. The weight shifts above the hips.
  legs.place(host, still)
  return (time: number, amount: number, listener?: T.Vector3) => {
    const t = time + phase
    still.time = time
    still.dt = clamp(time - previous, 0, 1 / 30)
    previous = time
    const breath = Math.sin(t * (elder ? 1.46 : 1.85) + 0.14 * Math.sin(1.67 * t))
    const weight = Math.sin(t * 1.14)
    const leanIn = elder ? 0.079 : 0.021
    const gesture = amount * (0.5 + 0.5 * Math.sin(t * 3.11))
    hips.set(0, 0.02, 0)
    lean.set(-leanIn * 0.6, -0.081 + 0.013 * weight, 0.012 * weight, 'YXZ')
    chest.set(
      -leanIn * 0.4 + 0.009 * breath - 0.031 * gesture,
      elder ? 0.218 : role === 'dandaka' ? -0.153 : 0.119,
      0.011,
      'YXZ',
    )
    const nod = -0.012 - 0.035 * gesture + 0.011 * breath
    look.setFromEuler(angles.set(nod, 0.056 * weight + 0.022 * Math.sin(2.28 * t), 0.021 * Math.sin(t * 0.907), 'YXZ'))
    actor.pose(0.009 * weight, 0, 0, hips, lean, chest, look, 0)
    legs.solve()
    limbs(t, amount, breath)
    cloth(still, 0, 0)
    const skull = actor.head.skull
    if (listener) {
      skull.getWorldPosition(eye)
      gaze.subVectors(listener, eye).normalize().applyQuaternion(skull.getWorldQuaternion(facing).invert())
    } else gaze.set(0.03, -0.026, -1)
    gaze.x += 0.014 * Math.tanh(Math.sin(t * 2.33) * 6)
    actor.head.update(still.dt, t, 0, 0, gaze.applyAxisAngle(up, fit.turn))
    // Phrases have short pauses. Keep the lips still between them.
    return (
      amount *
      T.MathUtils.smoothstep(Math.cos(t * 1.87), -0.88, -0.56) *
      (0.42 + 0.22 * Math.sin(t * 18) + 0.14 * Math.sin(t * 25.9) + 0.12 * Math.cos(t * 9))
    )
  }
}
