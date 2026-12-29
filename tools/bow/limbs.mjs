// Sweep through the range of the physical string. Include the brief rebound past brace height.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  await page.routeWebSocket(/.*/, () => {})
  await page.goto((process.env.BASE || 'http://127.0.0.1:5363/') + '?test')
  const info = await page.evaluate(async () => {
    const [{ bendLimbs, upperString, lowerString, shelfX, shelfY }, { brace, drawLength }, T] = await Promise.all([
      import('/src/bow/limbs.ts'),
      import('/src/bow/physics.ts'),
      import('/node_modules/three/build/three.core.js'),
    ])
    const groups = [new T.Group(), new T.Group()]
    const bow = bendLimbs(...groups)
    const ends = groups.map((group) => group.children.filter((node) => node.isBone))
    const lengths = ends.map((nodes) => nodes.slice(1).map((n, i) => n.position.distanceTo(nodes[i].position)))
    const distance = drawLength(1) - brace
    const previous = ends.map((nodes) => nodes.map((n) => n.position.clone()))
    let linkError = 0,
      tipError = 0,
      stringError = 0,
      planeError = 0,
      maxStep = 0,
      states = 0
    let mirrorError = 0
    const hinge = new T.Vector3(1, 0, 0),
      mirror = new T.Vector3()
    const point = new T.Vector3(),
      nock = point.clone()
    for (let step = -32; step <= 640; step++) {
      const pull = brace + (distance * step) / 640
      nock.set(0, 0, pull)
      bow.flex(pull)
      for (let limb = 0; limb < 2; limb++) {
        const nodes = ends[limb]
        for (let i = 1; i < nodes.length; i++) {
          const current = nodes[i].position
          linkError = Math.max(linkError, Math.abs(current.distanceTo(nodes[i - 1].position) - lengths[limb][i - 1]))
          if (limb === 0) {
            ends[0][i].getWorldPosition(mirror)
            ends[1][i].getWorldPosition(point)
            point.y *= -1
            mirrorError = Math.max(mirrorError, mirror.distanceTo(point))
          }
          const p = previous[limb][i]
          if (states) maxStep = Math.max(maxStep, current.distanceTo(p))
          p.copy(current)
        }
        nodes.at(-1).getWorldPosition(point)
        point.x += shelfX
        point.y -= shelfY
        point.applyAxisAngle(hinge, bow.tilt)
        planeError = Math.max(planeError, Math.abs(point.x))
        stringError = Math.max(stringError, Math.abs(point.distanceTo(nock) - (limb === 0 ? upperString : lowerString)))
        tipError = Math.max(tipError, point.distanceTo(limb === 0 ? bow.tip : bow.tail))
      }
      states++
    }
    return {
      states,
      links: lengths.map((l) => l.length),
      lengths: lengths.map((l) => l.reduce((sum, x) => sum + x)),
      mirrorError,
      linkError,
      tipError,
      stringError,
      planeError,
      maxStep,
    }
  })
  console.log(JSON.stringify(info, null, 2))
  assert.deepEqual(info.links, [36, 36])
  assert(info.mirrorError < 1e-8 && Math.abs(info.lengths[0] - info.lengths[1]) < 1e-8)
  assert(info.linkError < 1e-9, 'A bow link changed length')
  assert(info.tipError < 1e-6, 'A limb pulled away from its string')
  assert(info.stringError < 1e-6, 'The string stretched')
  assert(info.planeError < 1e-6, 'The string tilted out of the shooting plane')
  assert(info.maxStep < 0.003, 'A joint jumped')
  // A correct spine can still pull neighboring gold vertices apart at a tight turn.
  const surface = await page.evaluate(async () => {
    const { createGame } = await import('/src/bow.ts')
    const { Vector3, Line3, Ray } = await import('/node_modules/three/build/three.core.js')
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
    const limbs = game.scene.getObjectsByProperty('name', 'Rosewood limb')
    const data = limbs.map((limb) =>
      limb.children
        .filter((m) => m.isSkinnedMesh)
        .map((mesh) => {
          const geometry = mesh.geometry
          const rest = Array.from({ length: geometry.attributes.position.count }, (_, i) =>
            new Vector3().fromBufferAttribute(geometry.attributes.position, i),
          )
          return { mesh, rest, posed: rest.map((p) => p.clone()), faces: geometry.index.array }
        }),
    )
    const maxEdgeChange = [0, 0]
    const minCordGap = [Infinity, Infinity]
    const line = new Line3(),
      ray = new Ray(),
      foot = new Vector3()
    const inverse = limbs[0].matrixWorld.clone()
    const reflected = new Vector3()
    let maxAsymmetry = 0,
      paired = 0
    let cuts = 0,
      samples = 0
    function check() {
      game.scene.updateMatrixWorld(true)
      const { bow } = game.state()
      line.start.fromArray(bow.nock)
      for (const [limb, pieces] of data.entries()) {
        line.end.fromArray(limb === 0 ? bow.upper : bow.lower)
        ray.set(line.start, line.delta(foot).normalize())
        for (const { mesh, rest, posed, faces } of pieces) {
          for (const [i, p] of posed.entries()) {
            mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld)
            // The string enters the notch in the last centimetre.
            if (p.distanceTo(line.end) > 0.01) {
              const gap = line.closestPointToPoint(p, true, foot).distanceTo(p)
              minCordGap[limb] = Math.min(minCordGap[limb], gap)
            }
          }
          for (let i = 0; i < faces.length; i += 3) {
            const hit = ray.intersectTriangle(posed[faces[i]], posed[faces[i + 1]], posed[faces[i + 2]], false, foot)
            if (hit && hit.distanceTo(line.end) > 0.01 && hit.distanceTo(line.start) < line.distance()) cuts++
            for (let k = 0; k < 3; k++) {
              const a = faces[i + k],
                b = faces[i + ((k + 1) % 3)]
              const delta = posed[a].distanceTo(posed[b]) - rest[a].distanceTo(rest[b])
              maxEdgeChange[limb] = Math.max(maxEdgeChange[limb], Math.abs(delta))
            }
          }
        }
      }
      // Compare the entire live carving, including the cast medallions, in the frame of the grip.
      const frame = limbs[0].parent.matrixWorld
      inverse.copy(frame).invert()
      for (const [id, upper] of data[0].entries()) {
        const lower = data[1][id]
        if (upper.mesh.geometry !== lower.mesh.geometry || upper.mesh.material !== lower.mesh.material)
          throw Error('The two limbs must share the carving and finish.')
        for (let v = 0; v < upper.posed.length; v++) {
          reflected.copy(upper.posed[v]).applyMatrix4(inverse)
          reflected.y *= -1
          reflected.applyMatrix4(frame)
          maxAsymmetry = Math.max(maxAsymmetry, reflected.distanceTo(lower.posed[v]))
          paired++
        }
      }
      samples++
    }
    // Check the lift, the draw, the elastic stroke, the rebound and the recovery.
    const step = (ticks) => {
      for (let i = 0; i < ticks; i++) game.update(1 / 120)
      check()
    }
    check()
    for (let i = 0; i < 92; i++) step(2)
    game.key('Space', true)
    game.key('Space', false)
    for (let i = 0; i < 114; i++) step(1)
    const { shots } = game.state()
    game.dispose()
    return { samples, shots, cuts, maxEdgeChange, minCordGap, paired, maxAsymmetry }
  })
  console.log(JSON.stringify(surface, null, 2))
  assert(surface.paired > 1000000 && surface.maxAsymmetry < 1e-6, 'The carvings differed by over one micrometre.')
  assert.equal(surface.shots, 1)
  assert.equal(surface.cuts, 0, 'The cord passed through a carved limb')
  assert(
    surface.maxEdgeChange.every((distance) => distance > 0 && distance < 0.002),
    'A carved edge changed by over 2 mm',
  )
  assert(
    surface.minCordGap.every((distance) => distance > 0.001),
    'The string grazed the carving outside its notch',
  )
} finally {
  await browser.close()
}
