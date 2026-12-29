import * as T from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { vec, random, tau } from '../../bow/art'
import { patch } from '../../bow/shape'
import { broadleaf } from '../../leap/forest'
import { cliffs, cliffSurface } from '../../leap/terrain'
import { texture } from '../../setu/materials'
import canopy from '../../landscape/canopy.webp'
import { type Sky, clamp, smoothstep } from './sky'

const noise = new ImprovedNoise()
export const courseLength = 109
const ridges = [14, 43, 72, 100]
export const storms = [29, 57, 86]

// The mesh and the clearance check share this crest.
export function groundHeight(d: number) {
  let base = 0.65 + 0.44 * Math.cos(0.452 * d)
  for (const [index, x] of ridges.entries()) {
    const u = Math.abs(x - d) / 9.76
    base += (1 - smoothstep(u, 0, 1)) * (5.43 + 0.307 * index)
  }
  return base + 0.21 * noise.noise(d * 0.58, 3.1, 1.74) + 0.092 * noise.noise(d * 1.81, 2.9, 43.2)
}

export function cloudBase(d: number) {
  let base = 16.05
  for (const x of storms) {
    const u = clamp((x - d) / 10, -1, 1)
    base = Math.min(base, 14.52 - 4.16 * Math.sqrt(1 - u * u))
  }
  return base
}

export async function medicinePeak(sky: Sky) {
  const [rocks, leaves] = await Promise.all([cliffs(), texture(canopy, true)])
  const rnd = random(192)
  const root = new T.Group()
  const material = rocks[0].material
  function stone(shape: T.BufferGeometry, at: T.Group | T.Scene) {
    const p = shape.attributes.position
    const colors = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
    for (let i = 0; i < p.count; i++) {
      const shade = noise.noise(p.getX(i) * 1.4, p.getY(i) * 4, p.getZ(i) * 2)
      const up = shape.attributes.normal.getY(i)
      const mineral = new T.Color(0.87, 0.83, 0.81).multiplyScalar(1 + 0.62 * shade)
      if (at === root) mineral.lerp(new T.Color(0.31, 0.73, 0.174), smoothstep(up + shade * 0.43, 0.3, 0.84))
      else mineral.lerp(new T.Color(6.22, 6.4, 6.91), smoothstep(up + shade * 0.28, 0.551, 0.91))
      colors.setXYZ(i, mineral.r, mineral.g, mineral.b)
    }
    shape.setAttribute('color', colors)
    const m = new T.Mesh(shape, material)
    m.castShadow = m.receiveShadow = true
    at.add(m)
    return m
  }
  const floor = patch(932, 48, (u, v) => {
    const d = -24 + u * 163
    const z = (0.5 - v) * 13
    const h = groundHeight(d)
    const slope = 0.79 + 0.44 * noise.noise(d * 0.31, z * 0.17, 1) + 0.24 * noise.noise(d * 1.32, z * 0.47, 7)
    const y = h - Math.abs(z) ** 1.43 * slope
    return vec(d - courseLength / 2, y, z)
  })
  const uv = floor.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 35, uv.getY(i) * 4.5)
  stone(floor, sky.scene)

  // Join a torn underside and several summits into one solid mass.
  const island = patch(82, 42, (u, v) => {
    const a = u * tau
    const ring = Math.sin(Math.PI * v) ** 0.74
    const r = ring * (1 + 0.11 * Math.sin(a * 5) + 0.116 * noise.noise(a, v * 6, 1))
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r * 0.787
    const h = 0.41 - 0.389 * Math.cos(Math.PI * v)
    const peak =
      0.961 * Math.exp(-5.5 * ((x + 0.12) ** 2 + z * z)) + 0.37 * Math.exp(-9.35 * ((x - 0.59) ** 2 + (z + 0.08) ** 2))
    const cut = noise.noise(x * 8, v * 8, z * 6) * 0.126 + noise.noise(x * 16, v * 8, z * 9) * 0.082
    const y = h + smoothstep(v, 0.421, 0.768) * peak + cut * ring
    return vec(x * 1.59, y, z * 1.53)
  })
  const mount = stone(island, root)
  mount.updateMatrixWorld()
  const tree = broadleaf(leaves)
  const shrubs = new T.InstancedMesh(tree.geometry, tree.material, 57)
  shrubs.count = 0
  root.add(shrubs)
  const ground = cliffSurface(mount)
  const herbs = []
  for (let i = 0; i < 57; i++) {
    const r = 0.314 + 0.553 * rnd(),
      a = 2.3999 * i
    const x = r * 1.59 * Math.sin(a),
      z = r * 1.21 * Math.cos(a)
    const level = ground(x, z, 2.57)
    if (level < 0.38) continue
    const size = 0.194 + 0.34 * rnd()
    const m = new T.Matrix4()
      .makeRotationY(rnd() * tau)
      .scale(vec(size, size * 1.071, size))
      .setPosition(x, level - 0.09, z)
    shrubs.setMatrixAt(shrubs.count++, m)
    if (i % 5 === 0) {
      const spot = vec(x, level + 0.165, z)
      herbs.push(sky.light(spot, 0x79ff6d, 0.63, root))
    }
  }
  const green = new T.PointLight(0x80ff77, 1.44, 3.9)
  green.position.set(0.12, 1.25, 1.32)
  root.add(green)
  sky.scene.add(root)
  return { root, herbs }
}
