import * as T from 'three'
import { Batch, turn } from '../bow/shape'
import { tau } from '../bow/art'
import { ring } from '../epic/court/art'
import { nameFont, nameOnStone } from '../setu/slabs'
import type { Point, Terrain } from './contract'
import type { Journey } from './save'
import { dist, clamp, damp } from './physics'
import { band, gilt, type Stone } from './stone'

export async function causeway(scene: T.Scene, terrain: Terrain, a: Stone, save: Journey) {
  await document.fonts.load(nameFont, nameOnStone)
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 642
  const ctx = canvas.getContext('2d')!
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.font = nameFont
  ctx.lineJoin = 'round'
  ctx.lineWidth = 26
  ctx.strokeStyle = '#472011'
  ctx.strokeText(nameOnStone, 512, 387, 928)
  ctx.fillStyle = '#ffdf98'
  ctx.fillText(nameOnStone, 512, 387, 928)
  const ink = new T.CanvasTexture(canvas)
  ink.anisotropy = 8
  ink.colorSpace = T.SRGBColorSpace
  const mat = new T.MeshStandardMaterial({
    map: ink,
    transparent: true,
    alphaTest: 0.37,
    emissiveMap: ink,
    emissive: 0xffad4a,
    emissiveIntensity: 1.26,
    roughness: 0.49,
    metalness: 0.36,
  })
  const glyph = new T.Mesh(new T.PlaneGeometry(1.674, 1.049).rotateX(-Math.PI / 2), mat)
  glyph.position.set(0, 0.009, -0.345)
  glyph.scale.setScalar(0.844)
  const stone = new Batch()
  stone.add(
    a.deep,
    turn(
      [
        [-0.87, 0.87],
        [-0.54, 1.04],
        [-0.22, 1.057],
        [-0.126, 1.064],
        [-0.046, 1.03],
        [-0.011, 0.993],
        [0, 0],
      ],
      18,
    ),
    0xe4e6ed,
    2,
  )
  stone.add(
    a.carve,
    band(
      turn(
        [
          [-0.389, 1.054],
          [-0.109, 1.093],
        ],
        18,
      ),
      3,
    ),
    0xf4dbc5,
    6,
  )
  stone.add(a.gold, ring(0.932, 0.022, 0, 48), gilt)
  stone.add(a.gold, ring(0.841, 0.008, 0.004, 48), gilt)
  for (let j = 0; j < 32; j++)
    stone.add(
      a.gold,
      new T.OctahedronGeometry(0.026)
        .scale(1, 0.42, 1.63)
        .translate(0, 0.004, 0.885)
        .rotateY((j * tau) / 32),
      gilt,
    )
  const slab = stone.build('Stone of Ram Setu')
  const stones = Array.from({ length: 7 }, (_, i) => {
    const root = slab.clone(),
      label = glyph.clone(),
      mark = 'stone-' + i
    scene.add(root)
    const settled = save.has(mark)
    const target = settled ? 0 : [2, 3, 1, 2, 3, 1, 3][i]
    root.rotation.y = (target * Math.PI) / 2
    root.position.set(0, settled ? 0.132 : -0.18, -172 - i * 2)
    const point = new T.Mesh(
      new T.ConeGeometry(0.146, 0.325, 3).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({ color: 0xffbf44, emissive: 0xff7822, emissiveIntensity: 0.96 }),
    )
    point.position.set(0, 0.019, -0.646)
    root.add(label, point)
    label.visible = settled
    point.visible = !settled
    return { root, label, mark, settled, target, point, spin: 0, sink: 0, vy: 0 }
  })
  let index = stones.filter((x) => x.settled).length
  const under = (x: number, z: number) => {
    const slab = stones[Math.round((-172 - z) * 0.5)]
    return slab?.settled && Math.abs(x) < 0.996 && Math.hypot(x, z - slab.root.position.z) < 1.036 ? slab : undefined
  }
  const base = terrain.floor
  const surface = terrain.surface
  terrain.floor = (x, z) => under(x, z)?.root.position.y ?? base(x, z)
  terrain.surface = (x, z) => (under(x, z) ? 'stone' : surface(x, z))
  function update(t: number, dt: number, player: Point, feedback: (p: T.Vector3) => void) {
    const active = save.has('boss')
    for (const [i, s] of stones.entries()) {
      const p = s.root.position
      const carrying = s.settled && dist(player, p) < 0.96
      s.vy += (-117 * (s.sink - (carrying ? 0.038 : 0)) - 13.82 * s.vy) * dt
      s.sink += s.vy * dt
      const angle = (s.target * Math.PI) / 2
      s.spin += ((angle - s.root.rotation.y) * 216 - s.spin * 23.3) * dt
      s.root.rotation.y += s.spin * dt
      if (
        i === index &&
        active &&
        s.target % 4 === 0 &&
        Math.abs(s.root.rotation.y - angle) < 0.019 &&
        Math.abs(s.spin) < 0.41
      ) {
        s.settled = true
        save.finish(s.mark, 5)
        index++
        feedback(p)
      }
      const target = s.settled ? 0.136 - s.sink : active && i === index ? 0.047 : -0.217
      p.y = damp(p.y, terrain.water + target + 0.0121 * Math.sin(2.13 * t + 0.74 * i), 10.841, dt)
      s.label.visible = s.settled
      s.point.visible = i === index && active
      s.point.material.emissiveIntensity = 1.6 + Math.sin(3 * t)
    }
  }
  return {
    update,
    get done() {
      return index === stones.length
    },
    get next() {
      return stones[index]?.root.position
    },
    get count() {
      return index
    },
    turn() {
      const active = stones[index]
      if (!active || active.target % 4 === 0) return
      active.target++
      active.spin += 2.4
    },
    state: () =>
      stones.map(({ root, settled, target }) => ({
        x: root.position.x,
        y: root.position.y,
        z: root.position.z,
        mark: settled ? nameOnStone : null,
        angle: root.rotation.y,
        target: clamp(target % 4, 0, 3),
      })),
  }
}
export type Causeway = Awaited<ReturnType<typeof causeway>>
