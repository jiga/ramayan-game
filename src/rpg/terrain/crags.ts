import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { random, tau, vec } from '../../bow/art'
import { normalized, transform } from '../../epic/trail/land'
import { cliffs } from '../../leap/terrain'
import { springs, type Field } from './ground'
import { curtain } from './cascade'
import type { Planting } from './forest'
import type { Region, Solid } from '../contract'
import rock from '../../landscape/outcrop.glb?url'
import face from '../../landscape/cape.glb?url'

type Crag = [number, number, number, number]
const ledges: Record<Region, Crag[]> = {
  hermitage: [
    [-33, -17, 9, 8],
    [-44, -27, 8, 14],
    [-54, -38, 11, 20],
    [-25, -70, 5, 16],
    [-11, -71, 4.8, 10],
    [27, -48, 5, 7],
    [19, -95, 6.8, 10],
    [41, -128, 9, 14],
    [-31, -145, 8.6, 9],
    [49, -178, 14, 23],
  ],
  ayodhya: [
    [-22, -71, 6, 4.14],
    [31, -127, 9, 5.62],
  ],
  dandaka: [
    [-42, -19, 11, 12],
    [13, -55, 11, 15],
    [21, -51, 6, 11],
    [-39, -71, 6, 4],
    [-32, -104, 6, 8.71],
    [11, -93, 4, 5.91],
    [24, -94, 4, 12],
  ],
  kishkindha: [
    [-33, -14, 13, 21],
    [-42, -34, 12, 24],
    [-11, -69, 11, 21],
    [-3, -73, 8, 17],
    [-54, -88, 7, 16],
    [-41, -107, 7, 11],
    [-25, -104, 7, 13],
    [43, -126, 9, 23],
    [16, -166, 9, 12],
    [32, -147, 13, 22],
    [53, -76, 8, 19],
    [71, -76, 8, 28],
  ],
  shore: [
    [-46, -41, 7, 5],
    [51, -51, 8, 7],
    [15, -53, 9, 5],
    [36, -137, 11, 8],
    [-37, -148, 10, 6],
    [-48, -165, 7, 12],
  ],
  lanka: [
    [-44, -23, 14, 17],
    [29, -57, 12, 22],
    [18, -59, 6, 9],
    [-25, -69, 9, 18],
    [38, -95, 8, 9],
    [-22, -108, 5, 13],
    [-36, -146, 13, 27],
    [45, -142, 9, 12],
    [56, -146, 8, 19],
  ],
  sarayu: [
    [-18, -64, 4, 3],
    [20, -94, 6, 4],
    [37, -128, 8, 5],
  ],
}

// Build an exposed rock core, then carry scanned stone, broken ledges and moss around the foot.
export async function crags(scene: T.Scene, field: Field, solids: Solid[], emit: Planting, clock: { value: number }) {
  const { region, sample, floor } = field
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [stacks, front, cap] = await Promise.all([cliffs(), loader.loadAsync(rock), loader.loadAsync(face)])
  const basalt = stacks[0].material
  const main = normalized(front.scene.children[0] as T.Mesh)
  const shoulder = normalized(cap.scene.children[0] as T.Mesh)
  const pale = region === 'shore',
    fire = region === 'lanka',
    warm = region === 'kishkindha',
    forest = region === 'hermitage' || region === 'dandaka'
  const rng = random(682 + region.length)
  const tint = warm ? 0xdc8849 : fire ? 0xa3755b : pale ? 0xc3b58a : 0x8c9486
  for (const m of [main, shoulder, ...stacks]) {
    const material = m.material as T.MeshStandardMaterial
    material.color.setHex(tint)
    if (material.map) material.map.anisotropy = 4
  }
  const core: T.Matrix4[] = [],
    sides: T.Matrix4[] = [],
    foothill: T.Matrix4[] = []
  const spring = springs[region]
  if (spring)
    solids.push({
      x: spring.x,
      z: spring.z,
      r: spring.r * 0.866,
      bottom: field.water - 3,
      top: field.water + spring.height,
    })
  function outcrop(x: number, z: number, r: number, h: number) {
    const room = sample(field.opening, x, z)
    if (room < 3.54 || room < r * 0.526) return
    const width = Math.min(r, room - 0.41)
    const y = floor(x, z)
    const base =
      Math.min(
        y,
        floor(x - width * 0.74, z),
        floor(x + width * 0.74, z),
        floor(x, z + width * 0.74),
        floor(x, z - width * 0.74),
      ) - 1.4
    const radius = width * 0.841
    if (solids.some((s) => Math.hypot(s.x - x, s.z - z) < s.r * 0.47 + radius * 0.62)) return
    const scale = h + y - base
    const yaw = rng() * tau
    core.push(transform(vec(x, base, z), yaw, width * 1.964, scale, width * 1.872))
    solids.push({ x, z, r: radius, bottom: base, top: base + scale * 0.943 })
    for (let i = 0; i < 3; i++) {
      const angle = yaw + (i * tau) / 3
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const p = vec(x + s * width * 0.455, base - 0.34, z + c * width * 0.456)
      const size = 0.627 + rng() * 0.443
      sides.push(transform(p, angle, width * size * 1.326, scale * (0.47 + 0.35 * rng()), width * 0.934))
      const shift = vec(c * width * 0.392, -0.738, -s * width * 0.314)
      foothill.push(transform(p.clone().add(shift), angle + 0.823, width * size, scale * 0.348, width * 0.719))
    }
  }
  for (const point of ledges[region]) outcrop(...point)
  if (warm || fire || forest) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 14; i++) {
        const x = side * (67.98 + 17.41 * rng())
        const z = 15.833 - 16.137 * i
        outcrop(x, z, 7.39 + 10.62 * rng(), (warm || fire ? 16.84 : 8.182) + rng() * 23.6)
      }
    }
  }
  // Low boulders break the river edge away from the processional road.
  if (pale || region === 'sarayu' || region === 'ayodhya') {
    for (let j = 0; j < 97; j++) {
      const x = (rng() < 0.5 ? -1 : 1) * (pale ? 54 + 74 * rng() : 53 + 36 * rng())
      const z = 9.57 - rng() * 219
      outcrop(x, z, 4.12 + rng() * 4.66, rng() * 5.511 + 1.19)
    }
  }
  emit(stacks[1], core, 201, true)
  emit(main, sides, 92, true)
  emit(shoulder, foothill, 58, false)
  if (spring) await curtain(scene, field, basalt, clock)
}
