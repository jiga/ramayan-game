import * as T from 'three'
import { contactSurface, projectOutside } from './surface'

type Trim = { points: [number, number, number][]; pieces: [string, number, number][] }
type Part = { attribute: T.BufferAttribute; first: number; rest: Float32Array }
const v = () => new T.Vector3()

// The GLB stores each seed, spacer and cord segment in a shared skinned mesh.
// Translate them in the bind pose so the rendered surface and the shadow use the same positions.
function piece(mesh: T.SkinnedMesh, offset: number, count: number): Part {
  const attribute = mesh.geometry.getAttribute('position') as T.BufferAttribute
  attribute.setUsage(T.DynamicDrawUsage)
  const first = 3 * offset
  return { attribute, first, rest: new Float32Array(attribute.array.slice(first, first + 3 * count)) }
}

function binding(mesh: T.SkinnedMesh, index: number, palette: T.Matrix4[]) {
  const ids = mesh.geometry.getAttribute('skinIndex'),
    weights = mesh.geometry.getAttribute('skinWeight')
  const matrix = new T.Matrix4()
  const bind = mesh.bindMatrix.equals(matrix) ? undefined : mesh.bindMatrix
  const joints: { weight: number; elements: T.Matrix4['elements'] }[] = []
  for (let i = 0; i < 4; i++) {
    const weight = weights.getComponent(index, i)
    if (!weight) continue
    const id = ids.getComponent(index, i)
    joints.push({ weight, elements: palette[id].elements })
  }
  return (origin: T.Vector3, anchor: T.Vector3, basis: T.Matrix3, axis: T.Vector3) => {
    matrix.elements.fill(0)
    for (const { weight, elements } of joints) {
      for (let j = 0; j < 16; j++) matrix.elements[j] += weight * elements[j]
    }
    if (bind) matrix.multiply(bind)
    anchor.copy(origin).applyMatrix4(matrix)
    axis.set(matrix.elements[0], matrix.elements[1], matrix.elements[2]).normalize()
    basis.setFromMatrix4(matrix)
  }
}

function loop(strand: Trim, meshes: Map<string, T.SkinnedMesh>, palette: T.Matrix4[]) {
  const thread = strand.pieces[0]
  const count = thread[2] / strand.points.length
  const nodes = strand.points.map((point, i) => ({
    origin: new T.Vector3(...point),
    pos: v(),
    last: v(),
    velocity: v(),
    anchor: v(),
    base: v(),
    axis: v(),
    delta: v(),
    radius: 0,
    parts: [piece(meshes.get(thread[0])!, thread[1] + i * count, count)],
    bind: new T.Matrix3(),
    sync: binding(meshes.get(thread[0])!, thread[1] + i * count, palette),
    diagonal: false,
    free: i > 0 && i < strand.points.length - 1,
    length: 0,
    slip: 0.01 + 0.011 * T.MathUtils.smoothstep(Math.min(i, strand.points.length - 1 - i), 0, 4),
  }))
  let index = -1
  for (const [material, offset, size] of strand.pieces.slice(1)) {
    if (material === 'Rudraksha') index++
    const part = piece(meshes.get(material)!, offset, size)
    const seed = nodes[index]
    seed.parts.push(part)
    if (material === 'Rudraksha') {
      for (let j = 0; j < part.rest.length; j += 3) {
        const radius = seed.delta.fromArray(part.rest, j).distanceTo(seed.origin)
        seed.radius = Math.max(seed.radius, radius + 0.00065)
      }
    }
  }
  for (let i = 1; i < nodes.length; i++) nodes[i].length = nodes[i].origin.distanceTo(nodes[i - 1].origin)
  return nodes
}

