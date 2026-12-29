import * as T from 'three'
import { DECK, lerp, smooth, v } from './materials'

import type { Passage } from './passage'
export type Crossing = { runners: Passage; time: number; duration: number; final: boolean }

// Keep the camera still while the player chooses a stone. The journey starts behind the party.
export function lens() {
  const camera = new T.PerspectiveCamera(45, 1, 0.103, 180)
  const home = v(0, 0, 0),
    focus = v(0.17, 0.52, 0)
  const destination = v(0, 0, 0),
    look = v(0, 0, 0)
  const size = new T.Vector2(),
    shift = new T.Vector2()
  let portrait = false,
    field = 45
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let opening = !reduced

  function resize(width: number, height: number) {
    portrait = width / height < 0.92
    size.set(width, height)
    home
      .copy(portrait ? v(-1, 0.88, 0.093) : v(-0.39, 1.176, 1.345))
      .normalize()
      .multiplyScalar(portrait ? 15.43 : 10.67)
      .add(focus)
    camera.position.copy(home)
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    const limits = [v(-5.62, 1, -0.55), v(-5.24, 0.28, 0.51), v(5.16, 0.38, 0.3), v(6.08, 2.25, -0.17)]
    for (const x of [-3.91, 3.91]) for (const z of [-2.35, 2.35]) limits.push(v(x, DECK, z))
    const box = new T.Box2()
    for (const point of limits) {
      point.applyMatrix4(camera.matrixWorldInverse)
      box.expandByPoint(new T.Vector2(-point.x / point.z, -point.y / point.z))
    }
    const top = Math.min(height * 0.138, 90),
      bottom = Math.min(height * 0.117, 70)
    const scale = Math.min(
      (width * 0.945) / (box.max.x - box.min.x),
      (height - top - bottom) / (box.max.y - box.min.y),
    )
    box.getCenter(shift)
    shift.set(shift.x * scale, -shift.y * scale - (top - bottom) * 0.5)
    field = T.MathUtils.radToDeg(2 * Math.atan((0.5 * height) / scale))
    camera.aspect = width / height
    return portrait
  }

  function update(time: number, crossing?: Crossing) {
    if (time >= 1.42) opening = false
    let cameraWeight = 0
    if (opening) {
      cameraWeight = 1 - smooth(time, 0.31, 1.42)
      destination.set(portrait ? -6.72 : -6.38, portrait ? 1.32 : 1.02, portrait ? 0.012 : 0.21)
      look.set(-2.12, portrait ? 1.04 : 0.901, 0)
    } else if (crossing && !reduced) {
      const { runners, time: t, duration, final } = crossing
      const entry = smooth(t, -0.43, 0.95)
      const arrival = smooth(t, duration - 2.38, duration - 0.17)
      cameraWeight = entry * (final ? 1 : 1 - smooth(t, duration + 0.12, duration + 1.15))
      // Frame the entire group. The wide samples keep the horizon stable around a bend.
      const sample = v(0, 0, 0)
      for (const runner of runners)
        for (const dt of [-0.41, -0.207, 0, 0.207, 0.41]) sample.add(runner.point(t + dt))
      sample.multiplyScalar(1 / 15)
      const high = smooth(t, 0, 2) * (1 - arrival)
      destination.set(
        sample.x - (portrait ? 3.26 : 2.68) - arrival * 0.49,
        (portrait ? 1.46 : 1.24) + high * 0.72 - arrival * 0.18,
        sample.z * 0.78 + (portrait ? 0.214 : 0.969) * (1 - arrival),
      )
      look.set(
        sample.x + 0.762,
        (portrait ? 0.805 : 0.72) + arrival * 0.666,
        sample.z * 0.838 - 0.086 * (1 - arrival),
      )
    }
    camera.position.lerpVectors(home, destination, cameraWeight)
    camera.lookAt(focus.clone().lerp(look, cameraWeight))
    camera.fov = lerp(field, portrait ? 68 : 51, cameraWeight)
    camera.setViewOffset(
      size.x,
      size.y,
      shift.x * (1 - cameraWeight),
      shift.y * (1 - cameraWeight),
      size.x,
      size.y,
    )
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return cameraWeight > 0
  }
  return {
    camera,
    resize,
    update,
    interrupt() {
      const was = opening
      opening = false
      return was
    },
  }
}
