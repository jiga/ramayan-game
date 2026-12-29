// Reference pixel coordinates are hand readings of the original 900 by 1350 painting.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 1350 } })
  await page.routeWebSocket(/.*/, () => {})
  await page.goto((process.env.BASE || 'http://127.0.0.1:5363/') + '?test')
  const measurements = await page.evaluate(async () => {
    const [{ createGame }, { moonDirection }, T] = await Promise.all([
      import('/src/bow.ts'),
      import('/src/bow/ocean.ts'),
      import('/node_modules/three/build/three.core.js'),
    ])
    const noop = () => {}
    const game = await createGame({
      canvas: document.createElement('canvas'),
      hud: noop,
      sound: noop,
      flash: noop,
      finish: noop,
      touch: false,
    })
    game.resize(900, 1350)
    for (let i = 0; i < 184; i++) game.update(1 / 120)
    game.scene.updateMatrixWorld(true)
    const { camera } = game
    camera.updateMatrixWorld()
    const v = () => new T.Vector3()
    const screen = (p) => {
      const q = p.project(camera)
      return [(q.x + 1) * 450, (1 - q.y) * 675]
    }
    const state = game.state()
    const bow = state.bow
    // Find the lower edge of the chin on the actual posed face, forward of the eye plane.
    const face = game.scene.getObjectByName('Rama · face and neck')
    const edge = v().set(0, Infinity, 0)
    const sample = v()
    for (let i = 0; i < face.geometry.attributes.position.count; i++) {
      face.getVertexPosition(i, sample)
      if (Math.abs(sample.x) < 0.002 && sample.z <= 0 && sample.y < edge.y) edge.copy(sample)
    }
    // The eye positions use the front surface of each spherical eye.
    const eye = (sign) =>
      screen(game.scene.getObjectByName('Rama · eye ' + sign).localToWorld(new T.Vector3(0, 0, -0.01413)))
    const points = {
      moon: screen(camera.position.clone().addScaledVector(moonDirection, 100)),
      nearEye: eye(1),
      farEye: eye(-1),
      chin: screen(face.localToWorld(edge)),
      nock: screen(v().fromArray(bow.nock)),
      grip: screen(v().fromArray(bow.grip)),
      tip: screen(v().fromArray(bow.tip)),
    }
    // At full draw, the two free fingertips curl toward the palm. Measure the posed mesh.
    const hook = game.scene.getObjectByName('Rama • hands').children[1]
    const levels = [485, 510, 532]
    const outline = levels.map(() => -Infinity)
    for (let i = 0; i < hook.geometry.attributes.position.count; i++) {
      const [x, y] = screen(hook.getVertexPosition(i, sample).applyMatrix4(hook.matrixWorld))
      for (let k = 0; k < levels.length; k++) if (Math.abs(y - levels[k]) < 2.6) outline[k] = Math.max(outline[k], x)
    }
    const rails = []
    game.scene.traverse((part) => {
      if (part.name === 'Rosewood limb')
        rails.push(part.children.filter((c) => c.isBone).map((b) => screen(b.getWorldPosition(v()))))
    })
    const upper = screen(v().fromArray(bow.upper))
    const closeUps = []
    for (const [width, height] of [
      [390, 844],
      [752, 992],
      [900, 1350],
      [1440, 900],
      [1920, 1080],
    ]) {
      game.resize(width, height)
      game.key('KeyZ', true)
      game.scene.updateMatrixWorld(true)
      camera.updateMatrixWorld()
      const bounds = new T.Box3()
      for (let i = 0; i < hook.geometry.attributes.position.count; i++) {
        hook.getVertexPosition(i, sample).applyMatrix4(hook.matrixWorld)
        bounds.expandByPoint(sample.project(camera))
      }
      closeUps.push({
        width,
        height,
        margin: 0.5 * (1 - Math.max(-bounds.min.x, bounds.max.x, -bounds.min.y, bounds.max.y)),
      })
      game.key('KeyZ', false)
      game.key('KeyZ', true)
      game.key('KeyZ', false)
    }
    game.dispose()
    return { closeUps, points, fingers: outline, rails, upper, frame: state.framing, charge: state.charge }
  })
  assert.equal(measurements.frame, 'side')
  assert.equal(measurements.charge, 1)
  const reference = {
    moon: [226, 246],
    nearEye: [313, 331],
    farEye: [366, 339],
    chin: [347, 444],
    nock: [255, 472],
    grip: [842, 445],
    tip: [895, 340],
  }
  const rows = Object.entries(reference).map(([name, [x, y]]) => {
    const [u, v] = measurements.points[name]
    return { name, art: [x, y], game: [Math.round(u), Math.round(v)], error: Math.round(Math.hypot(x - u, y - v)) }
  })
  const average = rows.reduce((sum, p) => sum + p.error, 0) / rows.length
  const axis = ([x, y], [u, v]) => (Math.atan2(y - v, u - x) * 180) / Math.PI
  const pitches = [reference, measurements.points].map((p) => axis(p.nock, p.tip))
  const [x, y] = measurements.points.nock
  const [u, v] = measurements.upper
  const [px, py] = measurements.points.nearEye
  const pupilToString = Math.abs((px - x) * (v - y) - (py - y) * (u - x)) / Math.hypot(u - x, v - y)
  // Compare the two carved centre lines at the same heights, from the grip to the first return.
  const outline = [
    [
      [829, 342],
      [828, 314],
      [824, 278],
      [817, 227],
      [799, 189],
      [782, 142],
      [730, 78],
      [675, 32],
      [637, 0],
    ],
    [
      [852, 538],
      [864, 573],
      [875, 628],
      [873, 666],
      [864, 706],
      [841, 754],
      [811, 806],
      [774, 867],
      [738, 930],
      [709, 986],
      [691, 1045],
      [683, 1110],
    ],
  ]
  assert.equal(measurements.rails.length, 2)
  function sample(path, y) {
    const j = path.findIndex(([, b], i) => i > 0 && (b - y) * (path[i - 1][1] - y) <= 0)
    if (j < 1) return
    const [a, b] = path[j - 1],
      [c, d] = path[j]
    const t = (y - b) / (d - b)
    return { x: a + t * (c - a), j, t }
  }
  function at(path, { j, t }) {
    return path[j].map((value, k) => path[j - 1][k] + t * (value - path[j - 1][k]))
  }
  function distribution(errors) {
    return {
      samples: errors.length,
      average: errors.reduce((a, b) => a + Math.abs(b), 0) / errors.length,
      max: Math.max(...errors.map(Math.abs)),
    }
  }
  // Keep the raw difference against each painted half. Also compare corresponding
  // stations on the single carving to the midpoint of the two reference lines.
  const shared = []
  const contours = outline.map((marks, i) => {
    const errors = marks.map(([x, y]) => {
      const hit = sample(measurements.rails[i], y)
      assert(hit, 'A carved limb ended before the reference curve')
      const [otherX, otherY] = at(measurements.rails[1 - i], hit)
      const opposite = sample(outline[1 - i], otherY)
      if (opposite) shared.push((hit.x - x + otherX - opposite.x) / 2)
      return hit.x - x
    })
    return distribution(errors)
  })
  const symmetric = distribution(shared)
  const { fingers, closeUps } = measurements
  const [middle, ring, little] = fingers
  console.log(
    JSON.stringify({ rows, fingers, closeUps, average, pitches, pupilToString, contours, symmetric }, null, 2),
  )
  // A missing landmark or a change of crop should fail even if the rest of the portrait stays close.
  assert(
    closeUps.every((s) => s.margin > 0),
    'The close-up must include the whole draw hand.',
  )
  assert(fingers.every(Number.isFinite))
  assert(ring + 12 < middle && little + 7 < ring, 'The relaxed fingertips must curl behind the middle finger.')
  assert(rows.every((p) => p.error < 6))
  assert(average < 4)
  assert(Math.abs(pitches[0] - pitches[1]) < 0.15)
  assert(pupilToString > 18)
  assert(symmetric.samples >= 14 && symmetric.average < 4 && symmetric.max < 10)
  // The same mirrored centreline must still land within half a carved limb of each painted stroke.
  assert(contours.every((c) => c.average < 7.5 && c.max < 14))
} finally {
  await browser.close()
}
