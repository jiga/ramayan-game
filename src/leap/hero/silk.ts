import * as T from 'three'
import { vertexNormals } from '../../bow/shape'
import { localPoint, maceHead, maceEnd, type Wake } from './pose'

/** Express each moving collision surface in the same local coordinates as the fabric. */
function obstacles(model: T.Object3D, side: number) {
  function point(name: string, rest?: T.Vector3) {
    const bone = model.getObjectByName(name)!
    const p = new T.Vector3()
    const offset = rest ? rest.clone().sub(localPoint(p, bone, model)) : new T.Vector3()
    return () => localPoint(p.copy(offset), bone, model)
  }
  function capsule(start: () => T.Vector3, end: () => T.Vector3, radius: number) {
    const delta = new T.Vector3()
    const lo = new T.Vector3(),
      hi = new T.Vector3()
    let origin: T.Vector3,
      inv = 0
    function update() {
      origin = start()
      const tip = end()
      delta.subVectors(tip, origin)
      lo.copy(origin).min(tip).addScalar(-radius)
      hi.copy(origin).max(tip).addScalar(radius)
      inv = 1 / (delta.lengthSq() + 1e-10)
    }
    function project(p: Float32Array, i: number) {
      if (p[i + 2] < lo.z || p[i + 2] > hi.z || p[i] < lo.x || p[i] > hi.x || p[i + 1] < lo.y || p[i + 1] > hi.y) return
      const x = p[i] - origin.x,
        y = p[i + 1] - origin.y,
        z = p[i + 2] - origin.z
      const u = T.MathUtils.clamp((x * delta.x + y * delta.y + z * delta.z) * inv, 0, 1)
      const dx = x - delta.x * u,
        dy = y - delta.y * u,
        dz = z - delta.z * u
      const d = dx * dx + dy * dy + dz * dz
      if (d >= radius * radius) return
      const k = radius / Math.sqrt(d + 1e-10) - 1
      p[i] += k * dx
      p[i + 1] += k * dy
      p[i + 2] += k * dz
    }
    return { update, project }
  }
  if (side < 0) {
    // The curved tail can bow away from a straight line between joints. Sample its actual
    // skin and blend the same joint weights used by the GPU. See mane.py for ring topology.
    let fur!: T.SkinnedMesh
    model.traverse((node) => {
      if (node instanceof T.SkinnedMesh && node.material.name === 'Fur') fur = node
    })
    const { position, skinIndex, skinWeight } = fur.geometry.attributes
    const guides = Array.from({ length: 13 }, (_, k) => {
      const index = Math.min(91, k * 8) * 15
      const rest = new T.Vector3()
        .fromBufferAttribute(position, index)
        .lerp(new T.Vector3().fromBufferAttribute(position, index + 7), 0.5)
      const first = point(fur.skeleton.bones[skinIndex.getX(index)].name, rest)
      const second = point(fur.skeleton.bones[skinIndex.getY(index)].name, rest)
      const w = skinWeight.getY(index)
      return () => first().lerp(second(), w)
    })
    return [
      capsule(point('HipL'), point('KneeL'), 0.141),
      capsule(point('KneeL'), point('AnkleL'), 0.082),
      ...guides.slice(1).map((end, k) => capsule(guides[k], end, 0.064)),
      capsule(guides.at(-1)!, point('Tail5', new T.Vector3(-0.764, 0.474, 0.205)), 0.072),
    ]
  }
  return [
    capsule(point('ShoulderR'), point('ElbowR'), 0.095),
    capsule(point('ElbowR'), point('WristR'), 0.066),
    capsule(point('WristR', maceEnd), point('WristR', maceHead), 0.046),
    capsule(point('WristR', maceHead), point('WristR', maceHead), 0.216),
    capsule(point('Head'), point('Mane'), 0.129),
  ]
}

