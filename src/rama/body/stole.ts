import * as T from 'three'
import { backFold } from '../wardrobe/drape'
import { malas } from '../wardrobe/mala'
import { bodyContact } from '../wardrobe/contact'
import { columns, silkDynamics } from '../wardrobe/sheet'
import { seamSize, weave } from '../wardrobe/weave'

const vectors = (n: number) => Array.from({ length: n }, () => new T.Vector3())

/** Pin the entire top edge to the animated sash. Keep the rest of the sheet in world space. */
export function flowingSilk(root: T.Group, wrap: T.SkinnedMesh) {
  const surface = weave(root, wrap)
  const collision = bodyContact(root)
  const beads = malas(root)
  const fold = backFold(root, wrap)
  const joints = wrap.skeleton.bones
  const pose = joints.map(() => new T.Matrix4())
  const seam = vectors(seamSize),
    edge = vectors(seamSize)
  const pins = vectors(columns),
    last = vectors(columns),
    anchors = vectors(columns),
    tangents = vectors(columns)
  const first = wrap.geometry.getAttribute('position').count - seamSize
  const sample = new T.Vector3(),
    mean = new T.Vector3()
  const inverse = new T.Matrix4(),
    basis = new T.Matrix4()
  const orientation = new T.Quaternion(),
    previous = new T.Quaternion()
  const across = new T.Vector3(),
    normal = new T.Vector3()
  let elapsed = -1
  let fabric: ReturnType<typeof silkDynamics> | undefined
  let dirty = false
  function step(time: number, since: number) {
    root.updateWorldMatrix(true, false)
    root.updateMatrixWorld(true)
    const dt = time - elapsed
    // A pointer event can redraw the same pose. Extra constraint passes would move the beads while time stands still.
    if (dt === 0 && joints.every((joint, i) => pose[i].equals(joint.matrixWorld))) return
    for (let i = 0; i < joints.length; i++) pose[i].copy(joints[i].matrixWorld)
    inverse.copy(root.matrixWorld).invert()
    collision.update()
    beads.stepBeads(elapsed < 0 ? 0 : Math.max(0, dt))
    fold(dt, fabric?.position)
    const seed = !fabric || time < elapsed
    let width = 0
    mean.setScalar(0)
    for (let i = 0; i < seamSize; i++) {
      wrap.getVertexPosition(first + i, seam[i]).applyMatrix4(wrap.matrixWorld)
      wrap.getVertexPosition(first + i - 2 * seamSize, sample).applyMatrix4(wrap.matrixWorld)
      edge[i].subVectors(seam[i], sample).normalize()
      mean.add(edge[i])
      if (seed && i) width += seam[i].distanceTo(seam[i - 1])
    }
    mean.normalize()
    // Remove motion along the gathered hem. A backward tangent would fold a corner back over the next stitch.
    across.subVectors(seam[seamSize - 1], seam[0]).normalize()
    mean.addScaledVector(across, -mean.dot(across)).normalize()
    for (const t of edge) t.addScaledVector(across, -t.dot(across)).lerp(mean, 0.87).normalize()
    for (let i = 0; i < columns; i++) {
      const c = ((seamSize - 1) * i) / (columns - 1),
        k = Math.floor(c),
        j = Math.min(seamSize - 1, k + 1)
      pins[i].lerpVectors(seam[k], seam[j], c - k)
      tangents[i].lerpVectors(edge[k], edge[j], c - k).normalize()
    }
    normal.crossVectors(across, mean).normalize()
    basis.makeBasis(across, sample.crossVectors(normal, across), normal)
    orientation.setFromRotationMatrix(basis)
    if (!fabric || time < elapsed) {
      fabric = silkDynamics(width)
      fabric.seed(pins, sample.set(-1, 0, 0.081).normalize())
      for (let k = 1; k <= 62; k++)
        fabric.stepSheet(1 / 240, time + (k - 62) / 240, -1, pins, tangents, collision.project)
    } else {
      const middle = (columns - 1) / 2
      // A cut can turn the shoulder in zero time. Transport the cloth without adding a velocity spike.
      if (pins[middle].distanceTo(last[middle]) > Math.max(0.005, dt * 5) || dt <= 0) {
        previous.invert().premultiply(orientation)
        fabric.move(last[middle], pins[middle], previous)
        for (let i = 0; i < columns; i++) last[i].copy(pins[i])
      }
      const seconds = Math.min(0.125, dt)
      const n = Math.ceil(seconds * 240 - 1e-6)
      for (let k = 1; k <= n; k++) {
        const f = k / n
        for (let j = 0; j < columns; j++) anchors[j].lerpVectors(last[j], pins[j], f)
        fabric.stepSheet(seconds / n, time - (1 - f) * seconds, since, anchors, tangents, collision.project)
      }
    }
    for (let i = 0; i < columns; i++) {
      last[i].copy(pins[i])
      fabric.position[i].copy(pins[i])
    }
    elapsed = time
    previous.copy(orientation)
    dirty = true
  }
  function display() {
    if (!fabric || !dirty) return
    dirty = false
    beads.display()
    surface(fabric.position, seam, edge, inverse)
  }
  return { step, display }
}
