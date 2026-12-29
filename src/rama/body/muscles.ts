import * as T from 'three'
import { vertexNormals } from '../../bow/shape'

/** Extra shape and normal data for the shoulder and upper arm under load. */
export function tension(mesh: T.SkinnedMesh) {
  const { geometry, skeleton } = mesh
  const position = geometry.getAttribute('position'),
    normal = geometry.getAttribute('normal')
  const joints = geometry.getAttribute('skinIndex'),
    strength = geometry.getAttribute('skinWeight')
  const neutral = skeleton.boneInverses.map((m) => new T.Vector3().setFromMatrixPosition(m).negate())
  const axes = skeleton.bones.map((bone, i) => {
    const end = skeleton.bones.indexOf(bone.children[0] as T.Bone)
    return end < 0 ? undefined : neutral[end].clone().sub(neutral[i])
  })
  const target = [new Float32Array(position.count * 3), new Float32Array(position.count * 3)]
  const v = new T.Vector3()
  const smooth = T.MathUtils.smoothstep
  for (let i = 0; i < position.count; i++) {
    const k = joints.getX(i),
      arm = skeleton.bones[k].name,
      axis = axes[k]
    if (!axis) continue
    const upper = arm.startsWith('Shoulder')
    if (!upper && !arm.startsWith('Elbow')) continue
    const u = v.fromBufferAttribute(position, i).sub(neutral[k]).dot(axis) / axis.lengthSq()
    const bulge = upper
      ? 0.0031 * smooth(u, 0.482, 0.646) * (1 - smooth(u, 0.716, 0.956)) +
        0.0018 * smooth(u, -0.084, 0.05) * (1 - smooth(u, 0.128, 0.223))
      : 0.0011 * smooth(u, 0.031, 0.195) * (1 - smooth(u, 0.323, 0.494))
    v.fromBufferAttribute(normal, i)
      .multiplyScalar(bulge * strength.getX(i))
      .toArray(target[arm.endsWith('L') ? 0 : 1], i * 3)
  }
  const helper = new T.BufferGeometry().setIndex(geometry.index)
  const moved = position.clone() as T.BufferAttribute
  helper.setAttribute('position', moved)
  vertexNormals(helper)
  const base = helper.getAttribute('normal').array.slice()
  geometry.morphTargetsRelative = true
  geometry.morphAttributes.position = target.map((a) => new T.BufferAttribute(a, 3))
  geometry.morphAttributes.normal = target.map((a) => {
    for (let k = 0; k < a.length; k++) moved.array[k] = position.array[k] + a[k]
    vertexNormals(helper)
    const normals = helper.getAttribute('normal').array
    const offsets = new Float32Array(a.length)
    for (let k = 0; k < offsets.length; k++) offsets[k] = normals[k] - base[k]
    return new T.BufferAttribute(offsets, 3)
  })
  mesh.updateMorphTargets()
  const weights = mesh.morphTargetInfluences!
  return (load: number, since: number) => {
    const t = since < 0 ? 0 : since
    const letGo = 1 - Math.exp(-17 * t)
    weights[0] = 0.193 + 0.8 * load * (1 - 0.56 * letGo)
    weights[1] = 0.106 + 0.887 * load * (1 - 0.85 * letGo)
  }
}
