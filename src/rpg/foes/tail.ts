import * as T from 'three'
import { shade } from '../../leap/hero/surface'

// Keep the same tail, fur, tip and gold bands as in flight. Only the six tail bones move here.
export function tail(scene: T.Group, actor: T.Object3D) {
  const links = Array.from({ length: 6 }, (_, i) => scene.getObjectByName('Tail' + i) as T.Bone)
  const root = new T.Group()
  root.add(links[0])
  root.updateMatrixWorld(true)
  const skeleton = new T.Skeleton(links)
  const identity = new T.Matrix4()
  scene.traverse((node) => {
    if (!(node instanceof T.SkinnedMesh)) return
    const g = node.geometry
    const { skinIndex: id, skinWeight: w } = g.attributes
    const ids = node.skeleton.bones.map((joint: T.Bone) => links.indexOf(joint))
    const keep: number[] = []
    const indices = g.index!
    for (let k = 0; k < indices.count; k += 3) {
      const i = indices.getX(k)
      if (ids[w.getX(i) > 0 ? id.getX(i) : id.getY(i)] >= 0) keep.push(i, indices.getX(k + 1), indices.getX(k + 2))
    }
    if (!keep.length) return
    g.setIndex(keep)
    for (let i = 0; i < id.count; i++) id.setXYZW(i, Math.max(0, ids[id.getX(i)]), Math.max(0, ids[id.getY(i)]), 0, 0)
    const mesh = new T.SkinnedMesh(g, shade(node.material))
    mesh.name = 'Tail · ' + node.material.name
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.bind(skeleton, identity)
    root.add(mesh)
  })
  root.position.copy(links[0].position).negate()
  const upright = new T.Group()
  upright.name = 'Tail'
  upright.position.set(0.017, 0.858, 0.197)
  upright.rotation.z = 0.166
  upright.scale.set(-0.969, 1.108, 0.909)
  upright.add(root)
  actor.add(upright)
  return (t: number, talk: number) => {
    for (let i = 0; i < links.length; i++) {
      const beat = 1.29 * t - 0.84 * i
      const free = i / 5
      links[i].rotation.set(
        (0.031 + 0.088 * free) * Math.cos(0.94 * beat),
        (0.035 + 0.059 * free) * Math.sin(0.79 * beat + 0.6),
        (0.021 + 0.035 * free) * Math.cos(beat) + talk * (0.01 - 0.021 * free),
      )
    }
  }
}
