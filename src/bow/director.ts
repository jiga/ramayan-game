import * as T from 'three'
import { vec } from './art'
import { arrowLength, type Arrow, type Fireball, type Impact } from './physics'
import { anchorAt, eyesAt, pitchOf, yawOf } from '../rama/stance'

const smooth = T.MathUtils.smoothstep
const sky = vec(0, 1, 0)

const portraitWeight = (aspect: number) => 1 - smooth(aspect, 0.49, 1.58)
// The portrait and landscape crops share one lens and the same line of sight.
const cameraAngle = (pitch: number) => 0.889 - 0.49 * smooth(Math.abs(pitch), 0.19, 0.57)
type Chase = { shot: Arrow; side: boolean; impact?: T.Vector3; elapsed: number }
export function director() {
  const camera = new T.PerspectiveCamera(54, 1, 0.026, 380)
  const player = camera.clone()
  const aim = new T.Vector2()
  let aspect = 1,
    edge = 0.025,
    shake = 0,
    tension = 0
  let chase: Chase | undefined
  let profile = false,
    settle = 0,
    shotDraw = 0
  const eye = vec(),
    target = vec(),
    attitude = new T.Quaternion()
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

  function updatePlayer(dt: number, time: number, x: number, y: number, draw: number, kick: number) {
    if (reducedMotion) kick = 0
    aim.lerp(new T.Vector2(x - 0.5, 0.5 - y), 1 - Math.exp(-dt * 9))
    tension = T.MathUtils.damp(tension, draw, 13, dt)
    shake *= Math.exp(-dt * 7.9)
    const portrait = 1 - smooth(aspect, 0.49, 1.02)
    const h = Math.max(0.982, Math.min(1.92, 0.7 / aspect)) * (1 - 0.078 * tension)
    const width = h * aspect
    // Back up on wide screens and steep shots to keep both bow tips in frame.
    const distance =
      1.89 - 0.73 * smooth(h, 0.98, 1.39) - 0.07 * tension + 0.55 * smooth(Math.abs(aim.y - 0.067), 0.058, 0.42)
    const yaw =
      0.028 + 0.044 * portrait - 0.092 * aim.x + 0.0026 * Math.sin(time * 0.95) + shake * 0.01 * Math.sin(time * 78)
    // Keep the nock to the left of the reticle. Lower the camera toward the grip on leftward shots.
    const shoulder = smooth(aim.x, -0.36, -0.04)
    const room = 0.06 + 0.14 * shoulder + 0.26 * Math.max(0, aim.y - 0.18) + 0.41 * Math.max(0, -aim.y - 0.16)
    const side = Math.max(0.31 * Math.min(1.8, width), room - aim.x * width)
    const offset = 0.047 + distance * Math.tan(yaw + Math.atan(side))
    player.position.set(
      offset + 0.005 * Math.sin(time * 1.24),
      -0.04 + 0.12 * shoulder - 0.42 * aim.y - 0.065 * distance + 0.006 * Math.cos(time * 1.7),
      distance,
    )
    player.rotation.set(
      0.04 + 0.093 * aim.y + 0.0027 * Math.sin(time * 1.6) + 0.016 * kick + shake * 0.009 * Math.cos(time * 87),
      yaw,
      0.007 * kick + shake * 0.016 * Math.cos(time * 63),
      'YXZ',
    )
    player.fov = T.MathUtils.radToDeg(2 * Math.atan(h / 2))
    player.aspect = aspect
    player.updateProjectionMatrix()
    player.updateMatrixWorld()
  }

  function follow(shot: Arrow, safe: boolean) {
    if (reducedMotion) return
    if (safe && shot.charge >= 0.985) chase = { shot, elapsed: 0, side: profile }
    else if (profile) {
      settle = 0.147
      shotDraw = shot.charge
    }
  }

  function react(event: Impact) {
    if (!reducedMotion && event.kind === 'shield') shake = 1
    if (!chase || event.kind === 'shield' || chase.shot !== event.shot || chase.impact) return
    chase.impact = event.point.clone()
    chase.elapsed = 0
    if (chase.shot.age < 0.17 || event.kind === 'distant') chase = undefined
  }

  let orbit: { azimuth: number; elevation: number; scale: number } | undefined
  const crop = { x: 0, y: 0, scale: 1 }

  // Change the projection before the draw so the selected detail uses the entire drawing buffer.
  function zoomAt(scale: number, x: number, y: number) {
    const next = T.MathUtils.clamp(scale, 0.25, 1)
    crop.x = T.MathUtils.clamp(crop.x + (crop.scale - next) * x, 0, 1 - next)
    crop.y = T.MathUtils.clamp(crop.y + (crop.scale - next) * y, 0, 1 - next)
    crop.scale = next
  }

  // A camera drag moves the observer around the fixed stance. A wheel
  // change adjusts the lens without moving through the bow or the quiver.
  function inspect(dx: number, dy: number, zoom: number, heading: T.Vector3, at?: { x: number; y: number }) {
    if (!orbit && zoom) {
      if (!profile) return false
      zoomAt(crop.scale * Math.exp(zoom), at?.x ?? 0.5, at?.y ?? 0.5)
      return true
    }
    orbit ??= { azimuth: cameraAngle(pitchOf(heading)) + yawOf(heading), elevation: 0.023, scale: 1 }
    orbit.azimuth -= dx * Math.PI * 2
    orbit.elevation = T.MathUtils.clamp(orbit.elevation + dy * 2.4, -0.16, 0.85)
    orbit.scale = T.MathUtils.clamp(orbit.scale * Math.exp(zoom), 0.335, 1.45)
    return true
  }

  function around() {
    if (!orbit) return
    if (camera.view?.enabled) camera.clearViewOffset()
    const { azimuth, elevation, scale } = orbit
    const reach = 3.4 * Math.cos(elevation)
    target.set(-0.04, -0.534 * Math.min(1, scale * 1.2), -0.154)
    camera.position.set(reach * Math.cos(azimuth), 3.4 * Math.sin(elevation), -reach * Math.sin(azimuth)).add(target)
    camera.lookAt(target)
    camera.aspect = aspect
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan((Math.max(2.91, 2.05 / aspect) * scale) / 6.8))
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  // The horizon belongs to the sea. Neither bow elevation nor draw
  // length rotates the camera around its optical axis.
  function portrait(t: number, direction: T.Vector3, draw: number, tip?: T.Vector3) {
    const narrow = portraitWeight(aspect)
    const angle = cameraAngle(pitchOf(direction)) + yawOf(direction)
    const distance = 19.5
    const head = eyesAt(direction, draw, t)
    const height = distance * 0.031
    // Keep objects behind the photographer out of the close shot. Reserve enough depth precision for gold trim.
    camera.near = distance - 2.7
    camera.position.set(Math.cos(angle) * distance, -height, -Math.sin(angle) * distance).add(head)
    camera.lookAt(head)
    camera.updateMatrixWorld()

    const point = (tip?.clone() ?? anchorAt(direction, draw, t).addScaledVector(direction, arrowLength)).applyMatrix4(
      camera.matrixWorldInverse,
    )
    // Preserve the portrait's eye line. A steep shot needs more room above the arrow.
    const x = 0.34 + 0.0411 * narrow,
      y = 0.247 + 0.138 * smooth(aspect, 0.69, 1.4)
    const dx = point.x / -point.z
    const dy = point.y / -point.z
    const h = Math.max(0.798 / distance, dx / (aspect * (1 - edge - x)), dy / (y - 0.12), -dy / (0.854 - y))
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(0.5 * h))
    camera.setViewOffset(aspect, 1, aspect * (0.5 - x + crop.x), 0.5 - y + crop.y, aspect * crop.scale, crop.scale)
  }

  function film(
    dt: number,
    balls: Fireball[],
    time: number,
    showArcher: boolean,
    heading: T.Vector3,
    draw: number,
    tip?: T.Vector3,
  ) {
    if (chase && !chase.impact && chase.shot.age > 0.86) {
      chase.impact = chase.shot.position.clone()
      chase.elapsed = 0.23
    }
    camera.near = player.near
    settle = Math.max(0, settle - dt)
    profile = chase ? chase.side && !chase.impact && chase.elapsed < 0.286 : showArcher || settle > 0
    if (profile) {
      if (chase) chase.elapsed += dt
      if (orbit) around()
      else portrait(time, heading, chase ? chase.shot.charge : settle > 0 ? shotDraw : draw, tip)
      return
    }
    orbit = undefined
    if (crop.scale !== 1) zoomAt(1, 0, 0)
    if (camera.view?.enabled) camera.clearViewOffset()
    let mix = 0
    if (chase) {
      const { shot, impact } = chase
      chase.elapsed += dt
      if (!impact) {
        // Track just behind the fletching. Brake before the actual moving obstacle, even on a miss.
        const dir = (shot.age > 0 ? shot.velocity : shot.initialVelocity).clone().normalize()
        const side = dir.clone().cross(sky).normalize()
        const up = side.clone().cross(dir).normalize()
        let clearance = 24
        for (const b of balls) clearance = Math.min(clearance, b.position.distanceTo(shot.position) - b.radius)
        if (dir.y < -0.01) clearance = Math.min(clearance, (shot.position.y + 5) / -dir.y)
        const retreat = 8.6 * (1 - smooth(clearance, 0.0, 14))
        const spread = smooth(aspect, 0.43, 1.51)
        eye
          .copy(shot.position)
          .addScaledVector(dir, -0.99 - retreat)
          .addScaledVector(side, -(0.062 + 0.137 * spread) * (0.9 + 0.19 * Math.sin(shot.age * 8)))
          .addScaledVector(up, 0.157 - 0.064 * spread)
        eye.y = Math.max(-3.8, eye.y)
        target.copy(shot.position).addScaledVector(dir, 3.68).addScaledVector(up, -0.34)
        attitude.setFromRotationMatrix(new T.Matrix4().lookAt(eye, target, sky))
        attitude.multiply(new T.Quaternion().setFromAxisAngle(vec(0, 0, 1), 0.051 * Math.sin(shot.age * 7)))
        mix = chase.side ? 1 : smooth(shot.age, 0.018, 0.152)
      } else {
        mix = 1 - smooth(chase.elapsed, 0.215, 0.563)
        if (mix <= 0) chase = undefined
      }
    }
    camera.position.copy(player.position).lerp(eye, mix)
    camera.quaternion.copy(player.quaternion).slerp(attitude, mix)
    camera.fov = T.MathUtils.lerp(player.fov, aspect < 0.8 ? 59 : 43, mix)
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  return {
    camera,
    player,
    reducedMotion,
    inspect,
    detail() {
      if (!profile || orbit || !camera.view?.enabled) return
      if (crop.scale < 1) return zoomAt(1, 0, 0)
      const x = 0.5 - camera.view.offsetX / aspect
      const y = 0.5 - camera.view.offsetY
      // Keep the palm and ear in view on a tall screen.
      const narrow = portraitWeight(aspect)
      const scale = T.MathUtils.lerp(0.51, 0.445, narrow)
      const eyeX = 0.47 + 0.176 * narrow
      zoomAt(scale, (x - eyeX * scale) / (1 - scale), (y - 0.36 * scale) / (1 - scale))
    },
    get zoom() {
      return 1 / (orbit?.scale ?? crop.scale)
    },
    get orbiting() {
      return !!orbit
    },
    get profile() {
      return profile
    },
    follow,
    react,
    film,
    updatePlayer,
    resize(width: number, height: number) {
      aspect = width / height
      // The point reaches the right edge in the painting. Leave at least six pixels for the blade.
      edge = Math.max(0.007, 6 / width)
    },
    cancel() {
      chase = undefined
      settle = 0
    },
    get rate() {
      if (chase?.side && !chase.impact) return 0.145 + 0.425 * smooth(chase.elapsed, 0.074, 0.218)
      return !chase ? 1 : !chase.impact ? 0.57 : 0.31 + 0.69 * smooth(chase.elapsed, 0.18, 0.5)
    },
    get view() {
      return !chase ? 'bow' : !chase.impact ? 'flight' : chase.elapsed < 0.215 ? 'impact' : 'return'
    },
  }
}
