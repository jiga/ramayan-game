import * as T from 'three'

type Chunk = { box: T.Box3; faces: T.Triangle[]; vertices: T.Vector3[] }
type Patch = { box: T.Box3; vertices: T.Vector3[]; groups: Chunk[]; dirty: boolean }
const groupSize = 10
const side = 0.047

/** Split the chest into small patches. Each patch follows the visible skin or cloth. */
export function contactSurface(mesh: T.SkinnedMesh, region: T.Box3, reach: number) {
  const vertices = mesh.geometry.getAttribute('position')
  const indices = mesh.geometry.getIndex()!
  const vertex = new Map<number, T.Vector3>()
  const cells = new Map<number, T.Triangle[]>()
  const a = new T.Vector3(),
    b = a.clone(),
    c = a.clone()
  const box = new T.Box3()
  const ref = (i: number) => {
    if (!vertex.has(i)) vertex.set(i, new T.Vector3())
    return vertex.get(i)!
  }
  for (let j = 0; j < indices.count; j += 3) {
    const i = indices.getX(j),
      k = indices.getX(j + 1),
      l = indices.getX(j + 2)
    a.fromBufferAttribute(vertices, i)
    b.fromBufferAttribute(vertices, k)
    c.fromBufferAttribute(vertices, l)
    box.min.copy(a).min(b).min(c)
    box.max.copy(a).max(b).max(c)
    if (!region.intersectsBox(box)) continue
    const key = Math.floor(a.x / side) * 4096 + Math.floor(a.y / side) * 64 + Math.floor(a.z / side)
    const faces = cells.get(key) ?? []
    faces.push(new T.Triangle(ref(i), ref(k), ref(l)))
    cells.set(key, faces)
  }
  // A seed can touch only part of a patch. Test small runs without changing the contact order.
  const cornersOf = (faces: T.Triangle[]) => [...new Set(faces.flatMap((f) => [f.a, f.b, f.c]))]
  const patches = Array.from(cells.values(), (faces) => {
    const groups: Chunk[] = []
    for (let i = 0; i < faces.length; i += groupSize) {
      const run = faces.slice(i, i + groupSize)
      groups.push({ box: new T.Box3(), faces: run, vertices: cornersOf(run) })
    }
    return { box: new T.Box3(), vertices: cornersOf(faces), groups, dirty: true }
  })
  // Each patch uses the same pose matrices. Build them once per bone and reuse them across the contact points.
  const ids = mesh.geometry.getAttribute('skinIndex'),
    weights = mesh.geometry.getAttribute('skinWeight')
  const { bones, boneInverses } = mesh.skeleton
  const matrices = bones.map(() => new T.Matrix4())
  const morphs = mesh.geometry.morphAttributes.position ?? []
  const corners = [...vertex.values()]
  const source = new Uint32Array(corners.length)
  const end = new Uint32Array(corners.length)
  const influence: number[] = []
  const palette: T.Matrix4['elements'][] = []
  const offsets: { index: number; target: number; delta: T.Vector3 }[] = []
  let k = 0
  for (const i of vertex.keys()) {
    source[k] = i * 3
    for (let j = 0; j < 4; j++) {
      const weight = weights.getComponent(i, j)
      if (weight) {
        palette.push(matrices[ids.getComponent(i, j)].elements)
        influence.push(weight)
      }
    }
    end[k] = influence.length
    for (let j = 0; j < morphs.length; j++) {
      const delta = b.fromBufferAttribute(morphs[j], i)
      if (delta.lengthSq()) offsets.push({ index: k, target: j, delta: delta.clone() })
    }
    k++
  }
  const bands = new Map<number, Patch[]>()
  function update() {
    for (let i = 0; i < bones.length; i++)
      matrices[i].multiplyMatrices(bones[i].matrixWorld, boneInverses[i]).multiply(mesh.bindMatrix)
    // All skin matrices are affine. Read contiguous joint weights in the original order.
    const xyz = vertices.array
    let joint = 0,
      shape = 0
    for (let i = 0; i < corners.length; i++) {
      const start = source[i]
      let u = xyz[start],
        v = xyz[start + 1],
        w = xyz[start + 2]
      while (shape < offsets.length && offsets[shape].index === i) {
        const { delta, target } = offsets[shape++]
        const gain = mesh.morphTargetInfluences![target]
        u += delta.x * gain
        v += delta.y * gain
        w += delta.z * gain
      }
      let x = 0,
        y = 0,
        z = 0
      for (; joint < end[i]; joint++) {
        const m = palette[joint],
          h = influence[joint]
        x += (u * m[0] + v * m[4] + w * m[8] + m[12]) * h
        y += (u * m[1] + v * m[5] + w * m[9] + m[13]) * h
        z += (u * m[2] + v * m[6] + w * m[10] + m[14]) * h
      }
      corners[i].set(x, y, z)
    }
    // Expand each height band by the largest seed radius. Keep the original face order inside it.
    for (const band of bands.values()) band.length = 0
    for (const patch of patches) {
      patch.dirty = true
      const bounds = patch.box.setFromPoints(patch.vertices)
      const first = Math.floor((bounds.min.y - reach) / side)
      const last = Math.floor((bounds.max.y + reach) / side)
      for (let i = first; i <= last; i++) {
        const band = bands.get(i)
        if (band) band.push(patch)
        else bands.set(i, [patch])
      }
    }
  }
  return { bands, update }
}

