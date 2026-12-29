import { Vector3 } from 'three'
import fit from './fit.json'
export const eyeInRig = new Vector3().fromArray(fit.eye)
const anchor = new Vector3().fromArray(fit.anchor)

// Centre of the torso turn, relative to eye height at a neutral stance.
export const pelvis = new Vector3(-0.108, -0.685, 0.112)
export const bodyPitch = (pitch: number) => 0.7 * Math.max(-0.62, Math.min(0.62, pitch))
const xAxis = new Vector3(1, 0, 0)
const up = new Vector3(0, 1, 0)

// The ribs carry the head over planted hips. Breathing quiets at anchor.
export function neckPivot(pitch: number, yaw: number, draw: number, time: number) {
  const breath = (1 - 0.5 * draw) * Math.sin(time * 2.36)
  const shift = new Vector3(0.0008 * breath, 0.0032 * breath, -0.0012 * breath).sub(pelvis)
  return shift.applyAxisAngle(xAxis, bodyPitch(pitch)).applyAxisAngle(up, yaw).add(pelvis)
}

// The eyes sit below the head joint and move on an arc when the head tilts.
export function eyesAt(d: Vector3, draw: number, time: number) {
  const pitch = pitchOf(d),
    yaw = yawOf(d)
  return eyeInRig
    .clone()
    .applyAxisAngle(xAxis, pitch)
    .applyAxisAngle(up, yaw)
    .add(neckPivot(pitch, yaw, draw, time))
}

// The nock approaches the jaw on the same line as the arrow rest.
// Measure both in the neck frame before the torso turns.
export const pitchOf = (d: Vector3) => Math.asin(Math.max(-1, Math.min(1, d.y)))
export const yawOf = (d: Vector3) => Math.atan2(-d.x, -d.z)
export const nockingPoint = (p: Vector3, draw: number) => p.set(anchor.x, anchor.y, anchor.z - 0.192 * (1 - draw))
export function anchorAt(d: Vector3, draw: number, time = 0) {
  const pitch = pitchOf(d),
    yaw = yawOf(d)
  return nockingPoint(new Vector3(), draw)
    .applyAxisAngle(xAxis, pitch)
    .applyAxisAngle(up, yaw)
    .add(neckPivot(pitch, yaw, draw, time))
}
