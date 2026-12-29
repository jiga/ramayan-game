// A shared download must yield an independent shape for each actor.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const base = process.env.DEV || 'http://127.0.0.1:5363/'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] })
try {
  const p = await b.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 360)))
  await p.routeWebSocket(/.*/, () => {})
  await p.goto(base + '?test')
  const result = await p.evaluate(async () => {
    const [{ createRama }, { createSita }] = await Promise.all([
      import('/src/epic/flight/royal.ts'),
      import('/src/epic/trail/sita.ts'),
    ])
    const actors = [createRama, createSita, () => createSita('seated')]
    const solo = []
    for (const create of actors) solo.push(await create())
    const together = await Promise.all(actors.map((create) => create()))
    const mesh = (actor, i) => actor.root.getObjectByName((i === 0 ? 'Rama' : 'Sita') + ' · face and neck').geometry
    const positions = together.map((a, i) => mesh(a, i).attributes.position)
    const same = solo.map((actor, i) =>
      ['position', 'normal', 'color'].every((name) => {
        const a = mesh(actor, i).attributes[name].array
        const b = mesh(together[i], i).attributes[name].array
        return a.length === b.length && a.every((n, j) => Number.isFinite(n) && b[j] === n)
      }),
    )
    const distinct = positions[0].array.some((n, j) => n !== positions[1].array[j])
    for (const actor of [...solo, ...together]) actor.dispose?.()
    return {
      same,
      distinct,
      vertices: positions.map((p) => p.count),
      buffers: new Set(positions.map((p) => p.array.buffer)).size,
    }
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(result.same, [true, true, true])
  assert(result.distinct)
  assert.equal(result.buffers, 3)
  assert(result.vertices.every((n) => n > 0))
  console.log('PASS Solo and parallel positions, normals and colours.', result)
} finally {
  await b.close()
}
