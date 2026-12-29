import {
  Mesh,
  MeshDepthMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  MeshStandardMaterial,
  RGBADepthPacking,
  ShaderChunk,
  type Material,
  type Scene,
} from 'three'

const localLight = /(get(?:Point|Spot)LightInfo\( [^;]+;[\s\S]*?)(RE_Direct\( directLight,[^;]+;)/g
const prepared = new WeakSet<Material>()

// Three has already computed the cone, distance falloff and light visibility.
// A light outside its range adds exactly zero to the surface response.
export function prepareSurface(material: Material) {
  if (
    !(
      material instanceof MeshStandardMaterial ||
      material instanceof MeshLambertMaterial ||
      material instanceof MeshPhongMaterial
    ) ||
    prepared.has(material)
  )
    return
  prepared.add(material)
  const key = material.customProgramCacheKey()
  const previous = material.onBeforeCompile
  material.customProgramCacheKey = () => key + '-visible'
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin)
      .replace(localLight, '$1if (directLight.visible) { $2 }')
  }
}

function ordinary(material: Material) {
  return (
    !material.alphaTest &&
    !material.alphaToCoverage &&
    !material.clipShadows &&
    !('displacementMap' in material && material.displacementMap)
  )
}

// Three's shared shadow material can upload a map from a retired scene.
// Own the ordinary depth pass here so release() also drops its shader uniforms.
export function prepareShadows(scene: Scene) {
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const { material } = node
    if (Array.isArray(material)) material.forEach(prepareSurface)
    else prepareSurface(material)
    if (!node.castShadow || node.customDepthMaterial) return
    if (Array.isArray(material) ? material.every(ordinary) : ordinary(material)) node.customDepthMaterial = depth
  })
}
