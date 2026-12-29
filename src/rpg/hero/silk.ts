import * as T from 'three'
import { vec as v } from '../../bow/art'
import { vertexNormals } from '../../bow/shape'
import { locate, type Body } from './body'
import type { Floor, HeroMotion } from '../contract'
import type { feet } from './feet'

const rows = 17,
  cols = 27
const stride = 0.062
const { smoothstep: smooth } = T.MathUtils
const profile = Array.from({ length: rows }, (_, i) => {
  const t = i / (rows - 1)
  return {
    side: t < 0.6 ? 1 : 1 - 0.62 * smooth(t, 0.6, 0.99),
    hip: 0.273 * smooth(t, 0, 0.423),
    back: 0.084 * smooth(t, 0, 0.319),
    collar: 0.097 * smooth(t, 0, 0.38),
    rise: 0.098 * t,
  }
})
type Node = { p: T.Vector3; previous: T.Vector3; free: number }
type Link = { a: Node; b: Node; length: number; hardness: number }

// Integrate three rails in world space. The visible weave follows these rails at a finer resolution.
export function sash(body: Body, legs: ReturnType<typeof feet>, floor: Floor) {
  const { model, spine, chest, wardrobe } = body
  const end: number[][] = model.getObjectByName('RamaBody')!.userData.tail
  const seam = [0, 15, 31].map((i) => v().fromArray(end[i]))
  const weights = seam.map((p) => smooth(p.y, 1.109, 1.351))
  const relSpine = seam.map((p) => p.clone().sub(v(0, 1.071, 0.001)))
  const relChest = seam.map((p) => p.clone().sub(v(0.003, 1.27473, -0.008)))
  const rails = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: 3 }, () => ({ p: v(), previous: v(), free: +(i > 0) })),
  )
  const links: Link[] = []
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1)
    const width = 0.073 + 0.063 * smooth(t, 0, 0.44) + 0.011 * Math.sin(t * 3.2)
    for (let k = 0; k < 3; k++) {
      const a = rails[i][k]
      if (k > 0) links.push({ a, b: rails[i][k - 1], length: width, hardness: 0.97 })
      if (!i) continue
      links.push({ a, b: rails[i - 1][k], length: stride, hardness: 1 })
      if (i > 1) links.push({ a, b: rails[i - 2][k], length: stride * 2, hardness: 0.46 })
      if (k > 0) links.push({ a, b: rails[i - 1][k - 1], length: Math.hypot(stride, width), hardness: 0.34 })
      if (k < 2) links.push({ a, b: rails[i - 1][k + 1], length: Math.hypot(stride, width), hardness: 0.34 })
    }
  }
  const geom = new T.BufferGeometry()
  const xyz = new T.BufferAttribute(new Float32Array(rows * cols * 3), 3).setUsage(T.DynamicDrawUsage)
  const normals = new T.BufferAttribute(new Float32Array(rows * cols * 3), 3).setUsage(T.DynamicDrawUsage)
  const tint = new T.BufferAttribute(new Float32Array(rows * cols * 3), 3)
  const uv = new T.BufferAttribute(new Float32Array(rows * cols * 2), 2)
  const panels: number[][] = [[], [], []]
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1)
    for (let j = 0; j < cols; j++) {
      const u = j / (cols - 1),
        index = i * cols + j
      const shade = 0.72 + 0.208 * Math.cos(15.6 * u - 1.26 * t)
      tint.setXYZ(index, shade, shade, shade)
      uv.setXY(index, 3.4 + 3.2 * t, u)
      if (!i || !j) continue
      const border = j === 1 || j === 21 || j === 26 || i === 15
      const panel = border ? 2 : j < 4 || j > 21 || i === 14 ? 1 : 0
      panels[panel].push(index - cols - 1, index - cols, index, index - cols - 1, index, index - 1)
    }
  }
  geom.setAttribute('position', xyz)
  geom.setAttribute('normal', normals)
  geom.setAttribute('color', tint)
  geom.setAttribute('uv', uv)
  geom.setIndex(panels.flat())
  let offset = 0
  panels.forEach((faces, i) => {
    geom.addGroup(offset, faces.length, i)
    offset += faces.length
  })
  // The rails need every physics step. Rebuild the visible weave once before Three uploads the mesh.
  let pending: number | undefined
  class Weave extends T.Mesh {
    override updateMatrixWorld(force?: boolean) {
      if (pending !== undefined) weave(pending)
      super.updateMatrixWorld(force)
    }
  }
  const visible = new Weave(
    geom,
    ['ShoulderWrap', 'Brocade', 'ChasedGold'].map((n) => wardrobe.get(n)!),
  )
  visible.name = 'Rama · windblown upper cloth'
  visible.frustumCulled = false
  visible.castShadow = visible.receiveShadow = true
  model.add(visible)
  const a = v(),
    b = v(),
    c = v(),
    tmp = v(),
    gravity = v(),
    drag = v(),
    delta = v(),
    p = v(),
    along = v(),
    across = v(),
    facing = v()
  const base = v(),
    origin = v(),
    lastOrigin = v()
  const rot = new T.Quaternion(),
    inv = new T.Matrix4()
  const right = v(),
    back = v()
  let initialized = false
  const legSegments = legs.steps.flatMap((step) => [
    { src: step.leg.pivot, dst: step.leg.bend, r: 0.146, start: v(), segment: v(), length: 1 },
    { src: step.leg.bend, dst: step.leg.end, r: 0.093, start: v(), segment: v(), length: 1 },
  ])
  function pose(m: HeroMotion, roll: number, drop: number) {
    const { dt, time } = m
    if (dt <= 0 && pending !== undefined) weave(pending)
    model.updateWorldMatrix(true, false)
    const world = model.matrixWorld
    inv.copy(world).invert()
    locate(chest, model, base.setScalar(0), rot)
    right.set(1, 0, 0).applyQuaternion(rot).transformDirection(world)
    back.set(0, 0, 1).applyQuaternion(rot).transformDirection(world)
    for (let k = 0; k < 3; k++) {
      const src = rails[0][k]
      locate(spine, model, a.copy(relSpine[k]))
      locate(chest, model, b.copy(relChest[k]))
      src.p.copy(a).lerp(b, weights[k]).applyMatrix4(world)
      src.previous.copy(src.p)
    }
    origin.copy(rails[0][1].p)
    const snap = !initialized || origin.distanceToSquared(lastOrigin) > 0.49
    if (!snap && dt <= 0) return
    const h = Math.min(dt, 1 / 60)
    const speed = Math.hypot(m.forward, m.side)
    const sideWind = 0.74 * Math.sin(time * 2.76) + 0.48 * Math.sin(time * 5.44 + 1.31)
    const damping = Math.exp(-h * (5.48 + speed * 0.69))
    for (const seg of legSegments) {
      seg.start.copy(seg.src).applyMatrix4(world)
      seg.segment.copy(seg.dst).applyMatrix4(world).sub(seg.start)
      seg.length = seg.segment.lengthSq()
    }
    for (let i = 1; i < rows; i++) {
      const t = i / (rows - 1)
      const wake = 0.868 + 0.208 * Math.sin(time * 7.76 + 3.71 * t) + 0.11 * Math.sin(time * 11.34 - t * 2.41)
      gravity.set(0, -9.81 + speed * 0.86 * t * wake, 0)
      gravity.addScaledVector(back, 1.09 + (2.82 * speed + 0.379 * speed ** 2) * t * wake)
      gravity.addScaledVector(right, -2.38 + (3.11 + speed * 0.42) * sideWind - 0.82 * m.side)
      for (let k = 0; k < 3; k++) {
        const n = rails[i][k]
        if (snap) {
          n.p.copy(rails[0][k].p)
          n.p.addScaledVector(right, -0.301 * smooth(t, 0, 0.536) + (1 - k) * 0.064 * t)
          n.p.addScaledVector(back, 0.104 * smooth(t, 0, 0.34) + 0.068 * t)
          n.p.y -= t * 0.847
          n.previous.copy(n.p)
          continue
        }
        drag
          .subVectors(n.p, n.previous)
          .clampLength(0, h * (6.9 + speed))
          .multiplyScalar(damping)
        n.previous.copy(n.p)
        n.p.add(drag).addScaledVector(gravity, h * h)
      }
    }
    for (let pass = 0; pass < 5; pass++) {
      for (const link of links) {
        const { a, b, length, hardness } = link
        if (!a.free && !b.free) continue
        delta.subVectors(b.p, a.p)
        const d = delta.length()
        if (d < 1e-7) continue
        const correction = (hardness * (d - length)) / (d * (a.free + b.free))
        a.p.addScaledVector(delta, a.free * correction)
        b.p.addScaledVector(delta, -b.free * correction)
      }
      for (let i = 1; i < rows; i++) {
        const row = profile[i]
        const clamp = row.side * (1 - roll) * (1 - drop)
        const roof = origin.y - row.collar - row.rise
        for (let k = 0; k < 3; k++) {
          const node = rails[i][k]
          if (clamp > 0) {
            // Guide the silk underneath the quiver, then over the belt at the left hip.
            const at = delta.subVectors(node.p, origin)
            const left = at.dot(right)
            const limit = 0.081 * (1 - k) - row.hip
            node.p.addScaledVector(right, -clamp * Math.max(0, left - limit) * 0.348)
            const z = at.dot(back)
            node.p.addScaledVector(back, clamp * Math.max(0, row.back - z) * 0.733)
            // The first rows turn beneath the leather sleeve. A gust may lift the hem
            // toward the waist but cannot pull it through the collar.
            node.p.y -= Math.max(node.p.y - roof, 0) * (1 - drop) * (1 - roll)
          }
          if (i > 4) {
            for (const seg of legSegments) {
              const axis = tmp.subVectors(node.p, seg.start).dot(seg.segment) / seg.length
              tmp.addScaledVector(seg.segment, -T.MathUtils.clamp(axis, 0, 1))
              const d2 = tmp.lengthSq()
              if (d2 < seg.r * seg.r && d2 > 1e-8) node.p.addScaledVector(tmp, 0.84 * (seg.r / Math.sqrt(d2) - 1))
            }
          }
          if (pass === 4) node.p.y = Math.max(node.p.y, floor(node.p.x, node.p.z) + 0.021)
        }
      }
    }
    lastOrigin.copy(origin)
    initialized = true
    pending = time
  }
  function weave(time: number) {
    pending = undefined
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1)
      a.copy(rails[i][0].p)
      b.copy(rails[i][1].p)
      c.copy(rails[i][2].p)
      across.subVectors(c, a)
      along.subVectors(rails[Math.min(i + 1, rows - 1)][1].p, rails[Math.max(i - 1, 0)][1].p)
      facing.crossVectors(across, along).normalize()
      for (let j = 0; j < cols; j++) {
        const u = j / (cols - 1)
        p.copy(a)
          .multiplyScalar((1 - u) * (1 - 2 * u))
          .addScaledVector(b, 4 * u * (1 - u))
          .addScaledVector(c, u * (2 * u - 1))
        const folds =
          0.011 * Math.sin(u * 15.62 + 3.33 * t + 0.18 * Math.sin(time * 4.3 + t)) + 0.003 * Math.cos(32 * u + 7 * t)
        p.addScaledVector(facing, folds * smooth(t, 0, 0.272)).applyMatrix4(inv)
        xyz.setXYZ(i * cols + j, p.x, p.y, p.z)
      }
    }
    xyz.needsUpdate = true
    vertexNormals(geom)
  }
  return pose
}
