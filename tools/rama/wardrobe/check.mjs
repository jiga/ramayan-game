// Run the original shot in Chrome. Add --contact to send the posed surfaces to Blender.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright'

const contact = process.argv.includes('--contact')
const stress = process.argv.includes('--stress')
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
  const { stats, frames } = await page.evaluate(
    async ({ contact, stress }) => {
      const [{ createArcher }, { createWeapon }, { loadSurfaces }, { haloMap }, { seamSize }, T] = await Promise.all([
        import('/src/rama/archer.ts'),
        import('/src/bow/weapon.ts'),
        import('/src/bow/surfaces.ts'),
        import('/src/bow/art.ts'),
        import('/src/rama/wardrobe/weave.ts'),
        import('/node_modules/three/build/three.core.js'),
      ])
      const [actor, materials] = await Promise.all([createArcher(), loadSurfaces()])
      const bow = createWeapon(new T.Scene(), haloMap(), materials, actor)
      const meshes = {}
      const body = actor.root.children[0]
      body.traverse((node) => {
        if (node.isMesh) meshes[node.material.name] = node
      })
      const { RamaSkin: skin, ShoulderWrap: sash, SaffronSilk: cloth, ZariSilk: trim, Rudraksha: beads } = meshes
      const { position, normal } = cloth.geometry.attributes
      if (position !== trim.geometry.attributes.position || normal !== trim.geometry.attributes.normal)
        throw new Error('Detached embroidery')
      const first = sash.geometry.attributes.position.count - seamSize
      const p = new T.Vector3(),
        q = p.clone(),
        a = p.clone(),
        b = p.clone(),
        up = new T.Vector3(0, 1, 0)
      const corner = (mesh, i, v) => mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld)
      const strands = body.getObjectByName('RamaBody').userData.strands
      const ranges = strands.map((s) => s.pieces.filter(([name]) => name === 'Rudraksha'))
      const middle = ranges.map((nodes) => nodes[Math.floor(nodes.length / 2)][1])
      const rest = beads.geometry.attributes.position.clone()
      const start = ranges[0][0][1]
      const [, last, count] = ranges.at(-1).at(-1)
      const end = last + count
      const encode = (arr) => {
        const bytes = new Uint8Array(arr.buffer)
        let text = ''
        for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
        return btoa(text)
      }
      const frames = contact
        ? {
            skin: encode(Uint32Array.from(skin.geometry.index.array)),
            sash: encode(Uint32Array.from(sash.geometry.index.array)),
            cloth: encode(Uint32Array.from([...cloth.geometry.index.array, ...trim.geometry.index.array])),
            beads: encode(
              Uint32Array.from(
                beads.geometry.index.array.filter((i) => i >= start && i < end),
                (i) => i - start,
              ),
            ),
            seeds: ranges.flat().map(([, offset]) => offset - start),
            strand: ranges.flatMap((nodes, i) => nodes.map(() => i)),
            seamSize,
            poses: [],
          }
        : null
      function vertices(mesh, from = 0, to = mesh.geometry.attributes.position.count) {
        const coords = new Float32Array((to - from) * 3)
        for (let i = from; i < to; i++) corner(mesh, i, p).toArray(coords, (i - from) * 3)
        return encode(coords)
      }
      const stats = {
        steps: 0,
        maxGap: 0,
        minLength: Infinity,
        maxLength: 0,
        maxTurn: 0,
        motion: middle.map(() => 0),
        drift: 0,
        lift: 0,
      }
      const path = new T.Box3()
      const heading = p.clone()
      let time = 0
      function update(dt, yaw, pitch, load, sample = false) {
        time += dt
        bow.align(dt, time, heading.set(0, Math.sin(pitch), -Math.cos(pitch)).applyAxisAngle(up, yaw), load)
        actor.root.updateMatrixWorld(true)
        for (let i = 0; i < seamSize; i++) {
          const gap = corner(sash, first + i, p).distanceTo(corner(cloth, i, q))
          stats.maxGap = Math.max(stats.maxGap, gap)
        }
        let length = 0
        for (let i = seamSize / 2; i < position.count - seamSize; i += seamSize) {
          a.subVectors(corner(cloth, i + seamSize, p), corner(cloth, i, q))
          if (i >= seamSize) stats.maxTurn = Math.max(stats.maxTurn, (a.angleTo(b) * 180) / Math.PI)
          length += a.length()
          b.copy(a)
        }
        stats.minLength = Math.min(stats.minLength, length)
        stats.maxLength = Math.max(stats.maxLength, length)
        if (load === 1) path.expandByPoint(p)
        middle.forEach((i, j) => {
          q.fromBufferAttribute(rest, i)
          beads.applyBoneTransform(i, q).applyMatrix4(beads.matrixWorld)
          stats.motion[j] = Math.max(stats.motion[j], q.distanceTo(corner(beads, i, p)))
        })
        if (frames && sample)
          frames.poses.push({
            time,
            skin: vertices(skin),
            sash: vertices(sash),
            cloth: vertices(cloth),
            beads: vertices(beads, start, end),
          })
        stats.steps++
      }
      const tick = 1 / 120
      if (stress) {
        // Repeat six shots with reproducible input and the game’s actual limits on turns.
        const { createTurn } = await import('/src/rama/turn.ts')
        const turn = createTurn()
        let seed = 9143
        const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
        const aim = p.clone()
        let yaw, pitch
        const sample = (dt, draw, inspect) => {
          aim.set(0, Math.sin(pitch), -Math.cos(pitch)).applyAxisAngle(up, yaw)
          const f = turn(dt, aim)
          update(dt, Math.atan2(-f.x, -f.z), Math.asin(f.y), draw, inspect)
        }
        for (let trial = 0; trial < 6; trial++) {
          const load = [0.4, 0.75, 1, 1, 0.85, 1][trial]
          for (let n = 0; n < 144; n++) {
            if (n % 66 === 0) {
              yaw = (random() - 0.5) * 1.55
              pitch = (random() - 0.5) * 0.68
            }
            sample(tick, load * T.MathUtils.smootherstep(n, 0, 91), n % 24 === 11)
          }
          bow.fire(load)
          for (let n = 0; n < 164; n++) {
            if (n === 38) {
              yaw = (random() - 0.5) * 1.55
              pitch = (random() - 0.5) * 0.68
            }
            sample(n < 19 ? 1 / 750 : tick, 0, [0, 18, 34, 43, 55, 62, 70, 80, 110, 160].includes(n))
          }
        }
      } else {
        for (let i = 0; i < 638; i++) {
          const t = i * tick
          update(
            tick,
            0.184 + 0.083 * Math.sin(t * 2.06),
            0.248 + 0.074 * Math.sin(t * 4.36),
            T.MathUtils.clamp((t - 0.25) / 0.78, 0, 1),
            i % 30 === 0,
          )
        }
        const held = [cloth, sash, beads].map((mesh) => mesh.geometry.attributes.position.array)
        const before = held.map((v) => v.slice())
        for (let i = 0; i < 20; i++) bow.align(0, time, heading, 1)
        held.forEach((v, k) => {
          for (let i = 0; i < v.length; i++) stats.drift = Math.max(stats.drift, Math.abs(v[i] - before[k][i]))
        })
        bow.fire(1)
        for (let i = 0; i < 180; i++)
          update(
            tick,
            0.18 + 0.39 * Math.sin(i / 63),
            0.15 - 0.39 * Math.sin(i / 45),
            0,
            i < 75 ? i % 5 === 0 : i % 25 === 0,
          )
        // The game can hold the bow at the same timestamp and can slow the first frames after release.
        update(0, 0, 0, 0)
        for (const dt of [1 / 750, 1 / 240, 1 / 120, 1 / 60, 1 / 30])
          for (let i = 0; i < 18; i++) update(dt, 0.08, -0.013, 0.5)
      }
      stats.lift = path.getSize(p).y
      actor.dispose()
      return { stats, frames }
    },
    { contact, stress },
  )
  console.log(stats)
  assert.deepEqual(errors, [])
  assert.equal(stats.drift, 0)
  assert(stats.maxGap < 0.000001)
  assert(stats.minLength > 1 && stats.maxLength < 1.22)
  assert(stats.maxTurn < 65)
  assert(stats.lift > 0.16)
  assert(stats.motion.every((d) => d > 0.001 && d < 0.04))
  if (frames) {
    assert.equal(frames.poses.length, stress ? 96 : 42)
    const blender =
      process.env.BLENDER ||
      (process.platform === 'darwin' ? '/Applications/Blender.app/Contents/MacOS/Blender' : 'blender')
    const checked = spawnSync(
      blender,
      ['-b', '-t', '2', '--factory-startup', '--python-exit-code', '1', '-P', 'tools/rama/wardrobe/contact.py'],
      {
        input: JSON.stringify(frames),
        stdio: ['pipe', 'inherit', 'inherit'],
      },
    )
    if (checked.error) throw checked.error
    assert.equal(checked.status, 0)
  }
} finally {
  await browser.close()
}
