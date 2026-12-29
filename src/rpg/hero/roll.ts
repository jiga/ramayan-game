import * as T from 'three'
import { vec as v, tau } from '../../bow/art'
import type { Floor } from '../contract'
import type { Body } from './body'

const { smoothstep } = T.MathUtils

// Use the actual skeleton and the ends of the rigid equipment to support a tumbling body.
// Feet fold under the hips before the shoulder carries the weight.
export function rolling(body: Body, floor: Floor, blade: T.Object3D) {
  const { model, bone } = body
  const samples: { node: T.Object3D; at: T.Vector3; r: number }[] = []
  function add(node: T.Object3D, r: number, at = v()) {
    samples.push({ node, r, at })
  }
  add(body.pelvis, 0.181, v(0, 0.031, 0))
  add(body.pelvis, 0.171, v(0, 0.054, 0.061))
  add(body.spine, 0.191)
  add(body.chest, 0.172)
  add(body.head.skull, 0.113, v(0, 0.021, 0.061))
  add(body.head.skull, 0.084, v(0, 0.141, 0.118))
  for (const side of ['L', 'R']) {
    add(bone('Hip' + side), 0.129)
    add(bone('Knee' + side), 0.133)
    const sign = side === 'R' ? 1 : -1
    add(bone('Ankle' + side), 0.063, v(sign * 0.018, -0.024, 0.009))
    add(bone('Ankle' + side), 0.025, v(sign * 0.068, -0.062, -0.117))
    add(bone('Toe' + side), 0.026, v(0, 0, -0.021))
    add(bone('Toe' + side), 0.019, v(sign * 0.069, -0.009, -0.046))
    add(bone('Shoulder' + side), 0.091)
    add(bone('Elbow' + side), 0.06)
    add(bone('Wrist' + side), 0.051)
  }
  const quiver = bone('Quiver')
  add(quiver, 0.078, v(-0.113, -0.226, 0.028))
  add(quiver, 0.095)
  add(quiver, 0.078, v(0.178, 0.376, -0.048))
  add(quiver, 0.054, v(0.269, 0.541, -0.069))
  add(blade, 0.027)
  const sheath = model.getObjectByName('Sheathed blade and waist tab')!
  add(sheath, 0.061, v(0, 0.932, 0.013))
  add(sheath, 0.024, v(0, 1.095, 0.032))
  for (const limb of model.getObjectsByProperty('name', 'Rosewood limb')) {
    const joints = limb.children.filter((n) => n instanceof T.Bone)
    for (let i = 0; i < joints.length; i += 3) add(joints[i], i === joints.length - 1 ? 0.007 : 0.023)
  }
  const point = v(),
    pivot = v(0, 0.702, -0.115)
  return function support(phase: number, tuck: number, grounded: boolean) {
    const angle = smoothstep(phase, 0.048, 0.946)
    model.rotation.set(-tau * angle, 0, -0.243 * tuck * Math.sin(phase * Math.PI), 'XZY')
    model.position.copy(pivot).applyQuaternion(model.quaternion).negate().add(pivot)
    if (!tuck || !grounded) return
    model.updateWorldMatrix(true, true)
    let lift = -Infinity
    for (const { node, r, at } of samples) {
      point.copy(at).applyMatrix4(node.matrixWorld)
      lift = Math.max(lift, floor(point.x, point.z) + r - point.y)
    }
    model.position.y += lift
  }
}
