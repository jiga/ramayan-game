import * as T from 'three'
import { random } from '../../bow/art'
import { flightTilt } from './expression'

const smooth = T.MathUtils.smoothstep
const ornament = new Set(['Gold', 'Brass', 'Pearl', 'Ruby', 'Emerald', 'Vermilion', 'Zari'])

// The crown and ear ornaments share materials with the weapon and robe.
export function withoutCrown(node: T.SkinnedMesh) {
  if (Array.isArray(node.material) || !ornament.has(node.material.name)) return
  const g = node.geometry
  const head = node.skeleton.bones.findIndex((b) => b.name === 'Head')
  const { skinIndex } = g.attributes
  const triangles = g.index!
  const keep: number[] = []
  for (let i = 0; i < triangles.count; i += 3) {
    if (skinIndex.getX(triangles.getX(i)) === head) continue
    keep.push(triangles.getX(i), triangles.getX(i + 1), triangles.getX(i + 2))
  }
  if (keep.length === triangles.count) return
  if (!keep.length) {
    node.visible = false
    return
  }
  const dressed = new T.BufferGeometry().setIndex(keep)
  for (const [name, value] of Object.entries(g.attributes)) dressed.setAttribute(name, value)
  node.geometry = dressed
}

// Use the same folds and thread relief with a plain, unbleached weave.
export function linen(material: T.MeshStandardMaterial, colour = 0xfff6df) {
  const original = material.onBeforeCompile.bind(material)
  const program = material.customProgramCacheKey()
  material.customProgramCacheKey = () => program + '-linen'
  material.color.setHex(colour)
  material.metalness = 0
  material.roughness = 0.89
  material.onBeforeCompile = (shader, renderer) => {
    original(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
        #ifdef USE_MAP
          float yarn=texture2D(map,vMapUv).r;
          diffuseColor.rgb*=.29+.91*sqrt(yarn);
        #endif
    `,
    )
  }
}

// A short swept crest fills the space beneath the diadem when Hanuman meets Sita.
export function crest(skull: T.Object3D, coat: T.Material, flying = false) {
  const rng = random(611)
  const pos: number[] = [],
    uv: number[] = [],
    tint: number[] = [],
    indices: number[] = []
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    normal = new T.Vector3(),
    wide = new T.Vector3()
  const center = new T.Vector3(0, 0.174, -0.022)
  const locks = 682
  for (let i = 0; i < locks; i++) {
    const coarse = i < 45
    const fine = i >= 267
    const layers = coarse ? 45 : fine ? locks - 267 : 222
    const theta = 3.056 * (((i % layers) + rng()) / layers - 0.5)
    const lift = coarse ? 0.002 + rng() * 0.004 : fine ? 0.004 + rng() * 0.008 : 0.004 + rng() * 0.009
    const width = coarse ? 0.0034 + 0.0019 * rng() : fine ? 0.00011 + 0.00021 * rng() : 0.00021 + 0.00082 * rng()
    const phase = 6.28 * rng()
    const length = fine ? 0.165 + 0.243 * rng() : 0.779 + 0.282 * rng()
    const sides = coarse ? 4 : 1
    const segments = coarse ? 17 : fine ? 8 : 12
    const tone = 0.52 + 0.81 * rng()
    const arc = (t: number, point: T.Vector3) => {
      const u = theta + 0.079 * Math.sin(5 * t + phase) + 0.046 * Math.sin(8 * t + 5 * theta)
      const v =
        (fine ? -1.331 : -1.354) +
        (2.785 * length + 0.139) * t -
        0.198 * Math.sin(u) ** 2 +
        0.108 * Math.cos(phase) +
        0.024 * Math.sin(5 * u) +
        0.156 * Math.exp(-((u / 0.31) ** 2))
      const rim = Math.cos(u)
      const rise = 0.002 * Math.exp(-((u / 0.54) ** 2)) * Math.sin(Math.PI * t)
      const shell = 0.77 + 0.23 * smooth(t, 0, fine ? 0.279 : 0.162)
      point.set(0.088 * Math.sin(u), 0.093 * rim * Math.cos(v) + rise, 0.112 * rim * Math.sin(v))
      return point.multiplyScalar(shell).add(center)
    }
    for (let j = 0; j <= segments; j++) {
      const t = j / segments
      arc(t, a)
      normal.subVectors(a, center).normalize()
      wide
        .subVectors(arc(t + 0.001, b), arc(t - 0.001, c))
        .cross(normal)
        .normalize()
      const depth = lift * Math.sin(Math.PI * t) ** 0.64
      const radius = width * (1 - 0.984 * t * t) * smooth(t, -0.006, 0.195)
      for (let k = 0; k <= sides; k++) {
        const q = k / sides
        const radial = coarse ? Math.cos(6.283 * q) : 0
        const lateral = coarse ? Math.sin(6.283 * q) : 2 * q - 1
        b.copy(a)
          .addScaledVector(normal, depth + radial * 0.76 * radius)
          .addScaledVector(wide, lateral * radius)
        const start = pos.length / 3
        pos.push(b.x, b.y, b.z)
        uv.push(q * (coarse ? 0.81 : 0.051), t)
        const value = tone * (0.27 + 0.71 * Math.sin(2.23 * t))
        tint.push(value, value * 0.83, value * 0.69)
        if (j < segments && k < sides)
          indices.push(start, start + sides + 1, start + 1, start + 1, start + sides + 1, start + sides + 2)
      }
    }
  }
  const mesh = new T.BufferGeometry().setIndex(indices)
  mesh.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  mesh.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  mesh.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  mesh.computeVertexNormals()
  mesh.computeTangents()
  const cap = new T.Mesh(mesh, coat)
  cap.name = 'Hanuman · crest'
  cap.castShadow = cap.receiveShadow = true
  if (flying) cap.rotation.x = flightTilt
  skull.add(cap)
}