type Surface = ReturnType<typeof contactSurface>
const delta = new T.Vector3(),
  candidate = delta.clone(),
  normal = delta.clone(),
  push = delta.clone()
const near: Patch[] = []
const box = new T.Box3()

/** Clear the skin along its local normal. Keep the seeds on the outer face of the sash. */
export function projectOutside(p: T.Vector3, r: number, skin: Surface, sash: Surface[] | undefined, axis: T.Vector3) {
  near.length = 0
  box.min.copy(p).addScalar(-r)
  box.max.copy(p).addScalar(r)
  const row = Math.floor(p.y / side)
  for (const patch of skin.bands.get(row) ?? []) if (patch.box.intersectsBox(box)) near.push(patch)
  const bodyCount = near.length
  if (sash)
    for (const layer of sash)
      for (const patch of layer.bands.get(row) ?? []) if (patch.box.intersectsBox(box)) near.push(patch)
  for (let pass = 0; pass < 15; pass++) {
    let offset = 0
    const left = p.x - r,
      right = p.x + r,
      low = p.y - r,
      high = p.y + r,
      front = p.z - r,
      back = p.z + r
    box.min.set(left, low, front)
    box.max.set(right, high, back)
    for (let j = 0; j < near.length; j++) {
      const patch = near[j]
      // Several probes can use the same bounds for the whole simulation step.
      for (const group of patch.groups) {
        if (patch.dirty) group.box.setFromPoints(group.vertices)
        if (!group.box.intersectsBox(box)) continue
        for (const f of group.faces) {
          const { a, b, c } = f
          if (
            (a.x > right && b.x > right && c.x > right) ||
            (a.x < left && b.x < left && c.x < left) ||
            (a.y > high && b.y > high && c.y > high) ||
            (a.y < low && b.y < low && c.y < low) ||
            (a.z > back && b.z > back && c.z > back) ||
            (a.z < front && b.z < front && c.z < front)
          )
            continue
          f.closestPointToPoint(p, candidate)
          delta.subVectors(candidate, p)
          const distance = delta.lengthSq()
          if (distance >= r * r) continue
          if (j < bodyCount) {
            // Skin faces can move across the cord from either side during the return stroke.
            f.getNormal(normal)
            const length = Math.sqrt(distance)
            const depth = r + (delta.dot(normal) > length * 0.75 ? length : -length)
            if (depth > offset) {
              if (length > 0.000001 && depth <= r) push.copy(delta).multiplyScalar(-1 / length)
              else push.copy(normal)
              offset = depth
            }
          } else {
            const along = delta.dot(axis)
            const depth = along + Math.sqrt(r * r - distance + along * along)
            if (depth > offset) {
              offset = depth
              push.copy(axis)
            }
          }
        }
      }
      patch.dirty = false
    }
    if (offset < 0.00001) return
    p.addScaledVector(push, offset * (pass > 0 ? 1.56 : 1) + 0.00004)
  }
}
