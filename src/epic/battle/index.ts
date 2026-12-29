import { prepareBattleCast } from './cast'
import * as T from 'three'
import type { Game, Host } from '../../game'
import { clamp, vec } from '../../bow/art'
import { sootField } from '../../bow/fire'
import { ash } from '../../bow/effects'
import { arrowAt, arrowLength, launchSpeed, shoot } from '../../bow/physics'
import { projectiles } from '../../bow/projectiles'
import { project, radiusPx, sight } from '../../bow/sight'
import { loadSurfaces } from '../../bow/surfaces'
import { createWeapon } from '../../bow/weapon'
import { createArcher } from '../../rama/archer'
import { loadPaint } from '../../rama/paint'
import { costumeLight } from '../../rama/reflection'
import { anchorAt } from '../../rama/stance'
import { createTurn } from '../../rama/turn'
import { sunlight } from './land'
import type { BattleId } from './missions'
import { Range, type Target } from './range'
import { kumbhakarna, indrajit, ravana, brother } from './war'
import { viradha, lavana } from './dandaka'
import { vanara } from './vanara'
import { kabandha } from './kabandha'
import { samudra } from './ocean'
import { sala } from './sala'
import { tataka, yajna, parashurama, vali, khara } from './forest'

export { battleHelp, type BattleId } from './missions'

const { smoothstep, smootherstep } = T.MathUtils
const short = (p: T.Vector3) => p.toArray().map((n) => +n.toFixed(4))
type Source = 'keyboard' | 'pointer'

// Solve from the cheek, including the change in the nock as the archer turns.
// Use the same free flight here as after release. A fired arrow receives no steering.
function lead(target: Target, charge: number, time: number) {
  const direction = target.position.clone().normalize()
  const speed = launchSpeed(charge)
  let seconds = target.position.length() / speed
  const future = vec(),
    tip = vec()
  for (let i = 0; i < 5; i++) {
    tip.copy(anchorAt(direction, charge, time)).addScaledVector(direction, arrowLength)
    const flight = arrowAt(shoot(0, tip, direction, charge), seconds)
    future.copy(target.position).addScaledVector(target.velocity, seconds)
    const error = flight.position.sub(future)
    seconds = Math.max(0.012, seconds - error.dot(direction) / speed)
    direction.addScaledVector(error, -1 / Math.max(1, seconds * speed)).normalize()
  }
  return { direction, future, seconds }
}

