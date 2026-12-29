import { imageMap } from '../maps'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import canopyURL from '../landscape/canopy.webp'
import rocksURL from '../landscape/rocks.glb?url'
import reefURL from '../landscape/reef.glb?url'
import { cliffs, cliffSurface } from './terrain'
import cragURL from '../landscape/outcrop.glb?url'

import fernURL from '../landscape/fern.glb?url'
import { coconut, broadleaf } from './forest'
import { relief } from './relief'
import { mainaka } from './mainaka'
import { yieldToBrowser } from '../scheduling'

const loader = new GLTFLoader()
type Piece = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>

// Normalize the scans about their footprint. All scenery uses metres.
async function read(url: string, foliage = false) {
  const { scene } = await loader.loadAsync(url)
  const models: Piece[] = []
  scene.updateMatrixWorld()
  scene.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    const part = node as Piece
    const geo = part.geometry.applyMatrix4(part.matrixWorld)
    geo.computeBoundingBox()
    const box = geo.boundingBox!,
      size = box.getSize(new T.Vector3()),
      center = box.getCenter(new T.Vector3())
    geo.translate(-center.x, -box.min.y, -center.z)
    geo.scale(1 / size.x, 1 / size.y, 1 / size.z)
    const mat = part.material
    if (mat.map) mat.map.anisotropy = 4
    mat.side = T.DoubleSide
    if (foliage) {
      mat.alphaTest = 0.34
      mat.color.setRGB(1.23, 1.17, 0.85)
      mat.emissiveMap = mat.map
      mat.emissive.setRGB(0.21, 0.22, 0.084)
    } else {
      mat.normalScale.setScalar(1.19)
      mat.color.setRGB(0.97, 1.005, 0.99)
    }
    models.push(part)
  })
  return models
}

