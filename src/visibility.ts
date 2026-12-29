import { Box3, Frustum, InstancedMesh, Matrix4, type WebGLRenderer } from 'three'

// A single grove can span both shores. Stop at the last tree that could reach this camera.
// This preserves instance IDs, baked lighting, blend order and the original collision geometry.
export function trimInstances(renderer: WebGLRenderer) {
  const bounds = new WeakMap<InstancedMesh, Float32Array>()
  const frustum = new Frustum()
  const matrix = new Matrix4()
  const box = new Box3()

  function measure(mesh: InstancedMesh) {
    const { geometry } = mesh
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    // Leave room for the bending leaves and palm fronds in local coordinates.
    const shape = geometry.boundingBox!.clone().expandByScalar(0.32)
    const data = new Float32Array(mesh.instanceMatrix.count * 6)
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      box.copy(shape).applyMatrix4(matrix)
      box.min.toArray(data, i * 6)
      box.max.toArray(data, i * 6 + 3)
    }
    bounds.set(mesh, data)
    return data
  }

  const draw = renderer.renderBufferDirect
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    if (!geometry.drawRange.count) return
    if (
      !(object instanceof InstancedMesh) ||
      !object.frustumCulled ||
      object.instanceMatrix.version ||
      object.morphTexture ||
      object.count !== object.instanceMatrix.count ||
      object.count < 2 ||
      geometry.attributes.position.count * object.count < 1600
    ) {
      return draw.call(this, camera, scene, geometry, material, object, group)
    }
    const data = bounds.get(object) ?? measure(object)
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(object.matrixWorld)
    frustum.setFromProjectionMatrix(matrix)
    const total = object.count
    let count = total
    while (count) {
      box.min.fromArray(data, count * 6 - 6)
      box.max.fromArray(data, count * 6 - 3)
      if (frustum.intersectsBox(box)) break
      count--
    }
    if (!count) return
    object.count = count
    try {
      draw.call(this, camera, scene, geometry, material, object, group)
    } finally {
      object.count = total
    }
  }
}
