import * as T from 'three'
import { vec } from '../../bow/art'
import { clamp, damp, ease, mix, type Act, type Route } from './route'
import { stag } from './stag'

type Runner = {
  x: number
  s: number
  speed: number
  step: number
}

const width = 2.13
export function runner(route: Route) {
  const { keys, host } = route
  const player: Runner = { x: 0, s: 0, speed: 0, step: 0 }
  let holding = false,
    target = 0,
    vx = 0
  const input = (code: string, key: string) => Number(keys.has(code) || keys.has(key))
  const pointer: Act['pointer'] = (phase, x) => {
    if (phase === 'down') holding = true
    if (phase === 'up' || phase === 'cancel') holding = false
    if (holding) target = clamp((x - 0.5) * 5.3, -width, width)
  }
  function advance(dt: number, top: number) {
    const side = input('ArrowRight', 'KeyD') - input('ArrowLeft', 'KeyA')
    const forward = input('ArrowUp', 'KeyW') || keys.has('Space') || keys.has('Enter') || side || holding
    const aim = holding ? clamp((target - player.x) * 12, -5.2, 5.2) : side * 4.14
    vx = damp(vx, aim, holding ? 23 : 17, dt)
    player.x = clamp(player.x + vx * dt, -width, width)
    player.speed = damp(player.speed, forward ? top : 0, forward ? 7 : 21, dt)
    if (player.speed < 0.003) player.speed = 0
    player.s = Math.min(route.end, player.s + player.speed * dt)
    if (player.s >= player.step + 0.88 + player.speed * 0.16) {
      player.step = player.s
      host.sound('step', 0.88 + 0.07 * Math.sin(player.s))
    }
  }
  function look(ahead: number, height: number, focus: number, fov: number, subject?: T.Vector3) {
    const bob = route.reduced ? 0 : Math.min(player.speed / 6, 1) * Math.sin(3.41 * player.s) * 0.021
    const eye = route.point(player.x, player.s, height + bob)
    const final = ease((player.s - route.end + 4) / 4)
    const to = route.point(player.x * 0.45 * (1 - final), player.s + ahead, focus)
    if (subject) to.lerp(subject, final)
    const closer = subject && !route.reduced ? final : 0
    route.look(eye, to, fov - 16 * closer, 0.51 - 0.196 * closer)
  }
  return { pointer, player, advance, look }
}

// Hoofprints and the animal use the same distance. The player follows the path under the deer.
function offset(s: number) {
  return ease((s - 3.4) / 4) * (1.54 * Math.sin((s - 4) * 0.255) + 0.28 * Math.sin(s * 0.482))
}

function hoofprints(route: Route) {
  const steps = Math.ceil((route.end + 6) / 0.67)
  const marks = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 5),
    new T.MeshBasicMaterial({ color: new T.Color(4.44, 2.53, 0.125) }),
    steps * 2,
  )
  marks.frustumCulled = false
  const m = new T.Object3D()
  for (let i = 0; i < steps; i++) {
    const s = 0.67 * i,
      x = offset(s) + (i % 2 ? 1 : -1) * 0.133
    for (let j = 0; j < 2; j++) {
      m.position.copy(route.point(x + (j ? 0.037 : -0.037), s, 0.024))
      m.rotation.y = -Math.atan((offset(s + 0.05) - offset(s - 0.05)) * 10) + (j ? 0.17 : -0.17)
      m.scale.set(0.036, 0.016, 0.096)
      m.updateMatrix()
      marks.setMatrixAt(i * 2 + j, m.matrix)
    }
  }
  route.scene.add(marks)
  return (s: number) => (marks.count = clamp(Math.floor((s - 0.41) / 0.67) * 2, 0, 2 * steps))
}

export function hunt(route: Route): Act {
  const { host, end } = route
  const { pointer, advance, player } = runner(route)
  const animate = stag(route),
    prints = hoofprints(route)
  const start = 3.37
  let s = start,
    yaw = -0.168,
    speed = 0,
    travel = 0
  const estimate = (a: number) => route.centre(a) + offset(a)
  let x = offset(s)
  function update(dt: number) {
    if (route.started && !route.done) {
      const error = Math.abs(player.x - offset(player.s + 1.27))
      advance(dt, 6.56 - 2.83 * ease((error - 0.62) / 1.18))
      const goal = player.s < end - 0.02 ? 6.02 : 0
      speed = damp(speed, goal, 5.4, dt)
      const last = s
      s = clamp(s + speed * dt, player.s + 3.16, end + 3.16)
      x = offset(s)
      const dx = estimate(s) - estimate(last)
      travel += Math.hypot(s - last, dx)
      const tangent = (estimate(s + 0.12) - estimate(s - 0.12)) / 0.24
      yaw = damp(yaw, Math.atan2(1, tangent), 6.1, dt)
      if (s - player.s > 11.2)
        route.finish(false, 'The tracks fade', 'Stay close to the bright hoofprints as the deer turns.')
      if (player.s >= end)
        route.finish(true, 'Maricha revealed', 'The golden deer drew Rama far from the hut.', 1.46)
    }
    if (route.done) {
      player.speed = 0
      speed = damp(speed, 0, 9, dt)
      yaw = damp(yaw, 3.47, 3.9, dt)
    }
    const run = ease(travel * 0.53)
    const bob = route.reduced ? 0 : run * 0.027 * Math.sin(3.41 * player.s)
    const point = route.point(x, s)
    const eye = route.point(player.x, player.s, mix(1.13, 1.42, run) + bob)
    const aim = route.point(player.x * 0.19, player.s + 4, 0.79)
    aim.lerp(point.clone().add(vec(0, 0.89, 0)), mix(1, 0.47, run))
    route.look(eye, aim, mix(44, 67, run), mix(0.424, 0.519, run))
    prints(s)
    animate(x, s, yaw, speed, travel)
    const gap = s - player.s
    const prompt = gap > 7 ? 'Follow the gold tracks' : route.started ? '' : 'Hold and steer · Arrow keys'
    host.hud({
      goal: 'Follow the deer',
      detail: Math.round(gap) + ' m away',
      progress: player.s / end,
      hint: host.touch && !route.started ? 'Hold and steer' : prompt,
    })
  }
  return {
    pointer,
    key() {},
    update,
    state: () => ({
      player: { ...player },
      end,
      trackX: offset(player.s + 1.27),
      stag: { x, s, speed, yaw, gap: s - player.s, screen: route.screen(route.point(x, s, 0.87)) },
    }),
  }
}
