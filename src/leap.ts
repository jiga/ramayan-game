import * as T from 'three'
import { yieldToBrowser } from './scheduling'
import type { Game, Host } from './game'
import { makeHanuman, preloadHanuman } from './leap/hanuman'
import { blossoms } from './leap/hero/blossoms'
import { squall } from './leap/squall'
import { oceanSpray } from './leap/spray'
import { chase } from './leap/chase'
import { Flight, course, radius, finishLine, quota, type FlightEvent } from './leap/flight'
import { horizon } from './leap/horizon'
import { islands } from './leap/islands'
import { lanka } from './leap/lanka'
import { terns } from './leap/terns'
import { gust, solarWheel, sunGate, sunTrail } from './leap/wind'

const round = (v: number) => Math.round(v * 1000) / 1000
const bindings = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'Enter']

export async function createGame(host: Host): Promise<Game> {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(58, 1, 0.11, 412)
  const [sky, castle, terrain] = await Promise.all([
    horizon(scene),
    lanka(scene, finishLine),
    islands(scene, finishLine),
    preloadHanuman(),
  ])
  await yieldToBrowser()
  const pilot = new Flight(terrain.height, respond)
  const view = chase(camera, pilot)
  const spray = oceanSpray(scene)
  const rain = squall(scene)
  const breeze = { speed: 0, bank: 0, wet: 0 }
  scene.userData.breeze = breeze
  const wind = gust(scene)
  const birds = terns(scene)
  const trail = sunTrail(scene, course)
  const { hero, animate } = makeHanuman()
  sky.atmosphere(hero, terrain.basalt)
  const body = new T.Group()
  body.add(hero)
  scene.add(body)
  const flowers = matchMedia('(prefers-reduced-motion: reduce)').matches ? null : blossoms(scene, hero, camera)
  const wheel = solarWheel()
  const gates = course.map(({ x, y, d }) => {
    const gate = sunGate(radius, wheel)
    gate.mesh.position.set(x, y, -d)
    scene.add(gate.mesh)
    return gate
  })

  function respond(type: FlightEvent) {
    switch (type) {
      case 'gate':
        host.sound('gate', 1 + Math.min(pilot.streak, 8) * 0.048)
        if (pilot.score === quota) host.flash('Ten gates · Reach Lanka')
        else if (pilot.streak % 4 === 0) host.flash(pilot.streak + ' in a row')
        break
      case 'breakwater':
        host.sound('rumble', 0.74)
        host.flash('Mainaka rises')
        break
      case 'splash':
        host.sound('splash')
        break
      case 'rock':
        host.sound('hurt')
        host.sound('rumble')
        break
      case 'glance':
        host.sound('hit', 1.34)
        host.flash('Rim strike')
        break
      case 'miss':
        host.sound('wind', 0.64)
        break
      case 'arrival':
        host.finish(
          pilot.score >= quota,
          pilot.score >= quota ? 'Lanka reached' : 'You need ten sun gates',
          pilot.score + ' of 16 gates · ' + pilot.elapsed.toFixed(1) + ' s · ' + pilot.clean + ' perfect',
        )
        break
    }
  }

  let drag: { u: number; v: number; x: number; y: number } | undefined
  function launch() {
    if (pilot.active) return
    pilot.active = true
    host.sound('whoosh', 0.82)
  }
  function draw(dt: number) {
    const { x, y, distance: d, bank, pitch, boost, clock: t, impact, speed, elapsed } = pilot
    view.update(dt)
    scene.userData.aperture = pilot.active ? 0.53 + boost * 0.32 : 0.81
    scene.userData.focalDistance = pilot.active ? 8 : 5
    body.position.set(x, y, -d)
    scene.userData.sunVisibility = 1 - pilot.storm
    breeze.speed = speed
    breeze.bank = bank
    breeze.wet = Math.max(pilot.skim, pilot.storm * 0.69)
    animate(t, bank, pitch, boost, speed, impact, y - Math.max(pilot.water, pilot.rockHeight))
    flowers?.(pilot)
    let nearest = Infinity
    for (let i = 0; i < gates.length; i++) {
      const dz = course[i].d - d
      gates[i].update(t, dz)
      if (Math.abs(dz) < nearest) {
        nearest = Math.abs(dz)
        const wheel = gates[i].mesh
        const { x, y, z } = wheel.position
        const strength = wheel.visible
          ? T.MathUtils.smoothstep(13 - nearest, 0, 10) * wheel.material.uniforms.opacity.value
          : 0
        sky.gate.set(x, y, z, strength)
      }
    }
    terrain.update(pilot.rise)
    sky.update(t, camera, pilot)
    spray(pilot, dt)
    if (rain(pilot, dt)) host.sound('rumble', 0.62)
    castle(t, d)
    wind(camera, boost, d)
    birds(t, d)
    trail(t, d, pilot.next, boost)
    const hint = host.touch ? 'Tap a gate or drag to steer' : 'Aim for a gate · Click to fly or use the arrow keys'
    host.hud({
      goal: pilot.score < quota ? 'Gates ' + pilot.score + ' / ' + quota : pilot.score + ' gates',
      detail: !pilot.active
        ? 'Carry Rama’s ring to Sita'
        : Math.round(speed * 3.6) + ' km/h  ·  ' + Math.round(y) + ' m up',
      progress: d / finishLine,
      hint: !pilot.active
        ? hint
        : pilot.climbing
          ? 'Climb over Mainaka'
          : d > 441 && d < 513
            ? 'Crosswind · Bank into the gusts'
            : elapsed < 4
              ? 'Fly through 10 sun gates to reach Lanka'
              : !host.touch && elapsed > 5.5 && elapsed < 9
                ? 'Hold Space to dive · Release to climb'
                : '',
    })
  }
  draw(0)

  return {
    scene,
    camera,
    playing: () => pilot.active,
    restoreGraphics: sky.restoreGraphics,
    dispose: sky.dispose,
    resize(w, h) {
      camera.aspect = w / h
      draw(0)
    },
    update(dt) {
      pilot.step(dt)
      draw(dt)
    },
    pointer(phase, u, v) {
      if (phase === 'down') {
        launch()
        if (!host.touch || v < 0.67) view.aim(u, v)
        drag = { u, v, x: pilot.aimX, y: pilot.aimY }
      }
      if (phase === 'cancel' || phase === 'up') drag = undefined
      if (!pilot.active || phase !== 'move') return
      if (!host.touch) view.aim(u, v)
      else if (drag) pilot.setTarget(drag.x + (u - drag.u) * 29, drag.y - (v - drag.v) * 33)
    },
    key(code, down) {
      if (!bindings.includes(code)) return
      if (down) {
        launch()
        pilot.held.add(code)
      } else pilot.held.delete(code)
    },
    state() {
      const p = pilot
      const point = p.gate ? gates[p.next].mesh.position.clone().project(camera) : undefined
      return {
        mode: p.ended ? 'finished' : p.active ? 'flight' : 'ready',
        controls: 'Tap to aim at a gate, drag on touch, or use arrows and WASD. Hold Space to dive.',
        coordinates: 'World metres. X right, Y up, distance forward. Pointer u,v are fractions from top left.',
        hero: {
          x: round(p.x),
          y: round(p.y),
          vx: round(p.vx),
          vy: round(p.vy),
          targetX: round(p.aimX),
          targetY: round(p.aimY),
          bank: round(p.bank),
          pitch: round(p.pitch),
          seaClearance: round(p.y - p.water),
          touches: p.touches,
          terrainClearance: round(p.y - p.rockHeight),
        },
        distance: round(p.distance),
        length: finishLine,
        speed: round(p.speed),
        elapsed: round(p.elapsed),
        storm: round(p.storm),
        crosswind: round(p.crosswind),
        climb: p.climbing,
        mountainRise: round(p.rise),
        skim: round(p.skim),
        boost: round(p.boost),
        impact: round(p.impact),
        score: p.score,
        goal: quota,
        passed: p.next,
        gates: course.length,
        streak: p.streak,
        best: p.best,
        clean: p.clean,
        next: point
          ? {
              ...p.gate,
              distance: round(p.gate.d - p.distance),
              radius,
              u: round((1 + point.x) / 2),
              v: round((1 - point.y) / 2),
            }
          : null,
      }
    },
  }
}
