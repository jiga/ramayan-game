import * as T from 'three'
import { tau, vec } from './art'
import { deckHeight } from './physics'
import { plume } from './fire'
import { Batch, patch, turn } from './shape'
import { causeway, bowl, lampSites, sealZ } from './approach/masonry'
import type { Surfaces } from './surfaces'

// A single bronze lotus marks the stone between the defenders. The inlay sits flush with the court.
function lotus(work: Batch, s: Surfaces) {
  const point = (a: number, r: number, height: number) =>
    vec(Math.sin(a) * r, deckHeight + height, sealZ + Math.cos(a) * r)
  for (const r of [0.068, 0.375, 0.422, 0.469]) {
    work.add(
      s.gold,
      patch(2, 72, (u, v) => point(v * tau, r + u * 0.013, 0.00055 + 0.0014 * Math.sin(u * Math.PI))),
      0xecc582,
    )
  }
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12
    const petal = patch(8, 4, (u, v) => {
      const width = 0.194 * Math.sin((u * 0.92 + 0.04) * Math.PI)
      return point(a + width * (2 * v - 1), 0.088 + 0.27 * u, 0.00064 + 0.00168 * Math.sin(v * Math.PI))
    })
    work.add(s.gold, petal, j % 3 ? 0xc68644 : 0xe3b36b)
  }
}

// Low bronze oil bowls on stone plinths. Only the nearest pair needs hammered petals.
function lamp(work: Batch, s: Surfaces, oil: T.Material, x: number, z: number, scale: number) {
  const y = deckHeight + bowl.height * scale
  function place(g: T.BufferGeometry) {
    return g.scale(scale, scale, scale).translate(x, y, z)
  }
  const brass = 0xc9965a
  work.add(
    s.basalt,
    place(
      turn(
        [
          [-bowl.height - 0.026, 0.22],
          [-0.39, 0.217],
          [-0.37, 0.213],
          [-0.26, 0.171],
          [-0.235, 0.178],
          [-0.217, 0.148],
        ],
        8,
      ),
    ),
    0xb89f8b,
    0.87,
    0.4,
  )
  work.add(
    s.gold,
    place(
      turn(
        [
          [-0.224, 0.157],
          [-0.212, 0.172],
          [-0.198, 0.172],
          [-0.19, 0.124],
          [-0.16, 0.081],
          [-0.14, 0.053],
          [-0.085, 0.038],
          [-0.081, 0.047],
          [-0.061, 0.05],
          [-0.037, 0.091],
          [-0.013, 0.16],
          [-0.006, 0.162],
          [0, 0.157],
          [0, 0.148],
          [-0.023, 0.085],
        ],
        scale === 1 ? 40 : 16,
      ),
    ),
    brass,
  )
  // The oil reflects a hot centre around the wick. The meniscus rises against the bronze lip.
  const surface = patch(scale === 1 ? 6 : 2, scale === 1 ? 32 : 16, (u, v) => {
    const r = 0.136 * u
    return vec(r * Math.cos(v * tau), -0.007 + 0.002 * u ** 6, -r * Math.sin(v * tau))
  })
  const tint = work.add(oil, place(surface)).getAttribute('color')
  const uv = surface.getAttribute('uv')
  for (let i = 0; i < tint.count; i++) {
    const glow = 0.11 + 0.82 * Math.exp(-5 * uv.getX(i) ** 2)
    tint.setXYZ(i, glow, 0.39 * glow, 0.07 * glow)
  }
  if (scale === 1) {
    work.add(s.basalt, place(new T.CylinderGeometry(0.008, 0.016, 0.019, 12)), 0x442b20)
    work.add(
      s.frieze,
      place(
        turn(
          [
            [-0.369, 0.215],
            [-0.26, 0.174],
          ],
          8,
        ),
      ),
      0x8a6342,
      3,
    )
    for (const [h, r] of [
      [-0.198, 0.17],
      [-0.138, 0.055],
      [-0.076, 0.048],
      [-0.004, 0.159],
    ])
      work.add(s.gold, place(new T.TorusGeometry(r, 0.004, 5, 28).rotateX(Math.PI / 2).translate(0, h, 0)), 0xeac17b)
    for (let i = 0; i < 16; i++) {
      const petal = patch(5, 3, (u, v) => {
        const a = (i * tau) / 16 + 0.167 * (2 * v - 1) * Math.sin(Math.PI * u)
        const r = 0.081 + 0.043 * u
        const rise = 0.004 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u)
        return vec(Math.sin(a) * r, -0.16 - 0.03 * u + rise, Math.cos(a) * r)
      })
      work.add(s.gold, place(petal), i % 2 ? 0x9a5d32 : 0xe3b661)
    }
  }
  return vec(x, y, z)
}

export function bridge(scene: T.Scene, s: Surfaces, density: T.Data3DTexture) {
  const bed = new T.Group()
  bed.name = 'Ram Setu'
  const clock = { value: 0 }
  causeway(bed, s, clock)
  const work = new Batch()
  lotus(work, s)
  const oil = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.13, emissive: 0x451801 })
  const burners: ReturnType<typeof plume>[] = []
  function light(origin: T.Vector3, size: number, seed: number) {
    const source = plume(density, seed, 5.5, 'lamp')
    source.group.position.copy(origin)
    source.group.scale.set(size * 0.8, size, size)
    source.group.rotation.z = 1.68
    scene.add(source.group)
    burners.push(source)
  }
  for (const side of [-1, 1]) {
    for (const [i, [z, scale]] of lampSites.entries()) {
      light(lamp(work, s, oil, side * bowl.x, z, scale), 0.053 * scale, 11 + side + i * 6)
    }
    light(vec(side * 3.19, -0.45, -83.96), 0.43, 5 + side)
  }
  bed.add(work.build('Bridge lamps'))
  scene.add(bed)
  return (time: number) => {
    clock.value = time
    burners.forEach(({ uniforms, group }, i) => {
      uniforms.t.value = time * 1.2 + i * 42
      group.rotation.z = 1.76 + 0.08 * Math.sin(time * 2.15 + 0.22 * group.position.z) + 0.034 * Math.sin(time * 6 + i)
    })
  }
}
