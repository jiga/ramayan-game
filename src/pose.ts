import { SkinnedMesh, type Bone, type Scene, type Skeleton } from 'three'

// The GLTF clone utility gives each mesh a private rig. Bodies, clothes and jewellery often use the same joints.
export function bindPose(scene: Scene) {
  const rigs = new Map<Bone, Skeleton>()
  scene.traverse((node) => {
    if (!(node instanceof SkinnedMesh)) return
    const rig = node.skeleton
    const first = rig.bones[0]
    if (!first) return
    const shared = rigs.get(first)
    if (shared === rig) return
    if (
      shared &&
      shared.bones.length === rig.bones.length &&
      shared.boneInverses === rig.boneInverses &&
      shared.bones.every((bone, index) => rig.bones[index] === bone)
    ) {
      node.skeleton = shared
      return
    }
    rigs.set(first, rig)
    // A reflection or shadow uses the same joint matrices as the eye in this render.
    let previous = -1
    const update = rig.update
    rig.update = function () {
      if (drawing && previous === frame) return
      if (drawing) previous = frame
      update.call(this)
    }
  })
}

let frame = 0,
  drawing = false

export function drawPose(scene: Scene, draw: () => void) {
  const auto = scene.matrixWorldAutoUpdate
  if (auto) scene.updateMatrixWorld()
  scene.matrixWorldAutoUpdate = false
  frame++
  drawing = true
  try {
    draw()
  } finally {
    drawing = false
    scene.matrixWorldAutoUpdate = auto
  }
}
