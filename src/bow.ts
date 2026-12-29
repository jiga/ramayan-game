import { groomTroop } from './setu/crew'
import * as T from 'three'
import { yieldToBrowser } from './scheduling'
import type { Game, Host } from './game'
import { clamp, haloMap } from './bow/art'
import { loadSurfaces } from './bow/surfaces'
import { createTurn } from './rama/turn'
import { createArcher } from './rama/archer'
import { costumeLight } from './rama/reflection'
import { loadPaint } from './rama/paint'
import { carveLimb, createWeapon } from './bow/weapon'
import { sootField } from './bow/fire'
import { pools } from './bow/paving'
import { createWorld } from './bow/world'
import { reflection } from './reflections'
import lanka from './bow/lanka.gzip?url'
import { prepareViews } from './bow/views'
import { loadDaylight } from './bow/daylight'
import { director } from './bow/director'
import { sight, project, radiusPx } from './bow/sight'
import { ash } from './bow/effects'
import { guards } from './bow/guard'
import { impacts } from './bow/impact'
import { projectiles } from './bow/projectiles'
import { towerShot, launchSpeed, releaseEnergy, shoot, Volley, type Impact, type Fireball } from './bow/physics'

// Each row is a volley. The entries give the tower position in metres and its launch delay.
const waves = [
  [
    [-13, -0.15],
    [13, -0.15],
  ],
  [
    [21, 0],
    [-22, 0.63],
  ],
  [
    [-21, 0],
    [-5, 0.42],
    [18, 1.34],
  ],
  [
    [22, 0],
    [4, 0.34],
    [-16, 1.11],
  ],
  [
    [-21, 0],
    [-6, 0.41],
    [18, 0.79],
    [-12, 2.31],
  ],
  [
    [20, 0],
    [7, 0.4],
    [-17, 0.75],
    [-5, 2.27],
  ],
]
const total = waves.flat().length
const controls = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS']
const compact = (p: T.Vector3) => p.toArray().map((x) => Number(x.toFixed(4)))

