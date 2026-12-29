// Run against the Vite server. The main browser test also checks the packaged game and real inputs.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] })
try {
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:5363/?test')
  const results = await page.evaluate(async () => {
    const { createGame } = await import('/src/setu.ts')
    const { PITCH, v } = await import('/src/setu/materials.ts')
    const { surfaceAt } = await import('/src/setu/support.ts')
    const canvas = document.createElement('canvas')
    const noop = () => {}
    const host = { canvas, hud: noop, sound: noop, finish: noop, flash: noop, touch: false }
    const [game, control] = await Promise.all([createGame(host), createGame(host)])
    const tick = (g, n = 1) => {
      for (let i = 0; i < n; i++) g.update(1 / 120)
    }
    function tap(g, id) {
      const { x, y } = g.state().stones.find((s) => s.i === id)
      g.pointer('down', x, y)
      g.pointer('up', x, y)
    }
    for (const g of [game, control]) {
      g.resize(1280, 720)
      tick(g, 210)
    }
    tap(game, 6)
    const motion = { overshoot: 0, peakWake: 0, neighbor: 0, settling: 0 }
    for (let i = 1; i <= 300; i++) {
      tick(game)
      tick(control)
      const { stones, water } = game.state()
      const tile = stones.find((s) => s.i === 6)
      const atFive = (s) => s.find((p) => p.i === 5).height
      motion.overshoot = Math.max(motion.overshoot, (180 * (tile.angle - tile.target)) / Math.PI)
      motion.peakWake = Math.max(motion.peakWake, water.peak)
      motion.neighbor = Math.max(motion.neighbor, Math.abs(atFive(stones) - atFive(control.state().stones)))
      if (Math.abs(tile.angle - tile.target) > Math.PI / 180 || Math.abs(tile.spin) > 0.08)
        motion.settling = i / 120
    }
    motion.residual = game.state().water.peak
    for (let j = 0; j < 25; j++) tap(control, 6)
    tap(control, 2)
    tap(control, 8)
    for (let i = 0; i < 360 && control.state().crossingTime < 0; i++) tick(control)
    const burst = control.state()
    motion.aligned = burst.crossingTime >= 0 && burst.stones.every((s) => Math.abs(s.angle - s.target) < 0.1)
    control.dispose()

    const p = v(0, 0, 0)
    const feet = [0, 1, 2].map((i) => {
      const runner = game.scene.getObjectByName('Runner ' + i)
      let skin
      runner.traverse((obj) => {
        if (obj.isSkinnedMesh && obj.material.name === 'fur') skin = obj
      })
      return ['R', 'L'].map((side) => {
        const foot = runner.getObjectByName('Foot' + side)
        const k = skin.skeleton.bones.indexOf(foot)
        const { skinIndex, skinWeight } = skin.geometry.attributes
        const ids = []
        for (let i = 0; i < skinIndex.count; i++)
          for (let j = 0; j < 4; j++) {
            if (skinIndex.getComponent(i, j) === k && skinWeight.getComponent(i, j) > 0.85) {
              ids.push(i)
              break
            }
          }
        return { foot, skin, ids, previous: -1, local: v(0, 0, 0) }
      })
    })
    const contact = { samples: 0, slip: 0, soleGap: 0, clearance: Infinity, minSpacing: Infinity }
    const bridges = []
    const routes = [
      [2, 8],
      [1, 2, 2, 7, 12, 14, 9],
      [5, 0, 6, 11, 11, 12, 7, 7, 8, 8, 4, 4, 4, 9, 9],
    ]
    for (const route of routes) {
      for (const id of route) {
        tap(game, id)
        tick(game, 19)
      }
      const start = game.state()
      if (start.phase !== 'crossing') throw Error('A bridge did not connect.')
      bridges.push(start.crossingDuration)
      for (const tile of start.stones) {
        const vertices = game.scene.getObjectByName('Bridge ' + tile.i).geometry.attributes.position
        for (let i = 0; i < vertices.count; i++) {
          p.fromBufferAttribute(vertices, i)
          const radius = Math.hypot(p.x, p.z) + Math.abs(p.y) * Math.hypot(0.103, 0.103)
          contact.clearance = Math.min(contact.clearance, PITCH - 2 * radius)
        }
      }
      // Compare each foot with its own moving surface at 60 samples per second.
      while (game.state().phase === 'crossing') {
        tick(game, 2)
        const s = game.state()
        if (s.phase !== 'crossing' || s.crossingTime < 0 || s.crossingTime > s.crossingDuration) continue
        game.scene.updateMatrixWorld(true)
        for (const [i, r] of s.runners.entries()) {
          for (const other of s.runners.slice(0, i))
            contact.minSpacing = Math.min(contact.minSpacing, Math.hypot(r.x - other.x, r.z - other.z))
          for (const [j, mark] of r.feet.entries()) {
            const f = feet[i][j]
            if (mark.tile === undefined) {
              f.previous = -1
              continue
            }
            const stone = game.scene.getObjectByName('Bridge ' + mark.tile)
            const inv = stone.matrixWorld.clone().invert()
            const anchor = v(j ? 0.017 : -0.017, -0.092, 0.071)
              .applyMatrix4(f.foot.matrixWorld)
              .applyMatrix4(inv)
            if (f.previous === mark.tile) contact.slip = Math.max(contact.slip, anchor.distanceTo(f.local))
            f.previous = mark.tile
            f.local.copy(anchor)
            f.skin.skeleton.update()
            const transfer = inv.multiply(f.skin.matrixWorld)
            let gap = Infinity
            for (const id of f.ids) {
              f.skin.getVertexPosition(id, p).applyMatrix4(transfer)
              gap = Math.min(gap, p.y - surfaceAt(stone.geometry, p.x, p.z))
            }
            contact.soleGap = Math.max(contact.soleGap, Math.abs(gap))
            contact.samples++
          }
        }
      }
      tick(game, 75)
    }
    const { turns, phase } = game.state()
    game.dispose()
    return { motion, contact, bridges, turns, phase }
  })
  const { motion, contact } = results
  assert.equal(results.phase, 'won')
  assert.equal(results.turns, 25)
  assert(motion.aligned && motion.neighbor > 0.001 && motion.peakWake > 0.03 && motion.residual < 0.02)
  assert(motion.overshoot > 2 && motion.overshoot < 15 && motion.settling < 1.5)
  assert(contact.clearance > 0 && contact.minSpacing > 0.3 && contact.samples > 1000)
  assert(contact.slip < 1e-5 && contact.soleGap < 1e-5)
  console.log(JSON.stringify(results, null, 2))
} finally {
  await browser.close()
}
