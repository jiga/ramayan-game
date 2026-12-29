// Check the delivered triangles against the actual bow, through draw, release and the return to brace.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  await page.routeWebSocket(/.*/, () => {})
  await page.goto(process.env.BASE || 'http://127.0.0.1:5363/')
  const result = await page.evaluate(async () => {
    const { createArcher } = await import('/src/rama/archer.ts')
    const { createWeapon } = await import('/src/bow/weapon.ts')
    const { haloMap, vec } = await import('/src/bow/art.ts')
    const { loadSurfaces } = await import('/src/bow/surfaces.ts')
    const { nockTime, reloadTime } = await import('/src/bow/physics.ts')
    const [actor, surfaces] = await Promise.all([createArcher(), loadSurfaces()])
    const [grip, hook] = actor.root.getObjectByName('Rama • hands').children
    const bow = createWeapon(actor.root.clone(false), haloMap(), surfaces, actor)
    const arrow = actor.root.getObjectByName('Divine arrow')
    const pieces = arrow.children.filter((part) => part.morphTargetInfluences)
    const mesh = ({ geometry }) => ({
      points: [...geometry.attributes.position.array],
      faces: [...geometry.index.array],
      modes: geometry.morphAttributes.position.map((target) => [...target.array]),
    })
    const frames = []
    const forward = vec(0, 0, -1)
    const count = hook.geometry.attributes.position.count
    const faces = hook.geometry.index.array
    const data = new Float64Array(count * 3)
    const point = vec()
    // Project each triangle onto the plane normal to its strand. The string centre is the origin.
    const project = (slope, lower, offset) => {
      const k = 1 / Math.sqrt(1 + slope * slope)
      const factor = 1 / Math.sqrt(1 + lower * lower)
      for (let i = 0; i < count; i++) {
        hook.getVertexPosition(i, point).multiplyScalar(1000).add(offset)
        data[3 * i] = point.x
        data[3 * i + 1] = point.y
        data[3 * i + 2] = point.y >= 0 ? (point.z + slope * point.y) * k : (point.z - lower * point.y) * factor
      }
      const pad = [1e6, 1e6, 1e6]
      for (let j = 0; j < faces.length; j += 3) {
        const mean = (data[3 * faces[j] + 1] + data[3 * faces[j + 1] + 1] + data[3 * faces[j + 2] + 1]) / 3
        const digit = mean > 0 ? 0 : mean > -25 ? 1 : 2
        let sign = 0
        for (let e = 0; e < 3; e++) {
          const a = 3 * faces[j + e],
            b = 3 * faces[j + ((e + 1) % 3)]
          const x = data[a],
            z = data[a + 2],
            dx = data[b] - x,
            dz = data[b + 2] - z
          const f = Math.min(1, Math.max(0, -(x * dx + z * dz) / (dx * dx + dz * dz + 1e-24)))
          pad[digit] = Math.min(pad[digit], (x + dx * f) ** 2 + (z + dz * f) ** 2)
          sign += Math.sign(x * dz - z * dx)
        }
        if (Math.abs(sign) === 3) pad[digit] = 0
      }
      return pad.map(Math.sqrt)
    }
    function contact() {
      // The hand and bow turn during recovery. Express the string in the
      // same coordinates as the finger triangles before measuring the gap.
      const pose = bow.measure()
      const nock = hook.worldToLocal(vec(...pose.nock))
      const upper = hook.worldToLocal(vec(...pose.upper)).sub(nock)
      const lower = hook.worldToLocal(vec(...pose.lower)).sub(nock)
      if (Math.abs(upper.x) + Math.abs(lower.x) > 1e-7) throw Error('String plane and hand orientation disagree.')
      const slope = -upper.z / upper.y
      const offset = nock.multiplyScalar(-1000)
      if (arrow.visible) {
        arrow.updateWorldMatrix(true, false)
        const matrix = hook.matrixWorld.clone().invert().multiply(arrow.matrixWorld).toArray()
        frames.push({ matrix, curl: [...hook.morphTargetInfluences], flex: [...pieces[0].morphTargetInfluences] })
      }
      return { slope, distances: project(slope, lower.z / lower.y, offset) }
    }
    let minimum = Infinity,
      maximum = 0,
      lowerGap = Infinity,
      released = Infinity,
      resetMinimum = Infinity,
      resetMaximum = 0
    const samples = []
    for (let i = 0; i <= 128; i++) {
      bow.align(0, 0, forward, i / 128)
      const { slope, distances } = contact()
      if (i % 64 === 0) samples.push({ draw: i / 128, slope, distances })
      minimum = Math.min(minimum, ...distances)
      maximum = Math.max(maximum, distances[0], distances[1])
      lowerGap = Math.min(lowerGap, distances[2])
    }
    let releaseSamples = 0,
      resetSamples = 0
    for (let i = 0; i <= 8; i++) {
      bow.align(0, 0, forward, i / 8)
      bow.fire(i / 8)
      let age = 0
      const advance = (time) => {
        bow.align(time - age, time, forward, 0)
        age = time
      }
      for (let j = 0; j <= 48; j++) {
        advance(j / 12000)
        released = Math.min(released, ...contact().distances)
        releaseSamples++
      }
      for (let t = 0.009; t < nockTime - 0.07; t += 0.005) advance(t)
      // At the catch the string has no bend. The fingers must fit this angle too.
      for (let ms = -70; ms <= Math.round(1000 * (reloadTime - nockTime)); ms += ms < 0 ? 1 : 5) {
        advance(nockTime + ms / 1000)
        const { distances } = contact()
        if (distances.some((v) => v <= 0.9)) samples.push({ draw: i / 8, ms, distances })
        resetMinimum = Math.min(resetMinimum, ...distances)
        if (ms >= 0) resetMaximum = Math.max(resetMaximum, distances[0], distances[1])
        resetSamples++
      }
    }
    const left = grip.geometry.attributes.position
    let gripRadius = Infinity
    for (let i = 0; i < left.count; i++)
      gripRadius = Math.min(gripRadius, 1000 * Math.hypot(left.getX(i), left.getZ(i)))
    return {
      contact: { hand: mesh(hook), shaft: pieces.map(mesh), frames },
      samples,
      minimum,
      maximum,
      released,
      gripRadius,
      lowerGap,
      heldSamples: 129,
      releaseSamples,
      resetSamples,
      resetMinimum,
      resetMaximum,
    }
  })
  const { contact, ...metrics } = result
  console.log(JSON.stringify(metrics, null, 2))
  assert(result.minimum > 0.9 && result.maximum < 1.12)
  assert(result.released > 0.9)
  assert(result.lowerGap > 3, 'The relaxed fingers must stay behind the lower strand.')
  assert(result.resetMinimum > 0.9 && result.resetMaximum < 1.12)
  assert(result.gripRadius > 19.15 && result.gripRadius < 19.6)
  const scan = spawnSync('uv', ['run', 'tools/rama/hands/nock.py'], {
    input: JSON.stringify(contact),
    stdio: ['pipe', 'inherit', 'inherit'],
  })
  if (scan.error) throw scan.error
  assert.equal(scan.status, 0, 'The nock or feathers intersected the fingers')
} finally {
  await browser.close()
}
