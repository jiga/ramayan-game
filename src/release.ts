import { InstancedMesh, Light, Scene, SkinnedMesh, Texture, type Mesh, type Object3D } from 'three'

// A model can share a texture across many parts. Release each resource once.
export function release(root: Object3D) {
  const resources = new Set<{ dispose(): void }>()
  root.traverse((node) => {
    if (node instanceof InstancedMesh) resources.add(node)
    if (node instanceof SkinnedMesh) resources.add(node.skeleton)
    if (node instanceof Light) node.shadow?.dispose()
    if (node.customDepthMaterial) resources.add(node.customDepthMaterial)
    const { geometry, material } = node as Mesh
    if (geometry) resources.add(geometry)
    if (material)
      for (const mat of Array.isArray(material) ? material : [material]) {
        if (resources.has(mat)) continue
        resources.add(mat)
        for (const value of Object.values(mat)) if (value instanceof Texture) resources.add(value)
      }
  })
  if (root instanceof Scene && root.background instanceof Texture) resources.add(root.background)
  for (const resource of resources) resource.dispose()
}
