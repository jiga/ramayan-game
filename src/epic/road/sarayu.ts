import * as T from 'three'
import { Batch, jewel, turn } from '../../bow/shape'
import { random, vec as v, tau } from '../../bow/art'
import { cuts, fire, gold, lightGold, lamp, lotus, place, ring, type Art } from '../court/art'
import { createRama } from '../flight/royal'
import { smoothstep, type Sky } from '../flight/sky'
import { onRiver } from './river'

// The last lamp leads the camera to the foot of the ghat.
export async function sarayu(s: Sky, art: Art, distance: number) {
  const rama = await createRama()
  const bank = onRiver(0, distance + 3.47)
  const shrine = place(s.scene, new T.Group(), bank.x, 0, bank.z)
  const plinth = new Batch()
  plinth.add(
    art.stone,
    turn(
      [
        [-0.22, 1.61],
        [0.033, 1.63],
        [0.064, 1.532],
        [0.089, 1.487],
        [0.092, 0],
      ],
      112,
    ),
    0xcc9675,
    6,
    2,
  )
  plinth.add(
    art.frieze,
    turn(
      [
        [0, 1.641],
        [0.06, 1.641],
      ],
      112,
    ),
    0xfab577,
    8,
    0.3,
  )
  for (const r of [0.63, 1.341, 1.462]) plinth.add(art.gold, ring(r, 0.009, 0.092, 88), gold)
  cuts(plinth, art, 1.4, 0.088, 112, 0.022, lightGold)
  shrine.add(plinth.build('The lowest step'))
  place(shrine, rama.root, 0, 0.093, 0)
  const offerings = [-1, 1].flatMap((side) =>
    [0, 1, 2].map((i) => {
      const pt = v((0.777 + 0.23 * i) * side, 0.089, 0.645 - 0.55 * i)
      const bloom = place(shrine, lotus(art, i % 2 === 0 ? 0xb7263d : 0xff8c1e, 0xffdec1), pt.x, pt.y, pt.z, 0.265)
      const diya = place(bloom, lamp(art), 0, 0.44, 0, 0.78)
      const f = fire(diya, s.halo, i * 1.53 + side, 1.92)
      f.root.position.set(0, 0.34, 0.382)
      return f
    }),
  )
  // Two concentric rings carry the rays. Their gaps open onto the real sky.
  const solar = new Batch()
  const gleam = new T.MeshBasicMaterial({ color: new T.Color(4.1, 1.85, 0.45), vertexColors: true })
  for (const r of [0.306, 0.341, 0.365]) solar.add(gleam, ring(r, 0.0036, 0, 112), lightGold)
  for (let i = 0; i < 96; i++) {
    const length = i % 8 === 0 ? 0.151 : i % 2 === 0 ? 0.085 : 0.041
    solar.add(
      gleam,
      jewel(v(0, 0, 0.381 + length * 0.5), i % 2 === 0 ? 0.009 : 0.005, 0.004, length * 0.5, 6).rotateY((tau * i) / 96),
      gold,
    )
  }
  cuts(solar, art, 0.324, 0.001, 64, 0.009, lightGold)
  const rays = place(shrine, solar.build('The solar dynasty', false), 0, 1.733, -0.255)
  rays.rotation.x = Math.PI / 2
  const aureole = s.light(v(0, 1.734, -0.293), 0xff9119, 2.21, shrine)
  const rim = place(shrine, new T.PointLight(0xffb12a, 0, 3), 0, 1.76, -0.63)
  place(shrine, new T.PointLight(0xfff2cd, 3.9, 4), 1.51, 2.34, 1.31)
  const rng = random(601)
  const pollen = Array.from({ length: 232 }, () => [rng(), rng() * tau, 0.54 + rng() * 1.43, 0.12 + rng() * 0.35])
  const points = new T.BufferAttribute(new Float32Array(3 * pollen.length), 3)
  const dust = new T.Points(
    new T.BufferGeometry().setAttribute('position', points),
    new T.PointsMaterial({
      map: s.halo,
      depthWrite: false,
      blending: T.AdditiveBlending,
      transparent: true,
      color: new T.Color(4.81, 1.78, 0.28),
      size: 0.085,
    }),
  )
  dust.frustumCulled = false
  shrine.add(dust)
  return {
    dispose: rama.dispose,
    update(d: number, arrived: number, eye: T.Vector3, focus: T.Vector3) {
      const t = s.time
      const q = smoothstep(arrived, 0.04, 0.99)
      const glow = smoothstep(arrived, 0.09, 0.83)
      const view = smoothstep(d, distance - 8.4, distance) * 0.24 + q * 0.76
      const far = distance - d
      shrine.visible = far < 42
      if (shrine.visible) {
        rama.animate(t, 0.11 + 0.69 * Math.sin(q * Math.PI))
        offerings.forEach((f) => f.update(t))
        rays.visible = glow > 0
        rays.scale.setScalar(0.37 + glow * 0.63)
        rays.rotation.y = 0.41 * q + 0.039 * t
        rim.intensity = 0.63 + glow * 4.2
        aureole.material.opacity = 0.31 + glow * 0.59
        dust.material.opacity = smoothstep(d, distance - 19, distance)
        for (const [i, [phase, seed, r, speed]] of pollen.entries()) {
          const angle = seed + 0.28 * t
          const h = (phase + t * speed * 0.35 + 0.17 * q) % 1
          points.setXYZ(i, Math.sin(angle) * r, 0.073 + 3.1 * h, -0.42 + Math.cos(angle) * r * 0.77)
        }
        points.needsUpdate = true
      }
      if (view > 0) {
        const dx = s.reduced ? 0.0 : 0.92 - q * 1.02
        eye.lerp(v(bank.x + dx, 1.285, bank.z + 3.38 + far), view)
        focus.lerp(v(bank.x, 1.121 - 0.041 * s.narrow, bank.z), view)
      }
      return view
    },
  }
}
