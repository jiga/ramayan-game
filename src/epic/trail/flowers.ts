import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { Batch, jewel, patch } from '../../bow/shape'
import { instances, transform, type Land } from './land'
import type { Route } from './route'

export function blossom(art: Land, pink = true, opening = false) {
  const b = new Batch(),
    rng = random(357)
  const tones = pink ? [0xff4777, 0xff8b98, 0xffc4c5] : [0xf05308, 0xff8b09, 0xffcb27]
  for (let j = 0; j < 3; j++) {
    const n = 10 - j
    for (let i = 0; i < n; i++) {
      const a = ((i + j * 0.37) / n) * tau
      const d = 1 - 0.22 * j
      const petal = patch(opening ? 4 : 3, opening ? 6 : 4, (u, v) => {
        const k = 2 * u - 1
        const z = 0.108 + d * v
        const x = k * 0.34 * Math.sin(v * Math.PI) ** 0.62
        const y = 0.14 * k * k * Math.sin(Math.PI * v) + 0.23 * v * v + d * 0.24 * Math.sin(v * 3.12) + 0.29 * j * v
        return vec(x, y, z)
      })
      b.add(art.silk, petal.rotateY(a), new T.Color(tones[j]).multiplyScalar(0.84 + rng() * 0.33))
    }
  }
  b.add(art.gold, jewel(vec(0, 0.267, 0), 0.256, 0.188, 0.256), 0xffbb25)
  const count = opening ? 18 : 9
  for (let i = 0; i < count; i++) {
    const a = (i * tau) / count
    const tip = opening ? jewel(vec(), 0.031, 0.089, 0.031, 7) : new T.OctahedronGeometry(0.044).scale(1, 2, 1)
    b.add(art.silk, tip.translate(0.23 * Math.cos(a), 0.354, 0.23 * Math.sin(a)), 0xffdd63)
  }
  const bloom = b.build('Lotus', opening)
  const petals = bloom.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  if (opening) {
    // Curl the same petals from a closed bud to a full flower around the stamens.
    const g = petals.geometry,
      p = g.getAttribute('position')
    const bud = p.clone()
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const r = Math.hypot(x, z)
      const f = (0.079 + 0.256 * Math.sin(Math.min(1, r) * Math.PI)) / Math.max(0.001, r)
      bud.setXYZ(i, x * f, y * 0.41 + r, z * f)
    }
    g.morphAttributes.position = [bud]
    petals.updateMorphTargets()
    petals.material = petals.material.clone()
    petals.material.emissive.setHex(pink ? 0xf23157 : 0xff710b)
    petals.material.emissiveIntensity = 0.17
  }
  return {
    bloom,
    open: (fraction: number) => {
      petals.morphTargetInfluences![0] = 1 - fraction
    },
  }
}

export function petals(route: Route, art: Land, sites: T.Matrix4[], pink = false) {
  const { bloom } = blossom(art, pink)
  for (const child of bloom.children) instances(route.scene, child as T.Mesh, sites, false).receiveShadow = true
}

export function flowersAt(route: Route, x: number, s: number, n: number) {
  const rng = random(3571 + Math.round(s * 111))
  const sites = []
  for (let j = 0; j < n; j++) {
    const t = (j - (n - 1) * 0.5) * 0.26
    const d = (j % 2 ? 0.73 : 1) * (0.16 + rng() * 0.066)
    const p = route.point(x + (rng() - 0.5) * 0.53, t + s, 0.025)
    const m = transform(p, rng() * tau, d)
    m.multiply(new T.Matrix4().makeRotationX(0.14 + 0.56 * rng()))
    sites.push(m)
  }
  return sites
}