export async function createGame(host: Host, baking = false): Promise<Game> {
  const field = sootField()
  const [materials, actor, paint, lightMap, panorama] = await Promise.all([
    loadSurfaces(),
    createArcher(field, true),
    loadPaint(),
    loadDaylight(),
    baking ? undefined : reflection(lanka),
  ])
  const scene = new T.Scene(),
    lens = director()
  const halo = haloMap()
  await yieldToBrowser()
  const [world] = await Promise.all([createWorld(scene, materials, field, lightMap), groomTroop(materials.vanara)])
  await yieldToBrowser()
  const allies = guards(scene, materials)
  const upper = carveLimb(materials)
  await yieldToBrowser()
  const bow = createWeapon(scene, halo, materials, actor, false, upper)
  paint(actor.root)
  await yieldToBrowser()
  const marker = sight(scene),
    flying = projectiles(scene, materials, halo, field)
  const effects = impacts(scene, halo, field, world.water),
    cinders = ash(scene)
  const relight = costumeLight(scene, actor.root)
  world.illuminate(scene)
  const drain = pools(scene, lens.camera, field)
  const volley = new Volley(),
    aim = { x: 0.5, y: 0.46 },
    keys = new Set<string>()
  const press = { ...aim }
  let width = 1,
    height = 1,
    wall = 0,
    time = 0,
    charge = 0,
    drawPhase = 0,
    started = false,
    keyboard = false
  let shots = 0,
    lives = 3,
    stopped = 0,
    wave = 0,
    launched = 0,
    waveStart = 0,
    clearedAt = Infinity
  let lastChain = 0,
    finishAt = Infinity,
    lastMiss = -10
  type Control = 'keyboard' | 'pointer'
  let trigger: { source: Control; phase: 'waiting' | 'draw' } | { phase: 'release'; deadline: number } | undefined
  const turn = createTurn()
  let aimError = 0
  let showForm = !lens.reducedMotion
  let focus: Fireball | undefined
  let lastImpact: Impact | undefined
  let lastLaunch: { time: number; speed: number; charge: number; energy: number; tip: number[] } | undefined
  let guidance: ReturnType<typeof marker.target>
  // The archer and arrows use a fixed light probe. Both water surfaces reflect the moving scene.
  if (panorama) {
    const illuminate = (node: T.Object3D) => {
      if (!(node instanceof T.Mesh) || !(node.material instanceof T.MeshStandardMaterial)) return
      const m = node.material
      m.envMap = panorama
      m.envMapIntensity = m.metalness > 0.56 && !m.metalnessMap ? 4.85 : 2.68
      if (m.name === 'ChasedGold' || m.name === 'Engraving' || m.name === 'Antique') {
        m.envMapIntensity = 4.85
        m.color.multiply(new T.Color(1.08, 1.29, 1.33))
      }
    }
    actor.root.traverse(illuminate)
    for (const object of scene.children) if (object.userData.radiant) object.traverse(illuminate)
  }

  function schedule() {
    if (volley.time >= clearedAt + 0.99 && wave < waves.length - 1) {
      wave++
      waveStart = volley.time
      launched = 0
      clearedAt = Infinity
    }
    const salvo = waves[wave]
    while (launched < salvo.length && volley.time >= waveStart + salvo[launched][1]) {
      const [x, delay] = salvo[launched++]
      const id = 1 + stopped + 3 - lives + volley.balls.length
      volley.balls.push(towerShot(id, x, volley.time - waveStart - delay))
    }
    if (launched === salvo.length && !volley.balls.length) clearedAt = Math.min(clearedAt, volley.time)
  }
  schedule()
  if (showForm) focus = volley.balls[0]

  function pose(dt: number, resized = false) {
    lens.updatePlayer(dt, time, aim.x, aim.y, charge, bow.kick)
    if (focus && !volley.balls.includes(focus)) focus = undefined
    if (focus) {
      // The reticle follows a held target. Drag away to take manual control.
      const p = project(focus.position, lens.player)
      const f = !started || resized ? 1 : 1 - Math.exp(-dt * 11.5)
      aim.x += f * (p.x - aim.x)
      aim.y += f * (p.y - aim.y)
    }
    const tolerance = (keyboard ? 27 : host.touch ? 16 : 11) + charge * 8
    guidance = marker.target(lens.player, volley.balls, aim, charge, tolerance, time)
    const heading = turn(dt, guidance.direction)
    // Raise the bow from brace through the same motion that prepares each later arrow.
    const prepared = shots || lens.reducedMotion ? 1 : T.MathUtils.smootherstep(wall, 0, 0.357)
    bow.align(dt, time, heading, charge, guidance.gaze, prepared)
    aimError = bow.direction.angleTo(guidance.direction)
    if (trigger?.phase === 'release' && prepared === 1 && (aimError < 0.005 || wall >= trigger.deadline)) {
      loose()
      bow.align(0, time, heading, charge, guidance.gaze)
    }
  }

  function instructions() {
    if (trigger?.phase === 'release' || Number.isFinite(finishAt) || lens.view !== 'bow' || !bow.ready) return ''
    if (trigger?.phase === 'draw') return charge >= 0.985 ? 'Release to shoot.' : 'Hold for a stronger shot.'
    if (lens.orbiting) return 'Drag the camera to look around. Tap it to aim.'
    if (lens.profile) {
      if (charge >= 0.985) return host.touch ? 'Tap to shoot. Drag to aim.' : 'Click to shoot. Drag to aim.'
      return 'Hold to draw. Drag to aim.'
    }
    if (!started) {
      if (charge >= 0.985) return 'Full draw. Aim at a fireball and shoot.'
      if (keyboard) return 'Aim with the arrows. Hold Space, then release.'
      return host.touch ? 'Hold a fireball, then release.' : 'Aim at a fireball. Hold and release to shoot.'
    }
    if (wall - lastMiss < 0.88) return 'Missed. Aim for the bright core.'
    return shots <= 2 ? 'A full draw can strike nearby fireballs.' : ''
  }

  function draw(dt: number, elapsed: number, resized = false) {
    pose(dt, resized)
    allies.update(dt, time, volley.balls)
    effects.update(dt, time)
    world.update(time)
    updateView(elapsed)
    // A resize can draw immediately. Pointer moves and simulation steps share the next frame.
    if (resized) beforeRender()
  }

  function beforeRender() {
    scheduleViews?.(time)
    actor.display()
    flying(volley, time)
    world.beforeRender()
    cinders(time)
    relight()
  }

  // Camera inspection must not advance the hand, cloth or other physical constraints.
  function updateView(elapsed: number) {
    lens.film(elapsed, volley.balls, time, showForm, bow.direction, charge, bow.ready ? bow.tip : undefined)
    const tracking = lens.view === 'flight'
    scene.userData.portrait = lens.profile
    scene.userData.aperture = lens.orbiting ? 0.65 : lens.profile ? 2.84 : tracking ? 0.89 : 0.31 + charge * 0.34
    scene.userData.focalDistance = lens.profile ? lens.camera.position.length() : tracking ? 1.65 : 6.5
    marker.draw(
      lens.player,
      guidance,
      charge,
      !Number.isFinite(finishAt) && !lens.profile && lens.view === 'bow' && bow.ready,
    )
    const hint = instructions()
    host.hud({
      goal:
        lens.profile && trigger?.phase === 'draw'
          ? ''
          : started
            ? 'Stopped  ' + stopped + ' / ' + total
            : 'Defend the bridge',
      detail: 'Shields  ' + '◆ '.repeat(lives) + '◇ '.repeat(3 - lives),
      hint,
      progress: (stopped + 3 - lives) / total,
    })
  }

  function pressDraw(source: Control) {
    if (trigger || Number.isFinite(finishAt)) return
    lens.cancel()
    trigger = { source, phase: 'waiting' }
    startWhenReady()
  }

  function startWhenReady() {
    if (trigger?.phase !== 'waiting' || !bow.ready) return
    trigger.phase = 'draw'
    started = true
    pose(0)
    focus = volley.balls.find((ball) => ball.id === guidance.lock?.id)
    host.sound('draw')
  }

  function release(source: Control) {
    if (!trigger || trigger.phase === 'release' || trigger.source !== source) return
    if (trigger.phase !== 'draw' || Number.isFinite(finishAt)) {
      trigger = undefined
      return
    }
    // Finish a rapid change of aim before the string slips off the fingers.
    // Let the shaft leave from the visible pose, including any residual error.
    trigger = { phase: 'release', deadline: wall + 0.34 }
    pose(0)
  }

  function loose() {
    trigger = undefined
    const arrow = shoot(++shots, bow.tip, bow.direction, charge)
    arrow.orientation = bow.orientation
    volley.arrows.push(arrow)
    lastLaunch = {
      time: volley.time,
      charge,
      speed: launchSpeed(charge),
      energy: releaseEnergy(charge),
      tip: compact(arrow.position),
    }
    lastChain = 0
    bow.fire(charge)
    showForm = false
    host.sound('arrow', 0.88 + 0.34 * charge)
    const safe = !volley.balls.some((b) => b.duration - b.age < 0.54)
    lens.follow(arrow, safe)
    if (safe && charge >= 0.985) host.sound('whoosh', 1.28)
    focus = undefined
    charge = drawPhase = 0
  }

  function impact(event: Impact) {
    allies.hit(event)
    lastImpact = event
    effects.emit(event, time)
    lens.react(event)
    if (event.kind === 'shield') {
      lives = Math.max(0, lives - 1)
      host.sound('hurt')
      if (lives > 0) host.flash(lives === 1 ? 'One shield left' : 'Bridge hit')
    } else if (event.kind === 'strike' || event.kind === 'chain') {
      stopped++
      lastChain = event.shot.hits
      host.sound('hit', 1 + lastChain * 0.095)
      if (event.shot.charge >= 0.985) host.sound('rumble', 0.93 + lastChain * 0.07)
      if (event.kind === 'chain') host.flash(lastChain === 3 ? 'Triple strike' : 'Double strike')
    } else {
      if (event.kind === 'water') host.sound('splash', 1.1)
      if (event.kind === 'stone') host.sound('stone', 0.87)
      if (event.shot.id === shots) lastMiss = wall
    }
  }

  const describe = (b: Fireball) => ({
    id: b.id,
    ...project(b.position, lens.player),
    radiusPx: radiusPx(b, lens.player, height),
    secondsLeft: b.duration - b.age,
    position: compact(b.position),
    velocity: compact(b.velocity),
    radius: b.radius,
  })
  const scheduleViews = host.touch ? await prepareViews(scene, lens.camera) : undefined
  return {
    scene,
    cursor: 'none',
    playing: () => started && !showForm,
    camera: lens.camera,
    beforeRender,
    resize(w, h) {
      width = w
      height = h
      lens.resize(w, h)
      marker.resize(w, h)
      draw(0, 0, true)
    },
    update(elapsed) {
      const dt = elapsed * lens.rate
      wall += elapsed
      time += dt
      startWhenReady()
      if (keyboard && trigger?.phase !== 'release' && !Number.isFinite(finishAt)) {
        const down = (k: string, alt: string) => Number(keys.has(k) || keys.has(alt))
        const speed = Math.min(width, height) * dt * (trigger?.phase === 'draw' ? 0.58 : 0.88)
        aim.x = clamp(aim.x + ((down('ArrowRight', 'KeyD') - down('ArrowLeft', 'KeyA')) * speed) / width)
        aim.y = clamp(aim.y + ((down('ArrowDown', 'KeyS') - down('ArrowUp', 'KeyW')) * speed) / height)
      }
      const preparing = !started && showForm && !lens.reducedMotion && wall > 0.24
      if ((trigger?.phase === 'draw' || preparing) && drawPhase < 1) {
        // Rama raises the bow into the first anchor. Pressing at any point
        // continues the same draw. A quick release uses its present force.
        drawPhase = clamp(drawPhase + dt / (preparing ? 1.08 : 0.78))
        charge = T.MathUtils.smootherstep(drawPhase, 0, 1)
        if (drawPhase === 1 && !preparing) host.sound('chime', 1.23)
      }
      // A player must be able to see the incoming fire before it can reach the bridge.
      if (started && !showForm) {
        // Let shots finish during the result delay. Once the last shield
        // breaks, later contacts cannot change the outcome.
        const contacts = volley.update(dt, world.trace)
        if (!Number.isFinite(finishAt)) {
          for (const event of contacts) {
            impact(event)
            if (lives === 0) break
          }
          if (lives === 0 || stopped + 3 - lives === total) {
            finishAt = wall + 0.96
            trigger = undefined
            focus = undefined
            charge = drawPhase = 0
          } else schedule()
        }
      }
      draw(dt, elapsed)
      if (wall >= finishAt)
        host.finish(
          lives > 0,
          lives > 0 ? 'The bridge stands' : 'The bridge fell',
          'You stopped ' +
            stopped +
            ' of ' +
            total +
            ' fireballs with ' +
            shots +
            (shots === 1 ? ' arrow.' : ' arrows.'),
        )
    },
    orbit(dx, dy, zoom, at) {
      if (volley.arrows.length || trigger?.phase === 'release' || Number.isFinite(finishAt)) return
      if (lens.inspect(dx, dy, zoom, bow.direction, at)) {
        lens.cancel()
        showForm = true
        updateView(0)
      }
    },
    pointer(phase, x, y) {
      if (phase === 'cancel') {
        trigger = undefined
        charge = drawPhase = 0
        started = shots > 0 || volley.time > 0
        focus = !started && showForm ? volley.balls[0] : undefined
        return
      }
      if (trigger?.phase === 'release' || trigger?.source === 'keyboard' || Number.isFinite(finishAt)) return
      keyboard = false
      if (phase === 'down') {
        press.x = x
        press.y = y
        focus = undefined
      }
      if (trigger && Math.hypot((x - press.x) * width, (y - press.y) * height) > 9) {
        focus = undefined
        showForm = false
      }
      if (!focus && !showForm) {
        aim.x = clamp(x)
        aim.y = clamp(y)
      }
      if (phase === 'down') pressDraw('pointer')
      if (phase === 'up') release('pointer')
      draw(0, 0)
    },
    key(code, down) {
      if (!down) keys.delete(code)
      if (Number.isFinite(finishAt) || trigger?.phase === 'release') return
      if (code === 'KeyZ' && down && showForm && !volley.arrows.length) {
        lens.detail()
        updateView(0)
        return
      }
      if (code === 'KeyC' && down) {
        // Return immediately from a chase. A projectile already in flight
        // must finish its path before the side camera can pause an attack.
        lens.cancel()
        showForm = !showForm && !volley.arrows.length
        if (!trigger) focus = undefined
        updateView(0)
        return
      }
      if (code !== 'Space' && !controls.includes(code)) return
      if (trigger?.source === 'pointer') return
      keyboard = true
      if (code === 'Space') {
        if (down) pressDraw('keyboard')
        else release('keyboard')
      } else if (down) {
        keys.add(code)
        showForm = false
        focus = undefined
        lens.cancel()
      }
      draw(0, 0)
    },
    state: () => ({
      started,
      time: volley.time,
      wallTime: wall,
      wave: wave + 1,
      lives,
      shots,
      stopped,
      total,
      aim,
      held: trigger?.phase === 'draw',
      releasing: trigger?.phase === 'release',
      aimError,
      charge,
      coordinates:
        'Archer x/y from top left. Positions in metres, y up, Lanka at negative z. Seconds use the physical clock.',
      view: lens.view,
      attackPaused: !started || showForm,
      framing: lens.orbiting ? 'orbit' : lens.profile ? 'side' : lens.view === 'bow' ? 'shoulder' : lens.view,
      rate: lens.rate,
      camera: compact(lens.camera.position),
      zoom: lens.zoom,
      ready: bow.ready && trigger?.phase !== 'release' && !Number.isFinite(finishAt),
      sun: project(lens.camera.position.clone().addScaledVector(scene.userData.sunDirection, 200), lens.camera),
      bow: bow.measure(),
      lock: guidance.lock?.id ?? null,
      lead: guidance.lock?.future,
      lastChain,
      lastLaunch,
      lastImpact: lastImpact && {
        kind: lastImpact.kind,
        point: compact(lastImpact.point),
        time: lastImpact.time,
        target: 'target' in lastImpact ? lastImpact.target.id : undefined,
        arrow: 'shot' in lastImpact ? lastImpact.shot.id : undefined,
      },
      targets: volley.balls.map(describe).sort((a, b) => a.secondsLeft - b.secondsLeft),
      arrows: volley.arrows.map((a) => ({
        id: a.id,
        position: compact(a.position),
        velocity: compact(a.velocity),
        age: a.age,
        charge: a.charge,
      })),
      pulses: volley.pulses.map((p) => ({ position: compact(p.center), radius: p.radius, reach: p.reach })),
      nextLaunch:
        launched < waves[wave].length
          ? waveStart + waves[wave][launched][1] - volley.time
          : clearedAt + 0.99 - volley.time,
    }),
    restoreGraphics: world.restoreGraphics,
    dispose() {
      actor.dispose()
      drain()
      field.dispose()
      world.dispose()
    },
  }
}