export async function createBattle(host: Host, id: BattleId): Promise<Game> {
  const field = sootField()
  const [s, paint, actor] = await Promise.all([loadSurfaces(), loadPaint(), createArcher(field, true)])
  const range = new Range(id, host, s, field, actor.root)
  await prepareBattleCast(range)
  const { scene, halo, volley, hud } = range
  sunlight(range, ['ravana', 'kumbhakarna', 'indrajit'].includes(id))
  if (id === 'grove' || id === 'angada') return vanara(range, actor.dispose)
  if (id === 'kabandha') return kabandha(range, actor.dispose)
  const encounter = await {
    viradha,
    lavana,
    tataka,
    yajna,
    parashurama,
    vali,
    khara,
    sala,
    ravana,
    samudra,
    kumbhakarna,
    indrajit,
  }[id](range)
  const bow = createWeapon(scene, halo, s, actor)
  paint(actor.root)
  if (id === 'indrajit' || id === 'lavana') brother(actor.root, id === 'lavana')
  const flying = projectiles(scene, s, halo, field)
  scene.userData.bounce = { value: 1 }
  const relight = costumeLight(scene, actor.root)
  const marker = sight(scene),
    turn = createTurn(),
    dust = ash(scene)
  const camera = new T.PerspectiveCamera(45, 1, 0.045, 300)
  const aim = { x: 0.56, y: 0.48 },
    press = { ...aim }
  let width = 1,
    height = 1,
    started = false,
    time = 0,
    draw = 0,
    charge = 0
  let held: Source | undefined, lock: Target | undefined
  let releasing = false,
    deadline = 0,
    keyboard = false
  const keys = new Set<string>()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let cinema = 0,
    follow = false

  function frame() {
    const wide = smoothstep(camera.aspect, 0.56, 1.59)
    const trial = id === 'sala'
    const span = Math.max(0.78, (trial ? 0.78 : 0.85) / camera.aspect)
    const eye = trial
      ? vec(1.4 + 0.32 * wide, 0.16, 2.75 - 0.68 * wide)
      : vec(0.82 + 0.31 * wide, 0.14, 2.42 - 0.3 * wide)
    const look = trial
      ? vec(-0.45 - 0.65 * wide, -0.12, -5)
      : vec(-0.48, id === 'ravana' || id === 'kumbhakarna' ? 1.93 : id === 'samudra' ? -0.12 : 0.68, -14)
    if (cinema && trial) {
      eye.lerp(vec(6.6, 0.87, -1.1), cinema)
      look.lerp(vec(0, -0.13, -8.5), cinema)
    } else if (cinema) {
      const x = range.targets.find((t) => t.label === 'Ravana')!.position.x
      eye.lerp(vec(x + 2.72, 0.43, -4.57), cinema)
      look.lerp(vec(x, 2.31, -15.4), cinema)
    }
    camera.position.copy(eye)
    camera.lookAt(look)
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(span * 0.5))
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    scene.userData.aperture = 0.24
    scene.userData.focalDistance = 8
  }

  function pick() {
    const margin = keyboard ? 28 : host.touch ? 20 : 11
    let chosen: Target | undefined,
      best = Infinity
    for (const t of range.targets) {
      if (!t.active || !t.pickable) continue
      const p = project(t.position, camera)
      const distance = Math.hypot((aim.x - p.x) * width, (aim.y - p.y) * height)
      if (distance < best && distance <= radiusPx(t, camera, height) + margin) {
        best = distance
        chosen = t
      }
    }
    return chosen
  }

  function guide(): ReturnType<typeof marker.target> {
    if (!lock?.active) lock = undefined
    const target = lock ?? pick()
    if (!target) return marker.target(camera, [], aim, charge, 0, time)
    const center = project(target.position, camera)
    if (lock) Object.assign(aim, center)
    const { direction, future, seconds } = lead(target, charge, time)
    return {
      center,
      direction,
      gaze: target.position,
      lock: { id: target.id, radius: radiusPx(target, camera, height), future: project(future, camera), seconds },
    }
  }

  let guidance: ReturnType<typeof guide>
  function pose(dt: number) {
    guidance = guide()
    const heading = turn(dt, guidance.direction)
    bow.align(dt, time, heading, charge, guidance.gaze)
    if (releasing && !range.result && (bow.direction.angleTo(guidance.direction) < 0.006 || range.wall >= deadline)) {
      follow = !!guidance.lock && charge >= 0.985
      range.fire(bow.tip, bow.direction, bow.orientation, charge)
      bow.fire(charge)
      lock = undefined
      releasing = false
      charge = draw = 0
      bow.align(0, time, heading, 0, guidance.gaze)
    }
    marker.draw(camera, guidance, charge, !range.result && bow.ready && !cinema)
    const hint = held && bow.ready ? (charge >= 0.985 ? 'Release to shoot.' : 'Hold for a stronger shot.') : hud.hint
    host.hud({ ...hud, hint: range.result || !bow.ready ? '' : hint })
  }

  // All collisions use the fixed clock. The final pose determines the ribbons, dust and lighting.
  function beforeRender() {
    actor.display()
    flying(volley, time)
    dust(time)
    relight()
  }

  function start(source: Source) {
    if (held || releasing || range.result) return
    started = true
    held = source
    lock = pick()
    if (bow.ready) host.sound('draw')
  }

  function release(source: Source) {
    if (held !== source) return
    held = undefined
    if (!bow.ready || range.result) {
      lock = undefined
      return
    }
    releasing = true
    deadline = range.wall + 0.31
    pose(0)
  }

  return {
    scene,
    cursor: 'none',
    playing: () => started,
    camera,
    beforeRender,
    resize(w, h) {
      width = w
      height = h
      camera.aspect = w / h
      marker.resize(w, h)
      frame()
      encounter()
      range.advance(0)
      pose(0)
      beforeRender()
    },
    pointer(phase, x, y) {
      if (phase === 'cancel') {
        held = lock = undefined
        releasing = false
        draw = charge = 0
        keys.clear()
        return
      }
      if (held === 'keyboard' || releasing || range.result) return
      keyboard = false
      if (phase === 'down') Object.assign(press, { x, y })
      const drag = Math.hypot((x - press.x) * width, (y - press.y) * height) > 8
      if (!held || drag || !lock) Object.assign(aim, { x: clamp(x), y: clamp(y) })
      if (phase === 'down') start('pointer')
      if (phase === 'move' && drag && held) {
        lock = pick()
        Object.assign(press, { x, y })
      }
      if (phase === 'up') release('pointer')
      else pose(0)
    },
    key(code, down) {
      if (!down) keys.delete(code)
      if (held === 'pointer' || releasing || range.result) return
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space'].includes(code))
        return
      keyboard = true
      if (code === 'Space') {
        if (down) start('keyboard')
        else release('keyboard')
      } else if (down) {
        keys.add(code)
        lock = undefined
      }
      pose(0)
    },
    update(elapsed) {
      range.wall += elapsed
      const finalShot = range.phase === 'Brahmastra'
      const slow = follow && !reduced && (id === 'sala' || finalShot) && volley.arrows.length > 0
      const dt = elapsed * (slow ? (finalShot ? 0.22 : 0.135) : 1)
      time += dt
      const step = started ? dt : 0
      range.time += step
      if (slow) cinema = smootherstep(volley.arrows[0].age, 0.004, 0.141)
      else if (!range.result) cinema = Math.max(0, cinema - 3 * elapsed)
      if (id === 'sala' || finalShot) frame()
      if (keyboard && keys.size && !releasing) {
        const active = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
        const speed = Math.min(width, height) * dt * (held ? 0.52 : 0.85)
        aim.x = clamp(aim.x + ((active('ArrowRight', 'KeyD') - active('ArrowLeft', 'KeyA')) * speed) / width)
        aim.y = clamp(aim.y + ((active('ArrowDown', 'KeyS') - active('ArrowUp', 'KeyW')) * speed) / height)
      }
      if (held && bow.ready && !range.result && draw < 1) {
        draw = clamp(draw + dt / 0.77)
        charge = smootherstep(draw, 0, 1)
        if (draw === 1) host.sound('chime', 1.25)
      }
      encounter()
      range.advance(step)
      pose(dt)
      const result = range.result
      if (result && range.wall >= result.at) host.finish(result.won, result.title, result.description)
    },
    state() {
      return {
        battle: id,
        archer: actor.root.name,
        phase: range.phase,
        started,
        time: range.time,
        wallTime: range.wall,
        score: range.score,
        lives: range.lives,
        shots: range.shots,
        ready: bow.ready && !releasing && !range.result,
        aim,
        lock: guidance.lock?.id,
        charge,
        held: !!held,
        releasing,
        bow: bow.measure(),
        coordinates: 'x and y from top left, 0 to 1. World coordinates in metres, y up. Time in seconds.',
        targets: range.targets
          .filter((t) => t.active && t.pickable)
          .map((t) => ({
            id: t.id,
            label: t.label,
            ...project(t.position, camera),
            radiusPx: radiusPx(t, camera, height),
            position: short(t.position),
            velocity: short(t.velocity),
            secondsLeft: Number.isFinite(t.duration) ? t.duration - t.age : undefined,
          })),
        arrows: volley.arrows.map((a) => ({
          id: a.id,
          age: a.age,
          hits: a.hits,
          charge: a.charge,
          position: short(a.position),
          velocity: short(a.velocity),
        })),
        lastContact: range.lastContact,
        result: range.result,
      }
    },
    dispose() {
      range.dispose?.()
      actor.dispose()
      field.dispose()
    },
  }
}
