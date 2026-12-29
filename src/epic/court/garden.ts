import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Batch, patch } from '../../bow/shape'
import { vec as v, random, tau } from '../../bow/art'
import { noise, texture } from '../../setu/materials'
import { ring, lotus, place, polar, gold } from './art'
import type { Hall } from './hall'
import { tree } from '../trail/grove'
import { instances, transform, surface } from '../trail/land'
import { broadleaf } from '../../leap/forest'
import canopy from '../../landscape/canopy.webp'
import fern from '../../landscape/fern.glb?url'
import brush from '../../landscape/brush.glb?url'

export const gardenLevels = new Set([
  'training',
  'ahalya',
  'agastya',
  'surpanakha',
  'pact',
  'anklet',
  'wind',
  'ring',
  'token',
  'grove',
  'herbs',
  'twins',
  'earth',
])
export async function garden(h: Hall) {
  const { scene, art: a, id } = h
  const rng = random(id.charCodeAt(1) * 2487 + id.length)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [bushes, bark, leaves] = await Promise.all([
    Promise.all([fern, brush].map(async (path) => (await loader.loadAsync(path)).scene)),
    surface('palm_bark'),
    texture(canopy, true),
  ])
  const floor = new Batch()
  floor.add(
    a.basalt,
    patch(72, 72, (u, t) => {
      const x = (u - 0.5) * 42,
        z = (0.5 - t) * 42
      const rise = Math.min(1, Math.max(0, (Math.hypot(x, z) - 4) * 0.13))
      return v(x, -0.45 + rise * 1.42 + 0.14 * noise(x * 1.6, z * 1.4), z)
    }),
    0x8c734c,
    17,
    17,
  )
  const p = new T.Object3D()
  function cluster(group: T.Group, n: number, leaves: boolean) {
    const box = new T.Box3().setFromObject(group)
    const size = box.getSize(v())
    const width = Math.max(size.x, size.y, size.z)
    const center = box.getCenter(v())
    center.y = box.min.y
    group.updateMatrixWorld(true)
    group.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const shapes = new T.InstancedMesh(node.geometry, node.material, n)
      for (let i = 0; i < n; i++) {
        const angle = ((i + 0.42 * rng()) * tau) / n
        const r = leaves ? 3.58 + 7 * rng() ** 1.8 : 4.55 + 11 * rng()
        const scale = (leaves ? 0.93 + rng() * 1.57 : 1.4 + 1.63 * rng()) / width
        p.position.copy(polar(r, angle, -0.55 + Math.min(1, Math.max(0, (r - 4) * 0.13)) * 1.31))
        p.rotation.set((rng() - 0.5) * 0.3, rng() * tau, (rng() - 0.5) * 0.28)
        p.scale.setScalar(scale)
        p.updateMatrix()
        p.matrix.multiply(new T.Matrix4().makeTranslation(-center.x, -center.y, -center.z)).multiply(node.matrixWorld)
        shapes.setMatrixAt(i, p.matrix)
        shapes.setColorAt(i, new T.Color(leaves ? 0x91ce76 : 0x8c9569).multiplyScalar(0.78 + rng() * 0.63))
      }
      shapes.castShadow = shapes.receiveShadow = true
      scene.add(shapes)
    })
  }
  cluster(a.boulders, 19, false)
  bushes.forEach((b, i) => cluster(b, i ? 25 : 39, true))
  // Match the banyans on the paths through the same forest. Keep the camera side open.
  const banyan = tree({ bark }, id.length + 5)
  const trunk: T.Matrix4[] = [],
    crowns: T.Matrix4[] = []
  const leaf = broadleaf(leaves)
  leaf.material.emissiveIntensity = id === 'earth' || id === 'ahalya' ? 0.68 : 0.19
  const trees = random(721 + id.length)
  for (let i = 0; i < 26; i++) {
    const angle = ((i + trees() * 0.6) / 26) * tau,
      r = 6.4 + trees() * 7.84
    const p = polar(r, angle, -0.554 + Math.min(1, (r - 4) * 0.13) * 1.397)
    if (p.z > 0 && Math.abs(p.x) < 4.9) continue
    const height = 0.66 + trees() * 0.63
    const frame = transform(p, tau * trees(), height)
    trunk.push(frame)
    if (p.z > 2.89) continue
    for (const tip of banyan.crowns) {
      const volume = transform(tip.clone().add(v(0, -2.36, 0)), trees() * tau, 4.82, 5.43, 4.82)
      crowns.push(frame.clone().multiply(volume))
    }
    if (r > 8 || Math.abs(p.x) > 4.6)
      crowns.push(transform(p.clone().add(v(0, -0.48, 0)), trees() * tau, 4.72, 3.86, 4.72))
  }
  instances(scene, banyan.trunk.children[0] as T.Mesh, trunk)
  instances(scene, leaf, crowns, false)
  const pink = ['ring', 'token', 'grove', 'earth'].includes(id)
  const bloom = lotus(a, pink ? 0xfb2054 : 0xee8c04, pink ? 0xffe5dc : 0xf7df56)
  for (let j = 0; j < 47; j++) {
    const pos = polar(3.5 + 2 * rng(), tau * rng(), -0.282 + 0.31 * rng())
    place(scene, bloom.clone(), pos.x, pos.y, pos.z, 0.1 + 0.18 * rng())
  }
  if (['ring', 'token', 'twins', 'anklet'].includes(id)) {
    for (let x = -3; x <= 3; x++) {
      const pt = v(x * 1.347, 0.02, -4.66)
      floor.add(a.stone, new T.BoxGeometry(1.2, 0.8, 1.22).translate(pt.x, -0.38, pt.z), 0xc6a77b)
      floor.add(a.gold, ring(0.28, 0.031, 0.043).translate(pt.x, 0, pt.z), gold)
      h.flame(scene, pt.x, 0.114, pt.z, 0.61)
    }
  }
  scene.add(floor.build('Forest floor'))
}
