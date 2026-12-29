import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { flowingSilk } from './body/stole'
import { tension } from './body/muscles'
import { pelvis, bodyPitch, neckPivot } from './stance'
import archer from './body/archer.glb?url'

const pitchAxis = new T.Vector3(1, 0, 0)
const up = new T.Vector3(0, 1, 0)
const { clamp, smoothstep } = T.MathUtils

/** Rotate the clavicle, then find the elbow on the circle where the arm bones meet. */
function makeArm(root: T.Object3D, side: 'L' | 'R', chest: T.Object3D) {
  const clavicle = root.getObjectByName('Clavicle' + side)!
  const shoulder = root.getObjectByName('Shoulder' + side)!
  const elbow = root.getObjectByName('Elbow' + side)!
  const wrist = root.getObjectByName('Wrist' + side)!
  const front = side === 'L'
  const socket = shoulder.position.clone()
  const upper = elbow.position.clone().normalize()
  const fore = wrist.position.clone().normalize()
  const hinge = upper.clone().cross(fore).normalize()
  const a = elbow.position.length(),
    b = wrist.position.length()
  const pivot = new T.Vector3(),
    bend = new T.Vector3(),
    aim = new T.Vector3()
  const reach = new T.Vector3(),
    pole = new T.Vector3(),
    temp = new T.Vector3()
  const upperAxis = new T.Vector3(),
    foreAxis = new T.Vector3(),
    axis = new T.Vector3()
  const upperQ = new T.Quaternion(),
    lowerQ = new T.Quaternion(),
    spin = new T.Quaternion()
  const elbowPoint = new T.Vector3()
  const joints = [pivot.clone(), bend.clone(), aim.clone()]

  // Keep the crease on the inside of the hinge as the archer turns his elbow.
  function orient(q: T.Quaternion, start: T.Vector3, end: T.Vector3, amount: number) {
    q.setFromUnitVectors(start, end)
    temp.copy(hinge).applyQuaternion(q)
    const angle = Math.atan2(end.dot(pole.crossVectors(temp, axis)), temp.dot(axis))
    q.premultiply(spin.setFromAxisAngle(end, amount * angle))
  }

  function solve(target: T.Vector3, lean: number, pitch: number, load: number, follow: number, recovery: number) {
    aim.copy(target).applyAxisAngle(pitchAxis, -lean)
    const slack = 1 - load
    const lift = pitch - lean
    // The blade slides on the ribs as the two ends of the shoulder girdle turn in opposite directions.
    if (front) {
      clavicle.rotation.set(lift * 0.81 - 0.025 * slack, 0.059 * slack, 0.011 * slack, 'YXZ')
      // Let the forearm drop under the grip as the bow settles against the ribs.
      const folded = smoothstep(target.z * Math.cos(pitch) - target.y * Math.sin(pitch), -0.658, -0.429)
      pole.set(-1 + 0.185 * folded, -0.154 - 0.265 * slack - 0.986 * folded, 0.04 * folded)
    } else {
      clavicle.rotation.set(
        lift * 0.86 - 0.029 * slack,
        0.11 * slack - 0.038 * follow + 0.051 * recovery,
        -0.023 * slack,
        'YXZ',
      )
      pole.set(0.002 + 0.047 * slack + 0.55 * recovery, 0.014 + 0.042 * slack - 0.026 * recovery, b)
    }
    pivot.copy(socket).applyQuaternion(clavicle.quaternion).add(clavicle.position)
    pivot.applyQuaternion(chest.quaternion).add(chest.position)
    if (!front) {
      pivot.z -= 0.018 * recovery
      pivot.x += 0.025 * recovery
      pivot.y -= 0.008 * recovery
    }
    pole.applyAxisAngle(pitchAxis, lift)
    if (!front) {
      // The shoulder blade glides as the forearm takes the load directly behind the arrow.
      bend.copy(pole).setLength(b).add(aim)
      temp.subVectors(pivot, bend).setLength(a).add(bend)
      pivot.lerp(temp, smoothstep(load, 0.2, 1) * (1 - follow))
    }
    reach.subVectors(aim, pivot).normalize()
    const d = clamp(aim.distanceTo(pivot), Math.abs(a - b) + 0.001, a + b - 0.00125)
    // At full extension the shoulder blade can still glide forward. The bones keep their length.
    pivot.copy(aim).addScaledVector(reach, -d)
    shoulder.position.copy(pivot).sub(chest.position).applyQuaternion(upperQ.copy(chest.quaternion).invert())
    shoulder.position.sub(clavicle.position).applyQuaternion(upperQ.copy(clavicle.quaternion).invert())
    const along = (d * d + a * a - b * b) / (2 * d)
    const height = Math.sqrt(Math.max(0, a * a - along * along))
    pole.addScaledVector(reach, -pole.dot(reach)).normalize()
    bend.copy(pivot).addScaledVector(reach, along).addScaledVector(pole, height)
    upperAxis.subVectors(bend, pivot).normalize()
    foreAxis.subVectors(aim, bend).normalize()
    axis.crossVectors(upperAxis, foreAxis).normalize()
    orient(upperQ, upper, upperAxis, 0.65)
    orient(lowerQ, fore, foreAxis, 0.78)
    shoulder.quaternion.multiplyQuaternions(chest.quaternion, clavicle.quaternion).invert().multiply(upperQ)
    elbow.quaternion.copy(upperQ).invert().multiply(lowerQ)
    // Keep the cuff on the forearm. The socket under it meets the separate hand mesh.
    wrist.quaternion.identity()
    elbowPoint.copy(bend).applyAxisAngle(pitchAxis, lean)
    joints[0].copy(pivot).applyAxisAngle(pitchAxis, -lift)
    joints[1].copy(bend).applyAxisAngle(pitchAxis, -lift)
    joints[2].copy(aim).applyAxisAngle(pitchAxis, -lift)
  }
  return { solve, elbowPoint, joints }
}