export function malas(root: T.Group) {
  const meta = root.getObjectByName('RamaBody')!.userData.strands as Trim[]
  const meshes = new Map<string, T.SkinnedMesh>()
  root.traverse((node) => {
    if (node instanceof T.SkinnedMesh) meshes.set(node.material.name, node)
  })
  const { bones, boneInverses } = meshes.get(meta[0].pieces[0][0])!.skeleton
  const palette = bones.map(() => new T.Matrix4())
  const loops = meta.map((s) => loop(s, meshes, palette))
  // The diagonal ends below the sash. Friction holds the last two seeds under the edge.
  const diagonal = loops.at(-1)!
  for (const [i, seed] of diagonal.entries()) {
    const free = T.MathUtils.smoothstep(diagonal.length - 1 - i, 1, 6)
    seed.diagonal = true
    seed.free = seed.free && free > 0
    seed.slip *= free
  }
  const area = new T.Box3().setFromPoints(loops.flatMap((c) => c.map((n) => n.origin))).expandByScalar(0.034)
  const reach = Math.max(...loops.flatMap((c) => c.map((node) => node.radius)))
  const sash = [
    contactSurface(meshes.get('ShoulderWrap')!, area, reach),
    contactSurface(meshes.get('Brocade')!, area, reach),
  ]
  // The drawing shoulder passes in front of the necklaces as the fingers reach for the string.
  area.expandByPoint(new T.Vector3(-0.15, -0.12, 0.413))
  const skin = contactSurface(meshes.get('RamaSkin')!, area, reach)
  const attributes = new Map<T.BufferAttribute, { start: number; end: number }>()
  for (const chain of loops)
    for (const seed of chain)
      for (const part of seed.parts) {
        const range = attributes.get(part.attribute) ?? { start: Infinity, end: 0 }
        range.start = Math.min(range.start, part.first)
        range.end = Math.max(range.end, part.first + part.rest.length)
        attributes.set(part.attribute, range)
      }
  type Seed = (typeof loops)[number][number]
  const pairs: { a: Seed; b: Seed; width: number; limit: number }[] = []
  function addPair(a: Seed, b: Seed) {
    const width = 1.01 * (a.radius + b.radius)
    pairs.push({ a, b, width, limit: width * width - 0.0000001 })
  }
  for (let j = 1; j < loops.length; j++)
    for (let k = 0; k < j; k++) {
      for (const a of loops[k])
        for (const b of loops[j]) {
          if (a.origin.distanceToSquared(b.origin) < 0.14 * 0.14) addPair(a, b)
        }
    }
  for (const chain of loops) for (let i = 2; i < chain.length; i++) addPair(chain[i - 2], chain[i])
  const active: typeof pairs = []
  const d = v()
  let started = false
  const settle = (node: Seed) => {
    projectOutside(node.pos, node.radius, skin, node.diagonal ? undefined : sash, node.axis)
  }
  const separate = (contact: boolean) => {
    let hits = 0
    for (const { a, b, width, limit } of active) {
      const gap = a.pos.distanceToSquared(b.pos)
      if (gap >= limit || gap < 1e-12) continue
      d.subVectors(a.pos, b.pos).multiplyScalar((contact ? 0.62 : 0.5) * (width / Math.sqrt(gap) - 1))
      a.pos.add(d)
      b.pos.sub(d)
      if (contact) {
        settle(a)
        settle(b)
      }
      hits++
    }
    return hits
  }
  function stepBeads(dt: number) {
    // The folded sash also writes the gold buffer. Preserve both ranges for the next draw.
    for (const attribute of attributes.keys()) attribute.clearUpdateRanges()
    const step = Math.min(dt, 1 / 60)
    for (let i = 0; i < bones.length; i++) palette[i].multiplyMatrices(bones[i].matrixWorld, boneInverses[i])
    skin.update()
    for (const layer of sash) layer.update()
    for (const chain of loops)
      for (const node of chain) {
        node.sync(node.origin, node.base, node.bind, node.axis)
        node.anchor.copy(node.base)
        projectOutside(node.anchor, node.radius, skin, node.diagonal ? undefined : sash, node.axis)
        if (!started || node.anchor.distanceToSquared(node.pos) > 0.0025 || !node.free) {
          node.pos.copy(node.anchor)
          node.velocity.setScalar(0)
        }
        node.last.copy(node.pos)
        if (!node.free) continue
        node.velocity.y -= 9.81 * step
        node.velocity.addScaledVector(d.subVectors(node.anchor, node.pos), step * 74)
        node.velocity.multiplyScalar(1 / (1 + step * 8.4)).clampLength(0, 1.66)
        node.pos.addScaledVector(node.velocity, step)
      }
    started = true
    active.length = 0
    for (const pair of pairs) if (pair.a.anchor.distanceToSquared(pair.b.anchor) < 0.082 * 0.082) active.push(pair)
    for (let pass = 0; pass < 7; pass++) {
      for (const chain of loops) {
        for (let j = 1; j < chain.length; j++) {
          const i = pass % 2 ? chain.length - j : j
          const a = chain[i - 1],
            b = chain[i]
          d.subVectors(b.pos, a.pos)
          const strain = 1 - b.length / Math.max(0.0001, d.length())
          d.multiplyScalar(strain * (a.free && b.free ? 0.496 : 0.978))
          if (a.free) a.pos.add(d)
          if (b.free) b.pos.sub(d)
        }
      }
      // A threaded pair cannot fold back through the next seed.
      for (const chain of loops)
        for (let i = 2; i < chain.length; i++) {
          const a = chain[i - 2],
            b = chain[i]
          const width = 0.728 * (chain[i - 1].length + b.length)
          const distance = d.subVectors(a.pos, b.pos).length()
          if (distance >= width || distance < 0.00001) continue
          d.multiplyScalar((width / distance - 1) * (a.free && b.free ? 0.5 : 1))
          if (a.free) a.pos.add(d)
          if (b.free) b.pos.sub(d)
        }
      separate(false)
      // The fitted mesh supplies the moving contact plane and the clearance for each seed.
      for (const chain of loops)
        for (const p of chain) {
          if (!p.free) continue
          d.subVectors(p.pos, p.anchor)
          const height = d.dot(p.axis)
          if (height < 0) d.addScaledVector(p.axis, -height)
          d.clampLength(0, p.slip)
          p.pos.copy(p.anchor).add(d)
        }
    }
    for (const chain of loops) for (const node of chain) settle(node)
    // The arm can press two strands together. Repeat local contacts only while they still touch.
    for (let i = 0; i < 8; i++) if (!separate(true)) break
    if (step > 0)
      for (const chain of loops)
        for (const node of chain) node.velocity.subVectors(node.pos, node.last).divideScalar(step).clampLength(0, 1.5)
  }
  function display() {
    for (const chain of loops)
      for (const node of chain) {
        // Only the visible pose needs the inverse bind transform.
        node.delta.subVectors(node.pos, node.base).applyMatrix3(node.bind.invert())
        for (const { attribute, first, rest } of node.parts) {
          const buffer = attribute.array
          for (let k = 0; k < rest.length; k += 3) {
            buffer[first + k] = rest[k] + node.delta.x
            buffer[first + k + 1] = rest[k + 1] + node.delta.y
            buffer[first + k + 2] = rest[k + 2] + node.delta.z
          }
        }
      }
    for (const [attribute, range] of attributes) {
      attribute.addUpdateRange(range.start, range.end - range.start)
      attribute.needsUpdate = true
    }
  }
  return { stepBeads, display }
}
