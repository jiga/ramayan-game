// Check the actual deformed triangles in the running browser. Serve the project with npm run dev.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.routeWebSocket(/.*/, () => {})
  await page.goto(process.env.GAME_URL || 'http://127.0.0.1:5363/?test', { waitUntil: 'domcontentloaded' })
  const stats = await page.evaluate(async (capture) => {
    const [{ createArcher }, { createWeapon }, { loadSurfaces }, { haloMap }, T] = await Promise.all([
      import('/src/rama/archer.ts'),
      import('/src/bow/weapon.ts'),
      import('/src/bow/surfaces.ts'),
      import('/src/bow/art.ts'),
      import('/node_modules/three/build/three.core.js'),
    ])
    const [actor, materials] = await Promise.all([createArcher(), loadSurfaces()])
    const scene = new T.Scene()
    const bow = createWeapon(scene, haloMap(), materials, actor)
    const body = actor.root.children[0]
    const meshes = []
    body.traverse((node) => {
      if (node.isMesh) meshes.push(node)
    })
    const skin = meshes.find((node) => node.material.name === 'RamaSkin')
    const p = new T.Vector3(),
      q = p.clone(),
      a = p.clone(),
      b = p.clone(),
      c = p.clone()
    const ray = new T.Ray(),
      triangle = new T.Triangle(a, b, c)
    const stride = meshes.map((m) => new Float32Array(m.geometry.attributes.position.count * 3))
    // Copy only the upper body. Blender checks the same posed vertices the browser draws.
    const surface = { frames: [], faces: [] }
    function pack(values) {
      let text = ''
      const bytes = new Uint8Array(values.buffer)
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
      return btoa(text)
    }
    const source = skin.geometry.attributes.position
    // Each point must have one set of light samples, including the inside of the elbow.
    const unique = new Set()
    for (let i = 0; i < source.count; i++) unique.add([source.getX(i), source.getY(i), source.getZ(i)].join(','))
    const upper = []
    if (capture) {
      const mapping = new Int32Array(source.count).fill(-1)
      for (let i = 0; i < source.count; i++)
        if (source.getY(i) > -0.633) {
          mapping[i] = upper.length
          upper.push(i)
        }
      const ids = skin.geometry.index.array
      for (let i = 0; i < ids.length; i += 3) {
        const face = [mapping[ids[i]], mapping[ids[i + 1]], mapping[ids[i + 2]]]
        if (!face.includes(-1)) surface.faces.push(...face)
      }
    }
    function record(label) {
      if (!capture) return
      const positions = new Float32Array(upper.length * 3)
      for (let i = 0; i < upper.length; i++) skin.getVertexPosition(upper[i], p).toArray(positions, i * 3)
      surface.frames.push([label, pack(positions)])
    }
    const up = new T.Vector3(0, 1, 0)
    let wristError = 0,
      footError = 0,
      stringHits = 0,
      stances = 0,
      shots = 0,
      checks = 0,
      minimum = 0.05,
      closest = null
    // The final silk wrap has 18 rows. Its fourth row supports the top of the belt.
    const silk = meshes.find((node) => node.material.name === 'Kausheya')
    const gold = meshes.find((node) => node.material.name === 'Engraving')
    const columns = 73
    const vertices = 11 * columns
    const base = silk.geometry.attributes.position.count - 15 * columns
    const silkY = (i) => silk.geometry.attributes.position.getY(base + i)
    const goldY = (i) => gold.geometry.attributes.position.getY(i)
    let belt = 0
    while (belt < gold.geometry.attributes.position.count && (goldY(belt) !== silkY(0) || goldY(belt + 1) !== silkY(1)))
      belt++
    if (belt + vertices > gold.geometry.attributes.position.count) throw new Error('Belt support missing')
    let minBelt = Infinity,
      maxBelt = 0
    const feet = []
    const angle = new T.Vector3()
    const shoulder = body.getObjectByName('ShoulderR')
    const chest = body.getObjectByName('Chest')
    const initial = chest.worldToLocal(shoulder.getWorldPosition(p)).clone()
    let elbowLow = Infinity,
      elbowHigh = -Infinity
    let shoulderTravel = 0,
      elbowError = 0,
      armLengthError = 0
    const tick = 1 / 120
    let clock = 0
    function position(dt, yaw, pitch, load, prepared = 1) {
      clock += dt
      angle.set(0, Math.sin(pitch), -Math.cos(pitch)).applyAxisAngle(up, yaw)
      bow.align(dt, clock, angle, load, undefined, prepared)
      actor.root.updateMatrixWorld(true)
      const m = bow.measure()
      chest.worldToLocal(shoulder.getWorldPosition(p))
      shoulderTravel = Math.max(shoulderTravel, p.distanceTo(initial))
      if (bow.ready && prepared === 1) {
        // Compare the elbow with the wrist in the plane of the shot, independent of camera roll.
        p.fromArray(m.rightElbow).sub(q.fromArray(m.rightWrist))
        p.applyAxisAngle(up, -yaw).applyAxisAngle(a.set(1, 0, 0), -pitch)
        elbowLow = Math.min(elbowLow, p.y)
        elbowHigh = Math.max(elbowHigh, p.y)
      }
      if (load === 1 && bow.ready) {
        p.fromArray(m.rightWrist).sub(q.fromArray(m.rightElbow))
        elbowError = Math.max(elbowError, (p.angleTo(angle) * 180) / Math.PI)
      }
      for (const [key, side] of [
        ['leftWrist', 'L'],
        ['rightWrist', 'R'],
      ]) {
        body.getObjectByName('Wrist' + side).getWorldPosition(p)
        wristError = Math.max(wristError, p.distanceTo(q.fromArray(m[key])))
        body.getObjectByName('Elbow' + side).getWorldPosition(q)
        body.getObjectByName('Shoulder' + side).getWorldPosition(a)
        armLengthError = Math.max(armLengthError, Math.abs(q.distanceTo(p) - 0.296), Math.abs(a.distanceTo(q) - 0.319))
      }
      return m
    }
    position(tick, 0, 0, 1)
    for (let i = 0; i < skin.geometry.attributes.position.count; i++) {
      skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld)
      if (p.y < -1.6) feet.push([i, p.clone()])
    }
    for (const yaw of [-0.85, -0.25, 0, 0.25, 0.85])
      for (const pitch of [-0.35, 0, 0.35])
        for (const draw of [0, 0.25, 0.5, 0.75, 1]) {
          position(tick, yaw, pitch, draw)
          for (const [i, rest] of feet) {
            skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld)
            footError = Math.max(footError, p.distanceTo(rest))
          }
          for (let i = 0; i < vertices; i++) {
            gold.getVertexPosition(belt + i, p).applyMatrix4(gold.matrixWorld)
            silk.getVertexPosition(base + i, q).applyMatrix4(silk.matrixWorld)
            const distance = p.distanceTo(q)
            minBelt = Math.min(minBelt, distance)
            maxBelt = Math.max(maxBelt, distance)
          }
          if (yaw === 0) record(['aim', pitch, draw])
          stances++
        }
    // During recovery the bow can roll. Bound both string segments in all three axes.
    function inspect(m, pitch, draw, time) {
      checks++
      const start = ray.origin.fromArray(m.nock)
      const ends = ['upper', 'lower'].map((key) => new T.Vector3().fromArray(m[key]))
      for (let k = 0; k < meshes.length; k++) {
        const mesh = meshes[k]
        const points = stride[k],
          idx = mesh.geometry.index.array
        for (let i = 0; i < points.length; i += 3)
          mesh
            .getVertexPosition(i / 3, p)
            .applyMatrix4(mesh.matrixWorld)
            .toArray(points, i)
        for (const end of ends) {
          const length = ray.direction.subVectors(end, start).length()
          ray.direction.divideScalar(length)
          const x0 = Math.min(start.x, end.x) - minimum,
            x1 = Math.max(start.x, end.x) + minimum
          const y0 = Math.min(start.y, end.y) - minimum,
            y1 = Math.max(start.y, end.y) + minimum
          const z0 = Math.min(start.z, end.z) - minimum,
            z1 = Math.max(start.z, end.z) + minimum
          for (let i = 0; i < idx.length; i += 3) {
            const A = idx[i] * 3,
              B = idx[i + 1] * 3,
              C = idx[i + 2] * 3
            if (Math.max(points[A], points[B], points[C]) < x0 || Math.min(points[A], points[B], points[C]) > x1)
              continue
            if (
              Math.max(points[A + 1], points[B + 1], points[C + 1]) < y0 ||
              Math.min(points[A + 1], points[B + 1], points[C + 1]) > y1
            )
              continue
            if (
              Math.max(points[A + 2], points[B + 2], points[C + 2]) < z0 ||
              Math.min(points[A + 2], points[B + 2], points[C + 2]) > z1
            )
              continue
            a.fromArray(points, A)
            b.fromArray(points, B)
            c.fromArray(points, C)
            if (ray.intersectTriangle(a, b, c, false, p) && p.distanceTo(start) < length) {
              stringHits++
              minimum = 0
              continue
            }
            let gap = Math.min(
              triangle.closestPointToPoint(start, p).distanceTo(start),
              triangle.closestPointToPoint(end, p).distanceTo(end),
            )
            for (const [s, e] of [
              [a, b],
              [b, c],
              [c, a],
            ]) {
              const distance = Math.sqrt(ray.distanceSqToSegment(s, e, q))
              if (distance < gap && q.distanceTo(start) < length) gap = distance
            }
            if (gap < minimum) {
              minimum = gap
              closest = { pitch, draw, time, part: mesh.material.name }
            }
          }
        }
      }
    }
    // A lowered bow can cross the thigh. Check the initial lift at the same three elevations.
    for (const pitch of [-0.35, 0, 0.35]) {
      for (let i = 0; i <= 24; i++) {
        const prepared = i / 24
        inspect(position(tick, 0, pitch, 0, prepared), pitch, 0, -1 + prepared)
        if (i % 4 === 0 && i < 24) record(['lift', pitch, prepared])
      }
    }
    const liftChecks = checks
    for (const pitch of [-0.35, 0, 0.35])
      for (const draw of [1, 0.5, 0]) {
        for (let i = 0; i < 95; i++) position(tick, 0, pitch, draw)
        inspect(position(tick, 0, pitch, draw), pitch, draw, 0)
        bow.fire(draw)
        shots++
        let t = 0
        for (let i = 0; !bow.ready; i++) {
          if (i > 320) throw new Error('The bow did not return to a ready state.')
          const dt = i < 19 ? 0.00133 : tick
          t += dt
          inspect(position(dt, 0, pitch, 0), pitch, draw, t)
          if (i >= 19 && i % 6 === 0) record(['release', pitch, draw, t])
        }
      }
    return {
      surface,
      skinPoints: source.count,
      duplicates: source.count - unique.size,
      stances,
      beltSamples: vertices * stances,
      minBeltMm: 1000 * minBelt,
      maxBeltMm: 1000 * maxBelt,
      footVertices: feet.length,
      footError,
      wristError,
      shoulderTravel,
      elbowLow,
      elbowHigh,
      elbowError,
      armLengthError,
      shots,
      liftChecks,
      checks,
      stringHits,
      minStringClearanceMm: 1000 * (minimum - 0.0009),
      closest,
    }
  }, process.argv.includes('--surface'))
  const { surface } = stats
  delete stats.surface
  console.log(JSON.stringify({ stats, errors }, null, 2))
  assert.deepEqual(errors, [])
  assert(stats.minBeltMm > 0.2 && stats.maxBeltMm < 3.6)
  assert.equal(stats.duplicates, 0, 'Texture cuts must not split the skin.')
  assert(stats.footVertices > 1000)
  assert(stats.footError < 0.00001)
  assert(stats.wristError < 0.00001)
  assert(stats.shoulderTravel < 0.075)
  assert(stats.elbowError < 5)
  assert(stats.elbowLow > -0.01 && stats.elbowHigh < 0.095)
  assert(stats.armLengthError < 0.00001)
  assert.equal(stats.stringHits, 0)
  assert(stats.minStringClearanceMm > 0)
  if (surface.frames.length) {
    const blender = process.env.BLENDER || '/Applications/Blender.app/Contents/MacOS/Blender'
    execFileSync(
      blender,
      ['-b', '-t', '2', '--factory-startup', '--python-exit-code', '1', '-P', 'tools/rama/body/surface.py'],
      { input: JSON.stringify(surface), stdio: ['pipe', 'inherit', 'inherit'] },
    )
  }
} finally {
  await browser.close()
}