export async function islands(scene: T.Scene, length: number) {
  const [stacks, rocks, [reef], [crag], ferns, leaves] = await Promise.all([
    cliffs(),
    read(rocksURL),
    read(reefURL),
    read(cragURL),
    read(fernURL, true),
    imageMap(canopyURL),
  ])
  leaves.colorSpace = T.SRGBColorSpace
  leaves.anisotropy = 4
  const bush = broadleaf(leaves)
  const palms = [coconut(61), coconut(215)]
  let seed = 946785
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const tau = 2 * Math.PI
  const land = new Set([reef, crag, ...rocks, ...stacks])
  const placements = new Map<Piece, Map<number, T.Matrix4[]>>()
  const add = (model: Piece, x: number, y: number, z: number, w: number, h: number, d: number, angle: number) => {
    const parts = placements.get(model) ?? new Map<number, T.Matrix4[]>()
    const sector = Math.floor(-z / 118)
    const batch = parts.get(sector) ?? []
    const m = new T.Matrix4().makeRotationY(angle)
    m.scale(new T.Vector3(w, h, d)).setPosition(x, y, z)
    batch.push(m)
    parts.set(sector, batch)
    placements.set(model, parts)
    return m
  }
  function palm(x: number, y: number, z: number, h: number) {
    add(palms[rnd() < 0.5 ? 0 : 1], x, y, z, h, h, h, tau * rnd())
  }
  // All plants, including those on steep slopes, start on the final terrain.
  const ground = stacks.map(cliffSurface)
  function stack(x: number, z: number, w: number, h: number, trees: boolean) {
    const sign = Math.sign(x)
    const rotation = -sign * (0.62 + 0.75 * rnd())
    const shape = Math.floor(rnd() * stacks.length)
    const base = stacks[shape]
    base.matrixWorld.copy(add(base, x, -1, z, w, h + 1, w * 0.88, rotation))
    const far = w > 40
    const ledges = far ? 4 : 6
    for (let i = 0; i < ledges; i++) {
      const a = (tau * i) / ledges,
        s = w * (0.32 + rnd() * 0.39),
        rise = (0.23 + 0.4 * rnd()) * h
      const px = x + Math.cos(a) * w * 0.31,
        pz = z + Math.sin(a) * w * 0.32
      const shelf = stacks[i % 3]
      add(shelf, px, -0.7, pz, s, rise + 0.8, s * 0.92, tau * rnd())
      if (!far) {
        add(rocks[i], px, -0.45, pz, s * 0.91, rise * 0.32 + 0.56, s * 0.89, tau * rnd())
        if (w > 15) add(crag, px, -1, pz, s * 0.84, rise * 0.83 + 0.64, s * 0.61, rotation)
      }
    }
    const count = far ? 32 : 24
    for (let i = 0; i < count; i++) {
      const a = rnd() * tau,
        r = (i < 4 ? 0.15 : 0.34) * w * Math.sqrt(rnd())
      const px = x + Math.cos(a) * r,
        pz = z + Math.sin(a) * r
      const level = ground[shape](px, pz)
      if (level < 0.5) continue
      const b = w * (0.13 + rnd() * 0.21)
      add(bush, px, level - b * 0.28, pz, b, b * (0.66 + rnd() * 0.32), b, a)
      if (trees && i < 4) palm(px, level - 0.22, pz, 4.6 + rnd() * 6.2)
      if (!far && i % 2 === 0) {
        const f = 1 + rnd() * 2
        add(ferns[i % ferns.length], px, level - 0.21, pz, f, f * 0.61, f, tau * rnd())
      }
    }
  }
  // At launch the coast frames Lanka. Midway the channel narrows into a gorge.
  const formations = [
    [-18, -18, 15, 3, 1],
    [19, -21, 15, 3.4, 1],
    [-35, -46, 38, 13, 0],
    [33, -58, 31, 9, 1],
    [-31, -99, 29, 8, 1],
    [-77, -84, 60, 38, 0],
    [87, -100, 76, 24, 0],
    [46, -158, 47, 23, 0],
    [-33, -182, 38, 5, 1],
    [-102, -208, 91, 48, 0],
    [24, -231, 18, 8, 1],
    [76, -250, 53, 29, 0],
    [-53, -288, 46, 14, 1],
    [-22, -338, 18, 4, 1],
    [35, -358, 31, 12, 1],
    [-38, -744, 31, 8, 1],
    [89, -769, 69, 39, 0],
    [26, -853, 24, 5, 1],
    [-54, -905, 56, 15, 1],
    [-104, -958, 93, 51, 0],
    [49, -999, 32, 19, 0],
    [-41, -1104, 39, 10, 1],
    [45, -1140, 42, 12, 1],
  ]
  for (const [x, z, w, h, trees] of formations) stack(x, z, w, h, !!trees)
  for (let j = 0; j < 8; j++)
    for (const s of [-1, 1]) {
      const w = 36 + rnd() * 46
      stack(
        s * (16 + w * 0.52),
        -412 - j * 38 + rnd() * 10,
        w,
        15 + (0.32 + 0.68 * Math.sin((Math.PI * j) / 8)) * rnd() * 43,
        false,
      )
    }
  for (let i = 0; i < 12; i++)
    for (const s of [-1, 1]) {
      const z = -98 * i - 18 - rnd() * 30
      // Keep the scan border below the lowest trough. The rocky crest remains 38 cm above still water.
      if (i % 2 === 0) add(reef, s * (27 + rnd() * 9), -4.68, z, 43, 5.06, 21, -s * 1.36)
      for (let j = 0; j < 9; j++) {
        const w = 0.86 + rnd() ** 2 * 5.6
        const px = s * (7 + w * 0.56 + rnd() * 21)
        const pz = -98 * i - rnd() * 98
        add(rocks[j % rocks.length], px, -0.61, pz, w, 0.65 + w * 0.39 * rnd(), w * (0.62 + 0.46 * rnd()), rnd() * tau)
      }
    }
  for (let i = -5; i <= 5; i++) stack(28 * i, -length - 148 - rnd() * 8, 52, 10 + (6 - Math.abs(i)) * 4.1, false)
  // Break up the sea wall with palms, tidal rocks and a narrow strand.
  for (const side of [-1, 1]) {
    for (const distance of [533, 702]) stack(19.5 * side, -distance - 1, 13, 1.6, false)
    for (let i = 0; i < 17; i++) {
      const w = 4 + rnd() * 7
      const px = (10 + i * 4.6) * side
      const z = -length - 76 - i * 1.7
      add(rocks[i % 7], px, -1.3, z, w, w * 0.42, w * 1.06, rnd() * tau)
      const layer = -length - 83 - i * 1.74
      add(stacks[i % 3], px, -1.15, layer, 14, 4.09, 11, rnd() * tau)
      for (let j = 0; j < 3; j++) add(bush, px + 3 * rnd() - 1.5, 0.6, layer + 1.2 * rnd(), 6, 5, 5, rnd() * tau)
      if (i % 4 !== 0) palm(px, 2.2, layer - 1.2, 6 + rnd() * 6)
    }
  }
  for (const [model, sectors] of placements)
    for (const batch of sectors.values()) {
      const mesh = new T.InstancedMesh(model.geometry, model.material, batch.length)
      batch.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
      if (land.has(model)) mesh.layers.enable(3)
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      scene.add(mesh)
    }
  const seabed = relief()
  await yieldToBrowser()
  await seabed.bake(scene)
  const summit = await mainaka(scene, stacks, crag, rocks, bush)
  return {
    basalt: stacks[0].material.map!,
    height: (x: number, d: number, rise: number) => Math.max(seabed.sample(x, d), summit.height(x, d, rise)),
    update: summit.update,
  }
}
