// Trace the actual fireball sizes against every solid on the city shoreline.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const schedule = readFileSync('src/bow.ts', 'utf8').match(/const waves = (\[[\s\S]*?\n\])/)[1]
const launch = JSON.parse(schedule.replace(/,\s*\]/g, ']'))
  .flat()
  .map(([x]) => x)
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  await page.routeWebSocket(/.*/, () => {})
  await page.goto(process.env.BASE || 'http://127.0.0.1:5363/?test')
  const info = await page.evaluate(async (launch) => {
    const [T, { towerShot }, { seaFort }, { coast }, { loadSurfaces }] = await Promise.all([
      import('/node_modules/three/build/three.core.js'),
      import('/src/bow/physics.ts'),
      import('/src/bow/citadel.ts'),
      import('/src/bow/coast.ts'),
      import('/src/bow/surfaces.ts'),
    ])
    const surfaces = await loadSurfaces()
    const city = new T.Scene(),
      shore = new T.Scene()
    const update = seaFort(city, surfaces)
    coast(shore, surfaces)
    update(1.2)
    const zone = new T.Box3(new T.Vector3(-26, -4, -95), new T.Vector3(26, 15, -64))
    const triangles = []
    let meshCount = 0,
      triangleCount = 0
    for (const scene of [city, shore]) {
      scene.updateMatrixWorld(true)
      scene.traverse((node) => {
        if (!node.isMesh) return
        const geom = node.geometry
        const count = node.count || 1
        if (scene === city) {
          meshCount++
          triangleCount += (count * (geom.index?.count || geom.attributes.position.count)) / 3
        }
        if (!node.castShadow) return
        geom.computeBoundingBox()
        for (let index = 0; index < count; index++) {
          const matrix = new T.Matrix4()
          if (node.isInstancedMesh) node.getMatrixAt(index, matrix)
          matrix.premultiply(node.matrixWorld)
          if (!zone.intersectsBox(geom.boundingBox.clone().applyMatrix4(matrix))) continue
          const p = geom.attributes.position
          const points = Array.from({ length: p.count }, (_, i) =>
            new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(matrix),
          )
          const ids = geom.index?.array || points.map((_, i) => i)
          const name = node.name || node.parent.name || (scene === city ? 'citadel' : 'shore')
          for (let j = 0; j < ids.length; j += 3) {
            const tri = new T.Triangle(points[ids[j]], points[ids[j + 1]], points[ids[j + 2]])
            const bounds = new T.Box3().setFromPoints([tri.a, tri.b, tri.c])
            if (zone.intersectsBox(bounds)) triangles.push({ tri, bounds, name })
          }
        }
      })
    }
    const ray = new T.Raycaster()
    const solids = [city, shore]
    const eye = new T.Vector3(0.41, 0.11, 1.24)
    const probe = new T.Vector3()
    const shots = launch.map((x, i) => {
      const id = i + 1
      const sample = (t) => towerShot(id, x, t)
      const { position, radius, velocity } = sample(0)
      ray.set(eye, position.clone().sub(eye).normalize())
      ray.far = position.distanceTo(eye) - radius
      const blocked = ray.intersectObjects(solids, true).find((hit) => hit.object.castShadow)
      ray.set(position, new T.Vector3(0, -1, 0))
      ray.far = 18
      const floor = ray.intersectObject(city, true).find((hit) => hit.object.castShadow)
      let minimum = 1.5,
        obstacle = '',
        location
      const hz = 240
      for (let j = 0; ; j++) {
        const { position: p } = sample(j / hz)
        if (p.z > -67) break
        for (const { bounds, tri, name } of triangles) {
          if (bounds.distanceToPoint(p) > radius + minimum) continue
          const gap = tri.closestPointToPoint(p, probe).distanceTo(p) - radius
          if (gap < minimum) {
            minimum = gap
            obstacle = name
            location = probe.toArray().map((v) => +v.toFixed(2))
          }
        }
      }
      // Each omitted point lies at most half a step from a sample. Speed decreases on this rising path.
      const clearance = minimum - velocity.length() / (2 * hz)
      return {
        id,
        x,
        clearance: +clearance.toFixed(3),
        obstacle,
        location,
        blocked: !!blocked,
        launchGap: floor ? +(floor.distance - radius).toFixed(3) : null,
      }
    })
    const { siege, sootField } = await import('/src/bow/fire.ts')
    const plumes = new T.Scene()
    const density = sootField()
    const drift = siege(plumes, density)
    const air = new T.Vector3()
    let minRise = 1,
      supports = 0
    for (const plume of plumes.children) {
      const base = plume.position.clone()
      base.x += 0.036
      base.y += 0.1
      ray.set(base, new T.Vector3(0, -1, 0))
      ray.far = 0.37
      if (ray.intersectObject(city, true).length) supports++
    }
    const flags = city.getObjectByName('Lanka silks').geometry
    const p = flags.attributes.position,
      uv = flags.attributes.uv
    const rest = p.array.slice()
    let travel = 0,
      slip = 0
    for (let i = 0; i < 24; i++) {
      drift(i / 4)
      update(i / 4)
      for (const plume of plumes.children) {
        air.set(1, 0, 0).applyQuaternion(plume.quaternion)
        minRise = Math.min(minRise, air.y)
        if (air.x >= 0) throw Error('Smoke travelled against the flags.')
      }
      for (let j = 0; j < p.count; j++) {
        const distance = air.fromBufferAttribute(p, j).distanceTo(new T.Vector3().fromArray(rest, 3 * j))
        if (uv.getX(j) === 0) slip = Math.max(slip, distance)
        if (uv.getX(j) === 1) travel = Math.max(travel, distance)
      }
    }
    density.dispose()
    return { meshCount, triangleCount, triangles: triangles.length, supports, minRise, travel, slip, shots }
  }, launch)
  console.log(JSON.stringify(info, null, 2))
  assert.equal(info.shots.length, 18)
  assert(info.supports === 4 && info.minRise > 0.75)
  assert(info.slip < 1e-5 && info.travel > 0.24)
  assert(info.shots.every((p) => !p.blocked && p.clearance > 0))
  assert(info.shots.slice(0, 2).every((p) => p.launchGap !== null && p.launchGap > 0 && p.launchGap < 0.75))
} finally {
  await browser.close()
}