export async function createRamaBody() {
  const root = (await new GLTFLoader().loadAsync(archer)).scene
  const feet = root.getObjectByName('Root')!
  const torso = root.getObjectByName('Torso')!
  const chest = root.getObjectByName('Chest')!
  const waist = root.getObjectByName('Waist')!
  const left = makeArm(root, 'L', chest)
  const right = makeArm(root, 'R', chest)
  const neck = root.getObjectByName('Neck')!
  const ribs = chest.position.clone()
  const elbows = { left: left.elbowPoint, right: right.elbowPoint }
  let skin!: T.SkinnedMesh, wrap!: T.SkinnedMesh
  root.traverse((node) => {
    if (node instanceof T.Mesh) {
      node.castShadow = node.receiveShadow = true
      node.frustumCulled = false
      if (node instanceof T.SkinnedMesh) {
        if (node.material.name === 'RamaSkin') skin = node
        if (node.material.name === 'ShoulderWrap') wrap = node
        if (node.material.map) node.material.map.anisotropy = 4
      }
    }
  })
  const flex = tension(skin)
  const cloth = flowingSilk(root, wrap)
  let lastDrawZ = 0
  /** Both wrist inputs already include pitch. The caller owns the shared yaw pivot. */
  function pose(
    leftWrist: T.Vector3,
    rightWrist: T.Vector3,
    draw: number,
    time: number,
    pitch = 0,
    release = -1,
    yaw = 0,
  ) {
    // Follow the real hand along the jaw. A slower reload needs no new keyframes.
    const wristZ = rightWrist.z * Math.cos(pitch) - rightWrist.y * Math.sin(pitch)
    if (release < 0) lastDrawZ = wristZ
    const follow = smoothstep(wristZ - lastDrawZ, 0, 0.115)
    const load = clamp(draw, 0, 1)
    const recovery = smoothstep(-wristZ, 0.062, 0.226)
    const breath = (1 - load * 0.5 + 0.24 * follow) * Math.sin(time * 2.36)
    // The shot can hold the eye still for a few milliseconds. Use the actual pivot for the inverse transform.
    const offset = root.parent?.position ?? neckPivot(pitch, yaw, load, time)
    const lean = bodyPitch(pitch)
    feet.rotation.y = -yaw
    feet.position.copy(offset).negate().applyAxisAngle(up, -yaw)
    waist.rotation.set(0.12 * lean, 0.32 * yaw, 0, 'YXZ')
    waist.position.copy(pelvis).applyQuaternion(waist.quaternion).negate().add(pelvis)
    waist.position.z += 0.008 * (1 - load) + 0.006 * follow
    waist.position.y -= 0.004 * (1 - load)
    torso.position.copy(offset)
    torso.rotation.set(lean, yaw, 0, 'YXZ')
    neck.position.copy(offset)
    neck.rotation.set(pitch, yaw, 0, 'YXZ')
    chest.position.copy(ribs)
    chest.position.x += breath * 0.0018 + 0.009 * recovery
    // As the hand finds the string, turn the ribs so the triceps clears the chest.
    chest.rotation.set(0.004 * breath, 0.14 * (1 - load) - 0.035 * follow + 0.395 * recovery, 0.003 * breath)
    left.solve(leftWrist, lean, pitch, load, follow, recovery)
    right.solve(rightWrist, lean, pitch, load, follow, recovery)
    flex(load, release)
    cloth.step(time, release)
  }
  return { root, pose, display: cloth.display, elbows, drawArm: right.joints }
}
