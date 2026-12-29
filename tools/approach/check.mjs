// Shoot rays through the built deck and the loaded character. Use Chrome against the local Vite server.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  await page.routeWebSocket(/.*/, () => {})
  await page.goto(process.env.BASE || 'http://127.0.0.1:5363/?test')
  const info = await page.evaluate(async () => {
    const [T, { createGame }, { bridgeLip, deckHeight, seaLevel }, { bowl }] = await Promise.all([
      import('/node_modules/three/build/three.core.js'),
      import('/src/bow.ts'),
      import('/src/bow/physics.ts'),
      import('/src/bow/approach/masonry.ts'),
    ])
    const noop = () => {}
    const game = await createGame({
      canvas: document.createElement('canvas'),
      hud: noop,
      sound: noop,
      finish: noop,
      flash: noop,
      touch: false,
    })
    game.resize(1190, 744)
    game.key('Space', true)
    for (let i = 0; i < 105; i++) game.update(1 / 120)
    const scene = game.scene,
      deck = scene.getObjectByName('Ram Setu')
    scene.updateMatrixWorld(true)
    const surface = deck.getObjectByName('Setu · paving')
    const wall = deck.getObjectByName('Setu · sea wall')
    const lights = deck.getObjectByName('Bridge lamps')
    const ray = new T.Raycaster()
    ray.ray.direction.set(0, -1, 0)
    const height = (x, z, item) => {
      ray.ray.origin.set(x, 1, z)
      return ray.intersectObject(item, true)[0]?.point.y ?? -Infinity
    }
    const bounds = new T.Box3().setFromObject(surface)
    const actor = scene.getObjectByName('RamaBody')
    let contacts = 0,
      maxGap = 0,
      meshes = 0,
      triangles = 0,
      issues = 0
    const point = new T.Vector3()
    actor.traverse((part) => {
      if (!part.isMesh || part.material.name !== 'RamaSkin') return
      for (let j = 0; j < part.geometry.attributes.position.count; j++) {
        part.getVertexPosition(j, point).applyMatrix4(part.matrixWorld)
        if (point.y > deckHeight + 0.003) continue
        contacts++
        maxGap = Math.max(maxGap, Math.abs(height(point.x, point.z, surface) - deckHeight))
      }
    })
    deck.traverse((node) => {
      if (!node.isMesh) return
      meshes++
      triangles += (node.geometry.index.count / 3) * (node.count || 1)
      for (const attr of Object.values(node.geometry.attributes))
        for (const value of attr.array) if (!Number.isFinite(value)) issues++
    })
    // A shaft a metre above the deck can pass each defended lane.
    ray.ray.direction.set(0, 0, -1)
    let blocked = 0
    for (let i = 0; i <= 32; i++) {
      ray.ray.origin.set(-2.38 + (4.76 * i) / 32, deckHeight + 1.0, 0.02)
      if (ray.intersectObject(deck, true).length) blocked++
    }
    ray.ray.direction.set(0, -1, 0)
    const lamps = [-1, 1].map((sign) => height(sign * bowl.x, bowl.z, lights) - deckHeight)
    const vanaras = []
    for (const model of scene.children.filter((node) => node.getObjectByName('Vanara'))) {
      const feet = [new T.Box3(), new T.Box3()]
      model.traverse((node) => {
        if (!node.isSkinnedMesh) return
        for (let i = 0; i < node.geometry.attributes.position.count; i++) {
          node.getVertexPosition(i, point).applyMatrix4(node.matrixWorld)
          if (point.y > deckHeight + 0.035) continue
          feet[point.x > model.position.x ? 1 : 0].expandByPoint(point)
        }
      })
      for (const foot of feet)
        if (!foot.isEmpty()) {
          const center = foot.getCenter(new T.Vector3())
          vanaras.push({
            x: center.x,
            z: center.z,
            bottom: foot.min.y - deckHeight,
            plane: height(center.x, center.z, surface) - deckHeight,
          })
        }
    }
    const data = {
      meshes,
      triangles,
      issues,
      blocked,
      contacts,
      maxGap,
      lipError: Math.abs(bounds.min.z - bridgeLip),
      topError: Math.abs(bounds.max.y - deckHeight),
      breadth: bounds.max.x - bounds.min.x,
      foundationDepth: seaLevel - new T.Box3().setFromObject(wall).min.y,
      lamps,
      vanaras,
    }
    game.dispose()
    return data
  })
  console.log(JSON.stringify(info, null, 2))
  assert(info.issues === 0 && info.blocked === 0)
  assert(info.contacts > 20 && info.maxGap < 0.001)
  assert(info.lipError < 0.01 && info.topError < 0.001)
  assert(info.breadth > 5.68 && info.breadth <= 5.7 && info.foundationDepth > 0.4)
  assert(info.lamps.every((h) => h > 0.58 && h < 0.8))
  assert(
    info.vanaras.length === 4 && info.vanaras.every((v) => Math.abs(v.plane) < 0.001 && Math.abs(v.bottom) < 0.001),
  )
} finally {
  await browser.close()
}
