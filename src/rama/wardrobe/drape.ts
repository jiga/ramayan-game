import * as T from 'three'
import { columns } from './sheet'
import { seamSize } from './weave'

type FoldPoint = { i: number; length: number; width: number; nx: number; ny: number; tx: number; ty: number }

/** Let tension in the silk lift the gathered cloth clear of the shoulder. */
export function backFold(root: T.Group, wrap: T.SkinnedMesh) {
  const torso = root.getObjectByName('Torso')!
  const garment = wrap.geometry.getAttribute('position')
  const end = garment.count - seamSize
  const origin = new T.Vector3().fromBufferAttribute(garment, end - 11 * seamSize + seamSize / 2)
  const axis = new T.Vector3().fromBufferAttribute(garment, end + seamSize / 2).sub(origin)
  axis.z = 0
  const span = axis.length()
  axis.normalize()
  const side = new T.Vector3(axis.y, -axis.x, 0)
  // The silk and gold share the same bend. Include the raised thread just above the surface.
  const box = new T.Box3(),
    p = new T.Vector3()
  const pleats = Array.from({ length: 15 * seamSize }, (_, i) =>
    new T.Vector3().fromBufferAttribute(garment, end - 14 * seamSize + i),
  )
  box.setFromPoints(pleats).expandByScalar(0.005)
  const bends: ((curvature: number) => void)[] = []
  root.traverse((node) => {
    if (!(node instanceof T.SkinnedMesh) || !['ShoulderWrap', 'Brocade', 'ChasedGold'].includes(node.material.name))
      return
    const position = node.geometry.getAttribute('position')
    const normal = node.geometry.getAttribute('normal')
    const tangent = node.geometry.getAttribute('tangent')
    const points: FoldPoint[] = []
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i)
      if (!box.containsPoint(p)) continue
      // The quiver also has gold cord. Move only the trim sewn to the silk.
      if (node !== wrap && !pleats.some((v) => v.distanceToSquared(p) < 0.0042 * 0.0042)) continue
      p.sub(origin)
      const length = axis.dot(p)
      if (length <= 0) continue
      points.push({
        i,
        length,
        width: side.dot(p),
        nx: normal.getX(i),
        ny: normal.getY(i),
        tx: tangent.getX(i),
        ty: tangent.getY(i),
      })
    }
    if (!points.length) return
    const first = points[0].i,
      last = points[points.length - 1].i
    const attrs = [position, normal, tangent]
    for (const attr of attrs) attr.setUsage(T.DynamicDrawUsage)
    bends.push((k: number) => {
      for (const { i, length, width, nx, ny, tx, ty } of points) {
        // The radial offset from the curve keeps the original pleats and the raised embroidery.
        const phi = k * length,
          c = Math.cos(phi),
          s = Math.sin(phi)
        const x = s * (1 / k - width),
          y = (1 - c) / k + c * width
        position.setXY(i, origin.x + x * axis.x + y * side.x, origin.y + x * axis.y + y * side.y)
        normal.setXY(i, c * nx + s * ny, c * ny - s * nx)
        tangent.setXY(i, c * tx + s * ty, c * ty - s * tx)
      }
      for (const attr of attrs) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(first * attr.itemSize, (last - first + 1) * attr.itemSize)
        attr.needsUpdate = true
      }
    })
  })
  const inverse = new T.Matrix4()
  let angle = 0.28,
    speed = 0
  return (elapsed: number, nodes?: T.Vector3[]) => {
    if (nodes && elapsed > 0) {
      const center = (columns - 1) / 2
      inverse.copy(torso.matrixWorld).invert()
      p.subVectors(nodes[7 * columns + center], nodes[center]).transformDirection(inverse)
      const target = T.MathUtils.clamp((Math.atan2(p.y, -p.x) - Math.atan2(axis.y, -axis.x)) * 0.49, 0.05, 0.71)
      const dt = Math.min(0.025, elapsed)
      speed += ((target - angle) * 173 - speed * 18.9) * dt
      angle += speed * dt
    }
    for (const deform of bends) deform(angle / span)
  }
}
