import { imageMap } from '../maps'
import * as T from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import texture from '../landscape/basalt-Diffuse.webp'
import normals from '../landscape/basalt-nor_gl.webp'
import weather from '../landscape/basalt-arm.webp'

// Each ring follows the strata of an eroded basalt stack. The cap is solid so that
// the rock still reads as land when the player passes above a low islet.
function basalt(seed: number) {
  const n = new ImprovedNoise()
  const divisions = 42,
    layers = 26
  const pos = [],
    color = [],
    uv = [],
    indices = []
  for (let j = 0; j <= layers; j++) {
    const f = j / layers
    const y = 1 - Math.pow(1 - f, 1.42)
    const r =
      0.5 * (1 - 0.27 * y - 0.13 * Math.sin(1.7 * y) + 0.052 * Math.sin(3 * y + seed)) * Math.pow(1 - f ** 7, 0.6)
    for (let i = 0; i <= divisions; i++) {
      const a = (i * Math.PI * 2) / divisions
      const u = Math.cos(a),
        v = Math.sin(a)
      const h = n.noise(u * 3 + seed, v * 3, y * 1.6)
      const groove = n.noise(u * 13, v * 13 + seed, f * 3.2)
      const split = 1 + 0.25 * h + 0.11 * groove + 0.12 * n.noise(u + seed, y * 9, v)
      const l = 0.09 * n.noise(u * 2, v * 2, seed)
      const shape = r * split
      const elevation = y * (0.97 + l * (1 - f ** 4) + 0.035 * groove * (1 - f))
      pos.push(u * shape + 0.08 * y * Math.sin(seed), elevation, v * shape + 0.074 * y * Math.cos(seed))
      const moss = T.MathUtils.smoothstep(f + 0.14 * h, 0.61, 0.87)
      const pigment = new T.Color(1.35, 1.28, 1.24).lerp(new T.Color(0.55, 0.86, 0.34), moss)
      pigment.multiplyScalar((0.68 + 0.29 * groove + 0.24 * h) * (0.5 + 0.64 * T.MathUtils.smoothstep(y, 0.02, 0.19)))
      color.push(pigment.r, pigment.g, pigment.b)
      uv.push((4 * i) / divisions, y * 1.96)
      if (i && j) {
        const k = j * (divisions + 1) + i,
          m = k - divisions - 1
        indices.push(m - 1, k - 1, k, m - 1, k, m)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export async function cliffs() {
  const [map, normalMap, arm] = await Promise.all([texture, normals, weather].map((src) => imageMap(src)))
  for (const tex of [map, normalMap, arm]) {
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.anisotropy = 4
  }
  map.colorSpace = T.SRGBColorSpace
  const mat = new T.MeshStandardMaterial({ map, normalMap, roughnessMap: arm, aoMap: arm, vertexColors: true })
  return [23, 8, 11].map((seed) => new T.Mesh(basalt(seed), mat))
}

// Each cliff repeats with a new scale and yaw. A vertical ray stays in one local cell.
export function cliffSurface(rock: T.Mesh) {
  const geometry = rock.geometry
  const points = geometry.attributes.position
  const vertices = Array.from({ length: points.count }, (_, i) => new T.Vector3().fromBufferAttribute(points, i))
  const indices = geometry.index!.array
  const cells = new Map<number, T.Triangle[]>()
  const cell = (x: number) => Math.floor(x * 16)
  for (let i = 0; i < indices.length; i += 3) {
    const a = vertices[indices[i]],
      b = vertices[indices[i + 1]],
      c = vertices[indices[i + 2]]
    const face = new T.Triangle(a, b, c)
    for (let z = cell(Math.min(a.z, b.z, c.z)); z <= cell(Math.max(a.z, b.z, c.z)); z++) {
      for (let x = cell(Math.min(a.x, b.x, c.x)); x <= cell(Math.max(a.x, b.x, c.x)); x++) {
        const key = z * 1024 + x
        const bucket = cells.get(key)
        if (bucket) bucket.push(face)
        else cells.set(key, [face])
      }
    }
  }
  const inverse = new T.Matrix4(),
    ray = new T.Ray(),
    hit = new T.Vector3()
  return (x: number, z: number, top = 138, world = rock.matrixWorld) => {
    ray.origin.set(x, top, z)
    ray.direction.set(0, -1, 0)
    ray.applyMatrix4(inverse.copy(world).invert())
    const faces = cells.get(cell(ray.origin.z) * 1024 + cell(ray.origin.x))
    let height = -Infinity
    if (faces)
      for (const { a, b, c } of faces)
        if (ray.intersectTriangle(a, b, c, true, hit)) height = Math.max(height, hit.applyMatrix4(world).y)
    return height
  }
}
