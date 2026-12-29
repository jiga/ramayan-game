import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { vec } from './art'

const normalA = vec(),
  normalB = vec(),
  normalC = vec()

// Keep the face order and area weights of Three's normal calculation. Read packed positions directly.
export function vertexNormals(geometry: T.BufferGeometry, indices = geometry.index?.array) {
  const p = geometry.attributes.position
  let normal = geometry.attributes.normal
  if (
    !indices ||
    !(p instanceof T.BufferAttribute) ||
    p.itemSize !== 3 ||
    p.normalized ||
    (normal && (!(normal instanceof T.BufferAttribute) || normal.itemSize !== 3 || normal.normalized))
  )
    return geometry.computeVertexNormals()
  if (!normal) {
    normal = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
    geometry.setAttribute('normal', normal)
  }
  const positions = p.array,
    n = normal.array
  const a = normalA,
    b = normalB,
    c = normalC
  n.fill(0)
  for (let j = 0; j < indices.length; j += 3) {
    b.fromArray(positions, 3 * indices[j + 1])
    a.fromArray(positions, 3 * indices[j]).sub(b)
    c.fromArray(positions, 3 * indices[j + 2])
      .sub(b)
      .cross(a)
    for (let k = j; k < j + 3; k++) {
      const i = 3 * indices[k]
      n[i] += c.x
      n[i + 1] += c.y
      n[i + 2] += c.z
    }
  }
  for (let i = 0; i < n.length; i += 3) a.fromArray(n, i).normalize().toArray(n, i)
  normal.needsUpdate = true
}

export function patch(cols: number, rows: number, point: (u: number, v: number) => T.Vector3) {
  const mesh = new T.BufferGeometry()
  const xyz: number[] = [],
    uvs: number[] = [],
    faces: number[] = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        v = j / rows
      const p = point(u, v)
      xyz.push(p.x, p.y, p.z)
      uvs.push(u, v)
      const k = j * (cols + 1) + i
      if (i < cols && j < rows) faces.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1)
    }
  mesh.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  mesh.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  mesh.setIndex(faces)
  vertexNormals(mesh)
  return mesh
}

export function turn(profile: number[][], sides = 36) {
  const geometry = new T.LatheGeometry(
    profile.map(([y, r]) => new T.Vector2(r, y)),
    sides,
  )
  const uv = geometry.getAttribute('uv'),
    begin = profile[0][0],
    length = profile[profile.length - 1][0] - begin
  for (let i = 0; i < uv.count; i++) uv.setY(i, (profile[i % profile.length][0] - begin) / length)
  return geometry
}

export function rod(a: T.Vector3, b: T.Vector3, lower: number, upper: number, sides = 12) {
  const axis = b.clone().sub(a)
  const center = a.clone().lerp(b, 0.5)
  const geo = new T.CylinderGeometry(upper, lower, axis.length(), sides)
  geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0, 1), axis.normalize()))
  return geo.translate(center.x, center.y, center.z)
}

export function jewel(p: T.Vector3, w: number, h = w, d = w, sides = 14) {
  return new T.SphereGeometry(1, sides, 10).scale(w, h, d).translate(p.x, p.y, p.z)
}

// Every batch shares a material. Keep the sculpted normals and continuous UVs.
export class Batch {
  private parts = new Map<T.Material, T.BufferGeometry[]>()
  add(mat: T.Material, geometry: T.BufferGeometry, tint: T.ColorRepresentation = 0xffffff, mulU = 1, mulV = 1) {
    if (!geometry.index) geometry.setIndex(Array.from({ length: geometry.getAttribute('position').count }, (_, i) => i))
    const uv = geometry.getAttribute('uv')
    const colors = new Float32Array(uv.count * 3),
      color = new T.Color(tint)
    for (let i = 0; i < uv.count; i++) {
      color.toArray(colors, 3 * i)
      uv.setXY(i, uv.getX(i) * mulU, uv.getY(i) * mulV)
    }
    geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
    if (!this.parts.has(mat)) this.parts.set(mat, [])
    this.parts.get(mat)!.push(geometry)
    return geometry
  }
  wire(mat: T.Material, tint: number, path: T.Vector3[], r: number, steps = 20, sides = 6) {
    const curve = new T.CatmullRomCurve3(path)
    this.add(mat, new T.TubeGeometry(curve, steps, r, sides), tint, 1, 0.15)
  }
  build(name: string, shadows = true) {
    const result = new T.Group()
    result.name = name
    for (const [mat, parts] of this.parts) {
      const geometry = mergeGeometries(parts)
      const mesh = new T.Mesh(geometry, mat)
      mesh.castShadow = mesh.receiveShadow = shadows
      result.add(mesh)
    }
    this.parts.clear()
    return result
  }
}
