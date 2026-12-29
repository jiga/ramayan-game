// Run against the local Vite server to check the same meshes the player sees.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  await page.routeWebSocket(/.*/, () => {})
  await page.goto((process.env.BASE || 'http://127.0.0.1:5363/') + '?test')
  const checks = await page.evaluate(async () => {
    const { createWeapon } = await import('/src/bow/weapon.ts')
    const { createArcher } = await import('/src/rama/archer.ts')
    const { halfString, upperString, lowerString } = await import('/src/bow/limbs.ts')
    const { anchorAt } = await import('/src/rama/stance.ts')
    const { shoot, arrowAt, arrowLength, headRadius, strokeTime, drawLength, reloadTime } = await import(
      '/src/bow/physics.ts'
    )
    const { director } = await import('/src/bow/director.ts')
    const { haloMap, vec } = await import('/src/bow/art.ts')
    const { sight, project } = await import('/src/bow/sight.ts')
    const { loadSurfaces } = await import('/src/bow/surfaces.ts')
    const scene = new (await import('/node_modules/three/build/three.module.js')).Scene()
    const aim = sight(scene)
    const [materials, actor] = await Promise.all([loadSurfaces(), createArcher()])
    const w = createWeapon(scene, haloMap(), materials, actor)
    const lens = director()
    // Check the entire blade against the radius used by collision detection.
    let radius = 0
    for (const part of scene.getObjectByName('Divine arrow').children) {
      if (!part.morphTargetInfluences) continue
      const pos = part.geometry.attributes.position
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < arrowLength - 0.034) continue
        radius = Math.max(radius, Math.hypot(pos.getX(i), pos.getZ(i)))
      }
    }
    const stats = {
      n: 0,
      blade: { radius, headRadius },
      shelf: 0,
      shaft: 0,
      sidePull: 0,
      roll: 0,
      string: 0,
      load: 0,
      stroke: 0,
      tip: 0,
      reticle: 0,
      maxSide: 0,
      sideMargin: 1,
      tipPixels: Infinity,
      sideMin: 180,
      minimumAngle: 180,
      worst: null,
      study: [],
      anchor: 0,
      forearm: 0,
      hand: 0,
      back: 0,
      angleBelow12: 0,
    }
    const V = (a) => vec().fromArray(a)
    const p = (arr, cam, width, height) => {
      const point = project(V(arr), cam)
      return [point.x * width, point.y * height]
    }
    const unit = (a, b) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    }
    for (const [width, height] of [
      [686, 789],
      [390, 844],
      [1280, 720],
      [1920, 1080],
      [2340, 1080],
      [768, 1024],
    ]) {
      lens.resize(width, height)
      aim.resize(width, height)
      for (const charge of [0, 0.5, 1])
        for (let i = -1; i < 13; i++)
          for (let j = 0; j < (i === -1 ? 1 : 11); j++) {
            const x = i < 0 ? 0.239 : 0.05 + (0.9 * i) / 12
            const y = i < 0 ? 0.386 : 0.08 + (0.82 * j) / 10
            const cam = lens.player
            lens.updatePlayer(0.5, 0, x, y, charge, 0)
            const result = aim.target(cam, [], { x, y }, charge, 0)
            w.align(0, 0, result.direction, charge)
            const m = w.measure()
            const upper = V(m.upper).sub(V(m.nock)),
              lower = V(m.lower).sub(V(m.nock))
            const force = upper.clone().normalize().multiplyScalar(m.balance).add(lower.clone().normalize()).normalize()
            const shaft = V(m.tip).sub(V(m.tail))
            const d = V(m.direction)
            const shelf = V(m.tail).addScaledVector(d, drawLength(charge))
            stats.n++
            stats.anchor = Math.max(stats.anchor, V(m.nock).distanceTo(anchorAt(d, charge)))
            stats.hand = Math.max(stats.hand, V(m.hook).distanceTo(V(m.nock)))
            if (charge === 1) {
              stats.back = Math.max(stats.back, (V(m.rightWrist).sub(V(m.rightElbow)).angleTo(d) * 180) / Math.PI)
              stats.forearm = Math.max(
                stats.forearm,
                Math.abs(V(m.leftWrist).distanceTo(V(m.leftElbow)) - 0.296),
                Math.abs(V(m.rightWrist).distanceTo(V(m.rightElbow)) - 0.296),
              )
            }
            stats.shelf = Math.max(stats.shelf, shelf.distanceTo(V(m.shelf)))
            stats.shaft = Math.max(stats.shaft, Math.abs(shaft.length() - arrowLength))
            stats.sidePull = Math.max(stats.sidePull, (force.angleTo(d) * 180) / Math.PI)
            stats.roll = Math.max(stats.roll, (vec(0, 1).applyQuaternion(w.orientation).angleTo(d) * 180) / Math.PI)
            stats.string = Math.max(
              stats.string,
              Math.abs(upper.length() - upperString),
              Math.abs(lower.length() - lowerString),
              Math.abs(m.length - 2 * halfString),
            )
            stats.load = Math.max(stats.load, V(m.nock).distanceTo(V(m.tail)))
            stats.tip = Math.max(stats.tip, w.tip.distanceTo(V(m.tip)))
            const n = p(m.nock, cam, width, height)
            const head = p(m.tip, cam, width, height)
            const a = unit(n, head)
            const b = unit(n, p(m.upper, cam, width, height))
            const c = unit(n, p(m.lower, cam, width, height))
            const angle = (v) => (Math.acos(Math.min(1, Math.abs(a[0] * v[0] + a[1] * v[1]))) * 180) / Math.PI
            const separation = Math.min(angle(b), angle(c))
            if (i === -1 && width === 686)
              stats.study.push({ charge, separation, upper: angle(b), lower: angle(c), n, head })
            if (separation < 12) stats.angleBelow12++
            if (separation < stats.minimumAngle) {
              stats.minimumAngle = separation
              stats.worst = { width, height, x, y, charge }
            }
            lens.film(0, [], 1, true, d, charge)
            const side = lens.camera
            const nd = p(m.nock, side, width, height),
              end = p(m.tip, side, width, height)
            // The original frame leaves only five pixels beyond the arrowhead at native size.
            stats.tipPixels = Math.min(stats.tipPixels, end[0], width - end[0], end[1], height - end[1])
            for (const key of ['nock', 'hook', 'shelf', 'grip']) {
              const z = project(V(m[key]), side)
              stats.sideMargin = Math.min(stats.sideMargin, z.x, z.y, 1 - z.x, 1 - z.y)
            }
            const shaftDir = unit(nd, end)
            for (const key of ['upper', 'lower']) {
              const strand = unit(nd, p(m[key], side, width, height))
              const cos = shaftDir[0] * strand[0] + shaftDir[1] * strand[1]
              stats.sideMin = Math.min(stats.sideMin, (Math.acos(Math.min(1, Math.abs(cos))) * 180) / Math.PI)
            }
            const gap = (width * x - n[0]) * a[1] - (height * y - n[1]) * a[0]
            stats.reticle = Math.max(stats.reticle, Math.abs(gap))
            stats.maxSide = Math.max(
              stats.maxSide,
              Math.hypot(width * x - head[0], height * y - head[1]) / Math.hypot(width * x - n[0], height * y - n[1]),
            )
          }
    }
    const dir = V(w.measure().direction)
    const arrow = shoot(1, w.tip, dir, 1)
    w.fire(1)
    let last = 0
    for (const t of [0, 0.001, 0.005, 1 / 120, strokeTime]) {
      w.align(t - last, t, vec(0, 0, -1), 0)
      const nock = V(w.measure().nock)
      const tail = arrowAt(arrow, t).position.addScaledVector(dir, -arrowLength)
      stats.stroke = Math.max(stats.stroke, nock.distanceTo(tail))
      last = t
    }
    for (let i = 1; i <= Math.ceil(120 * reloadTime); i++) {
      w.align(1 / 120, i / 120, vec(0, 0, -1), 0)
      if (w.ready) stats.load = Math.max(stats.load, V(w.measure().tail).distanceTo(V(w.measure().nock)))
    }
    if (!w.ready) throw Error('The bow did not recover in time.')
    return stats
  })
  console.log(JSON.stringify(checks, null, 2))
  assert(checks.blade.radius <= checks.blade.headRadius && checks.blade.headRadius - checks.blade.radius < 0.0003)
  for (const metric of ['shelf', 'shaft', 'load', 'tip', 'stroke', 'anchor', 'hand', 'forearm'])
    assert(checks[metric] < 1e-6, metric)
  assert(checks.string < 1e-5)
  assert(checks.sidePull < 0.00001 && checks.roll < 0.00001)
  assert(checks.reticle < 0.001 && checks.maxSide < 1)
  assert(checks.back < 5, 'draw elbow and forearm stay in line with the arrow')
  assert(checks.sideMargin > 0.025, 'both hands and the rest stay in view')
  assert(checks.tipPixels >= 5, 'the entire point stays inside the frame at every resolution')
  assert(checks.sideMin > 40, 'visible side view of the draw')
  assert(checks.minimumAngle > 12 && checks.angleBelow12 === 0, 'shaft stays clear of both string halves')
  assert(checks.study.every((row) => row.separation > 15))
} finally {
  await browser.close()
}
