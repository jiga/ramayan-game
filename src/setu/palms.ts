import * as T from 'three'
import { bendPlant, type Plant } from './wind'
import { height, islands } from './coast'
import { PI, TAU, seeded, v, type Materials } from './materials'

function leaves(seed: number, near: boolean) {
  const random = seeded(seed),
    count = near ? 18 : 12
  const xyz: number[] = [],
    rgb: number[] = [],
    indices: number[] = []
  const point = (p: T.Vector3, c: T.Color, f: number) => {
    xyz.push(...p.toArray())
    rgb.push(c.r * f, c.g * f, c.b * f)
  }
  function ribbon(nodes: T.Vector3[], normal: T.Vector3, widths: number[], color: T.Color, light: number) {
    nodes.forEach((p, k) => {
      const i = xyz.length / 3
      point(p.clone().addScaledVector(normal, -widths[k]), color, 0.84 * light)
      point(p.clone().addScaledVector(normal, widths[k]), color, light)
      if (k) indices.push(i - 2, i - 1, i, i, i - 1, i + 1)
    })
  }
  for (let j = 0; j < count; j++) {
    const frac = j / count,
      angle = j * 2.399 + random() * 0.5
    const dir = v(Math.cos(angle), 0, Math.sin(angle)),
      side = v(-dir.z, 0, dir.x)
    const len = 0.39 + 0.12 * random() + Math.sin(frac * PI) * 0.13
    const drop = 0.38 - 0.69 * frac + 0.16 * (random() - 0.5)
    const color = new T.Color().setHSL(
      0.191 + random() * 0.075,
      0.414 + random() * 0.39,
      0.216 + random() * 0.139,
      T.SRGBColorSpace,
    )
    const arc = (t: number) =>
      dir
        .clone()
        .multiplyScalar(t * len)
        .add(v(0, 0.201 * Math.sin(PI * t) + drop * t, 0.03 * t * t))
    const nodes = Array.from({ length: 10 }, (_, i) => arc(i / 9))
    ribbon(
      nodes,
      side,
      nodes.map((_, i) => 0.009 - 0.00089 * i),
      color,
      1.64,
    )
    const pairs = near ? 28 : 15
    for (const sign of [-1, 1])
      for (let i = 0; i < pairs; i++) {
        const t = 0.081 + ((i + random() * 0.51) * 0.899) / pairs
        const base = arc(t)
        const l = (0.033 + 0.113 * Math.sin(PI * (0.98 * t + 0.025))) * (0.84 + random() * 0.28)
        const end = base
          .clone()
          .addScaledVector(dir, 0.087 + 0.034 * t)
          .addScaledVector(side, l * sign)
        end.y -= l * (0.26 + random() * 0.51) + 0.095 * t * t
        const mid = base
          .clone()
          .lerp(end, 0.48)
          .add(v(0, 0.012 + 0.026 * t, 0))
        const toward = dir.clone().addScaledVector(side, -0.39 * sign)
        toward.y = 0.38 * (1 - 2 * t) + 0.15 * (random() - 0.5)
        const width = (near ? 0.009 : 0.014) * (0.72 + random() * 0.47)
        ribbon([base, mid, end], toward, [width * 0.3, width, 0.0004], color, 0.64 + random() * 0.64)
      }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function trunk() {
  const geo = new T.CylinderGeometry(0.018, 0.033, 1, 9, 29, true)
  const vertices = geo.getAttribute('position')
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < vertices.count; i++) {
    const h = vertices.getY(i) + 0.5,
      x = vertices.getX(i),
      z = vertices.getZ(i)
    const radius = 1 + 0.047 * Math.sin(137 * h) + 0.23 * Math.exp(-7 * h)
    vertices.setXYZ(i, x * radius + 0.26 * h - 0.114 * h * h, h - 0.045, z * radius + 0.01 * Math.sin(h * 7))
    uv.setY(i, h * 3.2)
  }
  geo.computeVertexNormals()
  return geo
}

export function palms(scene: T.Scene, asset: Materials) {
  const rand = seeded(82171)
  const trunks: T.Matrix4[] = [],
    crowns: T.Matrix4[][] = [[], [], []]
  function palm(x: number, y: number, z: number, h: number, angle: number, near = true) {
    const m = new T.Matrix4().compose(
      v(x, y, z),
      new T.Quaternion().setFromAxisAngle(v(0, 1, 0), angle),
      v(h, h, h),
    )
    trunks.push(m)
    const leafGroup = near ? trunks.length % 2 : 2
    crowns[leafGroup].push(m.clone().multiply(new T.Matrix4().makeTranslation(0.146, 0.955, 0.006)))
  }
  for (const [x, z, h, angle] of [
    [-5.9, -2.12, 2.31, 2.48],
    [-6.45, -2.27, 2.74, 1.66],
    [-6.7, 2.45, 1.73, -2.43],
    [5.29, -2.12, 1.99, 1.81],
    [5.69, -2.78, 1.67, 2.84],
    [5.09, 2.14, 2.18, 2.91],
    [6.18, 2.68, 2.35, -1.73],
    [-1.98, -7.82, 2.03, 2.49],
    [-1.16, -8.21, 2.33, 3.96],
    [-2.64, -8.16, 1.61, 2.61],
    [3.61, -10.97, 2.43, 2.87],
    [2.31, 7.14, 2.56, -0.13],
    [2.76, 7.16, 2.17, 1.92],
  ])
    palm(x, height(x, z), z, h, angle)
  const clusters: T.Matrix4[][] = [[], []]
  const ferns: T.Matrix4[][] = [[], []]
  function plant(sets: T.Matrix4[][], x: number, y: number, z: number, size: number) {
    const q = new T.Quaternion().setFromAxisAngle(v(0, 1, 0), rand() * TAU)
    sets[Math.floor(rand() * sets.length)].push(new T.Matrix4().compose(v(x, y, z), q, v(size, size, size)))
  }
  for (const [j, [cx, cz, rx, rz]] of islands.entries()) {
    const count = j < 3 ? 13 : 5
    for (let i = 0; i < count; i++) {
      const angle = (TAU * i) / count + rand() * 0.32
      const radius = 0.39 + rand() * 0.49
      const x = cx + Math.cos(angle) * radius * rx,
        z = cz + Math.sin(angle) * radius * rz
      if ((Math.abs(z) < 1.01 && Math.abs(x) < 6.7) || (j === 1 && x > 6.4 && Math.abs(z) < 4.58)) continue
      const y = height(x, z)
      if (y < 0.06 || (Math.abs(z) < 1.37 && x < -5.7)) continue
      if (i % 5 === 0 && ((x < -6.53 && Math.abs(z) > 2.3) || Math.abs(z) > 4.9))
        palm(x, y, z, 1.24 + rand() * 1.82, angle, false)
      plant(clusters, x, y - 0.103, z, 0.341 + rand() * 0.366)
      plant(ferns, x + 0.21, y - 0.043, z - 0.19, 0.466 + rand() * 0.66)
    }
  }
  for (const [x, z] of [
    [-5.27, -1.29],
    [-5.5, -1.44],
    [-5.815, -1.28],
    [-5.52, 0.993],
    [-5.35, 1.31],
    [-4.73, 1.39],
    [5.31, -1.38],
    [5.24, 1.207],
    [5.68, -1.32],
    [5.9, 1.9],
    [4.91, -1.36],
    [6.04, -3.72],
    [5.61, 3.18],
  ]) {
    const y = Math.max(0.148, height(x, z))
    plant(clusters, x, y - 0.038, z, 0.41 + rand() * 0.31)
    for (let i = 0; i < 4; i++)
      plant(ferns, x + 0.512 * (rand() - 0.5), y + 0.22 * rand(), z + 0.31 * (rand() - 0.5), 0.51 + rand() * 0.83)
  }
  const time = { value: 0 }
  const foliage = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    roughness: 0.72,
    vertexColors: true,
    emissive: 0x355313,
    emissiveIntensity: 0.16,
  })
  const depths: T.MeshDepthMaterial[] = []
  const bark = new T.MeshStandardMaterial({ ...asset.bark, color: 0xf6d8ac, roughness: 0.972 })
  function add(geometry: T.BufferGeometry, material: T.MeshStandardMaterial, positions: T.Matrix4[], kind: Plant) {
    const mesh = new T.InstancedMesh(geometry, material, positions.length)
    positions.forEach((m, i) => mesh.setMatrixAt(i, m))
    bendPlant(material, kind, time)
    const depth = new T.MeshDepthMaterial({
      depthPacking: T.RGBADepthPacking,
      map: material.map,
      alphaTest: material.alphaTest,
      side: material.side,
    })
    bendPlant(depth, kind, time)
    mesh.customDepthMaterial = depth
    depths.push(depth)
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
  }
  add(trunk(), bark, trunks, 'palm')
  for (const [i, list] of crowns.entries()) add(leaves(37 + i * 311, i < 2), foliage, list, 'frond')
  for (const [model, lists] of [
    [asset.bush, clusters],
    [asset.ferns, ferns],
  ] as const) {
    for (const [i, list] of lists.entries()) {
      const shape = model.children[i] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
      const geometry = shape.geometry
        .clone()
        .applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(shape.quaternion))
      const bounds = new T.Box3().setFromBufferAttribute(geometry.getAttribute('position') as T.BufferAttribute)
      geometry.translate(-(bounds.max.x + bounds.min.x) * 0.5, -bounds.min.y, -(bounds.max.z + bounds.min.z) * 0.5)
      shape.material.alphaTest = 0.43
      add(geometry, shape.material, list, 'brush')
    }
  }
  return {
    update(t: number) {
      time.value = t
    },
    dispose() {
      depths.forEach((m) => m.dispose())
    },
  }
}
