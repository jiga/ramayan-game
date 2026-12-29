// Capture the actual bow, grip and arrow. The projectile renderer sets flex, spin and heading.
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
let capture
try {
  const page = await browser.newPage()
  await page.routeWebSocket(/.*/, () => {})
  await page.goto(process.env.BASE || 'http://127.0.0.1:5363/')
  capture = await page.evaluate(async () => {
    const { createArcher } = await import('/src/rama/archer.ts')
    const { haloMap, vec } = await import('/src/bow/art.ts')
    const { createWeapon } = await import('/src/bow/weapon.ts')
    const { loadSurfaces } = await import('/src/bow/surfaces.ts')
    const { sootField } = await import('/src/bow/fire.ts')
    const { projectiles } = await import('/src/bow/projectiles.ts')
    const { shoot, Volley, arrowLength } = await import('/src/bow/physics.ts')
    const [actor, surfaces] = await Promise.all([createArcher(), loadSurfaces()])
    const scene = actor.root.clone(false)
    const halo = haloMap()
    const render = projectiles(scene, surfaces, halo, sootField())
    const arrow = scene.getObjectByName('Divine arrow')
    const parts = arrow.children.filter((p) => p.morphTargetInfluences)
    const hand = actor.root.getObjectByName('Rama • hands').children[0]
    const mesh = ({ geometry }) => ({
      xyz: [...geometry.attributes.position.array],
      faces: [...geometry.index.array],
      modes: (geometry.morphAttributes.position || []).map((mode) => [...mode.array]),
    })
    const model = {
      feathers: [mesh(parts.find((p) => p.name === 'Fletching'))],
      shaft: parts.filter((p) => p.name !== 'Fletching').map(mesh),
      hand: [mesh(hand)],
    }
    const frames = []
    for (const charge of [0, 0.25, 0.5, 0.75, 1]) {
      const bow = createWeapon(scene, halo, surfaces, actor)
      const handle = actor.root.getObjectByName('Plaited grip')
      const rest = actor.root.getObjectByName('Arrow rest')
      const loaded = actor.root.getObjectByName('Divine arrow')
      const direction = vec(0, 0, -1)
      const frame = (item, draw, age, weights) => {
        handle.parent.updateWorldMatrix(true, false)
        const origin = handle.parent.matrixWorld.clone().invert()
        const relative = (o) => {
          o.updateWorldMatrix(true, false)
          return origin.clone().multiply(o.matrixWorld).toArray()
        }
        if (!frames.length) {
          model.hand[0].matrix = relative(hand)
          model.grip = handle.children.map((part) => ({ ...mesh(part), matrix: relative(part) }))
          model.rest = rest.children.map(mesh)
          model.pad = [mesh(rest.children.find((p) => p.material === surfaces.leather))]
        }
        if (relative(hand).some((v, i) => Math.abs(v - model.hand[0].matrix[i]) > 1e-7))
          throw new Error('The hand slipped on the grip.')
        frames.push({ draw, age, weights, arrow: relative(item), rest: relative(rest) })
      }
      if (charge === 0) {
        for (let i = 0; i <= 280; i++) {
          bow.align(0, 0, direction, i / 280)
          frame(loaded, i / 280, -1, [0, 0])
        }
      }
      bow.align(0, 0, direction, charge)
      const shot = shoot(0, bow.tip, bow.direction, charge)
      shot.orientation = bow.orientation
      const volley = new Volley()
      volley.arrows.push(shot)
      bow.fire(charge)
      // Sample the launch every 100 microseconds. Use 25 microseconds while the feathers pass the grip.
      for (let us = 0; us <= 19200; us += us >= 10000 && us < 18000 ? 25 : 100) {
        const dt = us / 1e6 - shot.age
        volley.update(dt)
        bow.align(dt, shot.age, direction, 0)
        render(volley, shot.age)
        if (loaded.visible === arrow.visible) throw new Error('There must be one visible shaft through the stroke.')
        const visible = loaded.visible ? loaded : arrow
        const spine = visible.children.find((part) => part.morphTargetInfluences)
        const point = visible.localToWorld(vec(0, arrowLength, 0))
        if (point.distanceTo(shot.position) > 1e-6) throw new Error('Visible arrowhead diverged from the shot.')
        frame(visible, charge, shot.age, [...spine.morphTargetInfluences])
      }
      handle.parent.parent.removeFromParent()
    }
    return JSON.stringify({ model, frames })
  })
} finally {
  await browser.close()
}
const result = spawnSync('uv', ['run', 'tools/rama/hands/clearance.py'], {
  input: capture,
  stdio: ['pipe', 'inherit', 'inherit'],
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