/** Pin the silk to the right shoulder and the waist. Wind and gravity act in the rider's local space. */
export function silk(side: number, material: T.MeshStandardMaterial, model: T.Object3D) {
  const spine = model.getObjectByName('Spine')!
  const contact = obstacles(model, side)
  const rows = 27
  const width = 7
  const length = side < 0 ? 0.811 : 1.218
  const span = side < 0 ? 0.151 : 0.203
  const count = rows * width
  const points = new Float32Array(count * 3)
  const last = new Float32Array(points.length)
  const uv = new Float32Array(count * 2)
  const anchor = side < 0 ? new T.Vector3(-0.181, -0.037, 0.174) : new T.Vector3(0.162, 0.262, -0.13)
  const origin = new T.Vector3()
  const grid = new T.BufferGeometry()
  const attr = new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage)
  const triangles: number[] = []
  const springs: number[] = []
  function spring(i: number, j: number, rest: number, stiffness: number) {
    const share = i < width ? 0 : j < width ? 1 : 0.5
    springs.push(i * 3, j * 3, rest, stiffness * share, stiffness * (1 - share))
  }
  const opening = (row: number) => 0.28 + 0.72 * T.MathUtils.smoothstep(row, 0, 6)
  const across = span / (width - 1)
  const along = length / (rows - 1)
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / width)
    const col = i % width
    uv[2 * i] = (row * 2.22) / (rows - 1)
    uv[2 * i + 1] = col / (width - 1)
    if (row && col) {
      triangles.push(i, i - 1, i - width, i - width, i - 1, i - 1 - width)
      spring(i, i - width - 1, Math.hypot(across * opening(row), along), 0.65)
      spring(i - 1, i - width, Math.hypot(across * opening(row), along), 0.65)
    }
    if (row) spring(i, i - width, along, 0.97)
    if (col) spring(i, i - 1, across * opening(row), 0.99)
    if (row >= 2) spring(i, i - 2 * width, 2 * along, 0.062)
    if (col >= 2) spring(i, i - 2, 2 * across * opening(row), 0.34)
  }
  grid.setIndex(triangles)
  grid.setAttribute('position', attr)
  grid.setAttribute('uv', new T.BufferAttribute(uv, 2))
  const mesh = new T.Mesh(grid, material)
  mesh.name = side < 0 ? 'SilkLeft' : 'SilkRight'
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true

  function satisfy() {
    for (let k = 0; k < springs.length; k += 5) {
      const i = springs[k],
        j = springs[k + 1]
      const x = points[j] - points[i],
        y = points[j + 1] - points[i + 1],
        z = points[j + 2] - points[i + 2]
      const error = 1 - springs[k + 2] / Math.sqrt(x * x + y * y + z * z + 1e-10)
      const a = error * springs[k + 3],
        b = error * springs[k + 4]
      points[i] += a * x
      points[i + 1] += a * y
      points[i + 2] += a * z
      points[j] -= b * x
      points[j + 1] -= b * y
      points[j + 2] -= b * z
    }
  }

  // Limit stretch down the length of each warp thread. A free edge can still curl back.
  function limitStretch() {
    for (let i = 3 * width; i < points.length; i += 3) {
      const pin = i % (3 * width)
      const max = Math.floor(i / (width * 3)) * along * 1.008
      const x = points[i] - points[pin],
        y = points[i + 1] - points[pin + 1],
        z = points[i + 2] - points[pin + 2]
      const d2 = x * x + y * y + z * z
      if (d2 <= max * max) continue
      const scale = max / Math.sqrt(d2)
      points[i] = points[pin] + x * scale
      points[i + 1] = points[pin + 1] + y * scale
      points[i + 2] = points[pin + 2] + z * scale
    }
  }

  const targets = new Float32Array(points.length)
  const cross = new T.Vector3(),
    tangent = new T.Vector3(),
    normal = new T.Vector3(),
    air = new T.Vector3()
  let first = true
  function skimSurface(wake: Wake) {
    const n = wake.up
    for (let i = width * 3; i < points.length; i += 3) {
      const rise = wake.floor - points[i] * n.x - points[i + 1] * n.y - points[i + 2] * n.z
      if (rise <= 0) continue
      points[i] += n.x * rise
      points[i + 1] += n.y * rise
      points[i + 2] += n.z * rise
    }
  }

  function update(wake: Wake) {
    origin.copy(anchor)
    if (side > 0) origin.sub(spine.position).applyQuaternion(spine.quaternion).add(spine.position)
    for (const obstacle of contact) obstacle.update()
    const wind = 6.8 + wake.speed * 0.28
    const high = side > 0
    const { distance, launch, force } = wake
    for (let row = 0; row < rows; row++) {
      const u = row / (rows - 1)
      // The flow divides over the shoulder and the hip. A faster stream pulls both ends aft.
      const phase = 0.371 * distance - u * 7.21 + side
      const ripple = 0.414 * Math.sin(phase) + 0.241 * Math.cos(0.685 * phase + 0.263 * distance)
      const lateral = side * ((high ? 0.67 : 1.14) - launch * 0.25) - wake.turnRate * 0.32 - wake.turn * 0.07
      const lift = (high ? 0.91 - 0.534 * launch : 0.268 - 0.411 * launch) - wake.climbRate * 0.39 + 0.065 * wake.skim
      air.set(lateral + 0.48 * ripple, lift + ripple, 0.83 + 0.15 * launch).setLength(wind)
      const angle = (high ? 0.63 : 1.32) + 0.31 * Math.sin(phase)
      const cy = Math.cos(angle),
        sy = Math.sin(angle),
        fold = opening(row)
      for (let col = 0; col < width; col++) {
        const i = (row * width + col) * 3
        const e = (col / (width - 1) - 0.5) * span * fold
        if (!row || first) {
          points[i] = last[i] = origin.x + (length * u * air.x) / wind + e * cy * 0.78
          points[i + 1] = last[i + 1] = origin.y + (length * u * air.y) / wind + e * sy + 0.006 * Math.cos(col * 2)
          points[i + 2] = last[i + 2] = origin.z + (length * u * air.z) / wind - side * e * cy * 0.62
          continue
        }
        const a = col === 0 ? i : i - 3,
          b = col === width - 1 ? i : i + 3
        const c = i - 3 * width,
          d = row === rows - 1 ? i : i + 3 * width
        cross.set(points[b] - points[a], points[b + 1] - points[a + 1], points[b + 2] - points[a + 2])
        tangent.set(points[d] - points[c], points[d + 1] - points[c + 1], points[d + 2] - points[c + 2])
        normal.crossVectors(cross, tangent).normalize()
        // Resolve drag along the stream and pressure across the current cloth normal.
        const dx = points[i] - last[i],
          dy = points[i + 1] - last[i + 1],
          dz = points[i + 2] - last[i + 2]
        const vx = air.x - dx * 120,
          vy = air.y - dy * 120,
          vz = air.z - dz * 120
        const vn = T.MathUtils.clamp(vx * normal.x + vy * normal.y + vz * normal.z, -18, 18)
        // A pressure wave travels from the knot toward the hem. The two edges shed it at different times.
        const wakeLift = Math.sin(phase * 1.32 + 0.243 * col) * wind * (0.36 + 0.493 * u)
        const pressure = 0.32 * vn * Math.abs(vn) + wakeLift
        const drag = (0.203 - launch * 0.095) * Math.min(21, Math.sqrt(vx * vx + vy * vy + vz * vz))
        targets[i] = dx * 0.984 + (drag * vx + pressure * normal.x + force.x) / 14400
        targets[i + 1] = dy * 0.984 + (drag * vy + pressure * normal.y + force.y) / 14400
        targets[i + 2] = dz * 0.984 + (drag * vz + pressure * normal.z + force.z) / 14400
      }
    }
    last.set(points)
    if (!first) for (let i = width * 3; i < points.length; i++) points[i] += targets[i]
    for (let pass = 0; pass < 7; pass++) {
      satisfy()
      if (pass === 2 || pass === 6) {
        limitStretch()
        for (const obstacle of contact) for (let i = width * 3; i < points.length; i += 3) obstacle.project(points, i)
        if (wake.skim > 0) skimSurface(wake)
      }
    }
    // Suppress the spurious impulse from a contact projection without damping the wake.
    for (let i = width * 3; i < points.length; i++) {
      const v = points[i] - last[i]
      last[i] = points[i] - T.MathUtils.clamp(0.87 * v + 0.13 * targets[i], -0.054, 0.054)
    }
    if (first) last.set(points)
    first = false
    attr.needsUpdate = true
    vertexNormals(grid)
  }
  return { mesh, update }
}
