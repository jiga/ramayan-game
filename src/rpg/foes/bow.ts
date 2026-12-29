import * as T from 'three'
import { Batch, jewel, rod, turn } from '../../bow/shape'
import { vec as v } from '../../bow/art'
import { bendLimbs, profile, shelfX, shelfY } from '../../bow/limbs'
import { arrowLength, brace } from '../../bow/physics'
import type { Forge } from './arms'

const { smoothstep } = T.MathUtils
const up = v(0, 1, 0)
const scale = 0.772
const brass = 0xedbc63

function recurve(f: Forge) {
  const b = new Batch(),
    line = profile()
  const p = (u: number, side = 0) => line.getPointAt(u).add(v(0, 0, side))
  const knots = line.getSpacedPoints(44)
  b.wire(f.plate, 0x745527, knots, 0.017, 66, 10)
  for (const side of [-1, 1])
    b.wire(
      f.bronze,
      brass,
      knots.map((x) => x.clone().add(v(0, 0, side * 0.014))),
      0.004,
      56,
      6,
    )
  for (const index of [0.07, 0.183, 0.738, 0.942, 0.99]) {
    const bead = jewel(p(index), 0.024, 0.024, 0.022, 8)
    b.add(f.bronze, bead, brass)
  }
  b.add(f.bronze, jewel(p(0.283), 0.039, 0.068, 0.027, 13), brass)
  b.add(f.bronze, jewel(p(0.283, -0.023), 0.019, 0.024, 0.009, 8), 0xbb2114)
  return b.build('Inlaid yew limb')
}

function shaft(f: Forge) {
  const b = new Batch()
  b.add(f.leather, rod(v(), v(0, 0, -arrowLength + 0.084), 0.0064, 0.0065), 0xd48237)
  b.add(
    f.steel,
    new T.ConeGeometry(0.032, 0.118, 4).rotateX(-Math.PI / 2).translate(0, 0, -arrowLength + 0.059),
    0xf7e4c0,
  )
  for (let i = 0; i < 3; i++)
    b.add(f.steel, jewel(v(0, 0.013, -0.106), 0.002, 0.019, 0.085, 7).rotateZ((i * 2 * Math.PI) / 3), 0xb93016)
  return b.build('Short arrow')
}

// Both limbs use the same arc-length solver as Rama. Attach the arrow and bowstring to the actual nock.
export function archerArmament(f: Forge, left: T.Object3D) {
  const bearing = new T.Group()
  bearing.name = 'Forest bow'
  left.add(bearing)
  bearing.scale.setScalar(scale)
  bearing.position.z = -0.096
  const upper = recurve(f),
    lower = upper.clone()
  const limbs = bendLimbs(upper, lower)
  const grip = new T.Mesh(
    turn(
      [
        [-0.071, 0.019],
        [-0.044, 0.021],
        [0.04, 0.021],
        [0.076, 0.017],
      ],
      14,
    ),
    new T.MeshStandardMaterial({ color: 0x632713, roughness: 0.644 }),
  )
  grip.castShadow = true
  bearing.add(upper, lower, grip)
  const cord = new T.MeshStandardMaterial({ color: 0xe9d8ae, roughness: 0.86 })
  const strings = [0, 1].map(() => {
    const piece = new T.Mesh(new T.CylinderGeometry(0.0017, 0.0017, 1, 6), cord)
    bearing.add(piece)
    return piece
  })
  const arrow = shaft(f)
  bearing.add(arrow)
  const rest = v(shelfX, -shelfY, 0),
    pivot = v(),
    nock = v(),
    end = v(),
    direction = v()
  const axis = new T.Quaternion(),
    ori = new T.Quaternion()
  let previous = 0
  function pose(phase: number, cast: boolean) {
    const charge = cast ? smoothstep(phase, 0.163, 0.494) : 0
    const travel = cast ? 1 - smoothstep(phase, 0.571, 0.58) : 1
    const pull = brace + 0.532 * charge * travel
    if (pull !== previous) {
      limbs.flex(pull)
      axis.setFromAxisAngle(v(1, 0, 0), limbs.tilt)
      ori.copy(axis).invert()
      pivot.copy(rest).applyQuaternion(axis)
      nock.set(0, 0, pull).sub(pivot)
      for (let i = 0; i < 2; i++) {
        const string = strings[i]
        end.copy(i === 0 ? limbs.tip : limbs.tail).sub(pivot)
        string.position.lerpVectors(nock, end, 0.5).applyQuaternion(ori)
        string.scale.y = end.distanceTo(nock)
        string.quaternion.setFromUnitVectors(up, direction.subVectors(end, nock).normalize()).premultiply(ori)
      }
      arrow.position.copy(nock).applyQuaternion(ori)
      arrow.quaternion.copy(ori)
      previous = pull
    }
    arrow.visible = cast && phase > 0.189 && phase < 0.58
    return nock
  }
  function hook(grip: T.Vector3, hand: T.Vector3, result: T.Vector3) {
    return result
      .copy(nock)
      .multiplyScalar(scale)
      .applyQuaternion(ori)
      .applyQuaternion(axis.setFromUnitVectors(up, direction.copy(hand).normalize()))
      .add(grip)
  }
  return { bearing, arrow, pose, hook }
}
