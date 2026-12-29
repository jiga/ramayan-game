// A rapid pointer change must rotate the body over time. The camera must keep the sea level.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await b.newPage()
  await p.routeWebSocket(/.*/, () => {})
  await p.goto('http://127.0.0.1:5363/?test')
  const result = await p.evaluate(async () => {
    const { createGame } = await import('/src/bow.ts')
    const { vec } = await import('/src/bow/art.ts')
    const { drawLength, brace, launchSpeed } = await import('/src/bow/physics.ts')
    const noop = () => {}
    const g = await createGame({
      canvas: document.createElement('canvas'),
      hud: noop,
      sound: noop,
      flash: noop,
      finish: noop,
      touch: false,
    })
    g.resize(675, 801)
    const tick = 1 / 120
    const s = () => g.state()
    const step = () => {
      g.update(tick)
      return s()
    }
    const V = (a) => vec().fromArray(a)
    const length = (m) => V(m.nock).distanceTo(V(m.shelf))
    const link = (m) => V(m.tip).sub(V(m.tail)).normalize()
    const roll = () => Math.abs(g.camera.matrixWorld.elements[1])
    const initial = length(s().bow)
    let last = initial,
      backwards = 0,
      horizon = 0,
      maxShaftError = 0
    for (let i = 0; i < 200; i++) {
      const { bow } = step()
      const current = length(bow)
      backwards = Math.max(backwards, last - current)
      last = current
      horizon = Math.max(horizon, roll())
      maxShaftError = Math.max(maxShaftError, link(bow).angleTo(V(bow.shelf).sub(V(bow.nock))))
    }
    const anchored = s()
    const pose = anchored.bow
    g.orbit(0.27, 0.09, 0)
    for (let i = 0; i < 32; i++) {
      g.orbit(0.03125, 0, 0)
      horizon = Math.max(horizon, roll())
    }
    const rotationShift = V(s().bow.tip).distanceTo(V(pose.tip))
    g.key('KeyC', true)
    g.key('KeyC', false)
    g.pointer('move', 0.14, 0.56)
    for (let i = 0; i < 75; i++) step()
    const prior = s().bow
    g.pointer('down', 0.864, 0.39)
    g.pointer('up', 0.864, 0.39)
    const click = s()
    const instantJump = link(prior).angleTo(link(click.bow))
    let peakRate = 0,
      peakAcceleration = 0,
      previousVelocity = vec(),
      lastPose = link(click.bow),
      turnTime = 0
    let yaw = 0,
      pitch = 0,
      launch
    for (let i = 0; i < 55; i++) {
      const state = step(),
        direction = link(state.bow)
      if (state.shots) {
        launch = state
        break
      }
      const velocity = direction.clone().sub(lastPose).divideScalar(tick)
      peakRate = Math.max(peakRate, velocity.length())
      peakAcceleration = Math.max(peakAcceleration, velocity.distanceTo(previousVelocity) / tick)
      yaw += Math.abs(Math.atan2(-lastPose.x, -lastPose.z) - Math.atan2(-direction.x, -direction.z))
      pitch += Math.abs(Math.asin(lastPose.y) - Math.asin(direction.y))
      previousVelocity = velocity
      lastPose = direction
      turnTime += tick
    }
    if (!launch) throw Error('The archer did not complete the turn.')
    const first = V(launch.arrows[0].position),
      dir = link(launch.bow)
    const velocity = V(step().arrows[0].velocity)
    const launchError = velocity.angleTo(dir)
    const metrics = {
      initial,
      brace,
      final: last,
      full: drawLength(1),
      backwards,
      horizon,
      rotationShift,
      maxShaftError,
      instantJump,
      peakRate,
      peakAcceleration,
      yaw,
      pitch,
      turnTime,
      launchError,
      launchShift: first.distanceTo(V(launch.bow.tip)),
      expectedSpeed: launchSpeed(1),
      speed: launch.lastLaunch.speed,
    }
    g.dispose()
    return metrics
  })
  console.log(JSON.stringify(result, null, 2))
  assert(Math.abs(result.initial - result.brace) < 0.000001 && Math.abs(result.final - result.full) < 0.000001)
  assert(result.backwards < 0.000001 && result.maxShaftError < 0.000001)
  assert(result.horizon < 1e-8 && result.rotationShift < 1e-8)
  assert(result.instantJump < 1e-6 && result.yaw > 0.4 && result.turnTime > 0.09 && result.turnTime < 0.36)
  assert(result.peakRate < 7.7 && result.peakAcceleration < 180)
  assert(result.launchError < 0.00004 && result.launchShift < 0.0001)
  assert.equal(result.speed, result.expectedSpeed)
} finally {
  await b.close()
}
