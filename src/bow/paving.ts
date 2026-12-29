import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { bridgeLip, deckHeight } from './physics'

// A film of sea spray lies in hollows on the bridge. The sea is more than three metres lower.
// Its mirror would put the lamp and foot reflections in the wrong place.
export function pools(scene: T.Scene, eye: T.Camera, field: T.Data3DTexture) {
  const stone = scene.getObjectByName('Setu · paving') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const ocean = scene.children.find((o) => o instanceof Reflector)!
  const mirror = new Reflector(new T.PlaneGeometry(), {
    multisample: 0,
    textureWidth: 768,
    textureHeight: 432,
    clipBias: 0.00014,
  })
  mirror.rotation.x = -Math.PI / 2
  mirror.position.y = deckHeight
  mirror.updateMatrixWorld()
  const target = mirror.getRenderTarget()
  const map = target.texture
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  const water = (mirror.material as T.ShaderMaterial).uniforms
  const strength = { value: 0 }
  const bounds = new T.Box3(
    new T.Vector3(-3.3, deckHeight - 0.01, bridgeLip),
    new T.Vector3(3.3, deckHeight + 0.01, 10),
  )
  const frustum = new T.Frustum()
  const projection = new T.Matrix4()
  const corner = new T.Vector4()
  // The virtual camera preserves projected height on the mirror plane.
  // If all corners are below centre, a corner behind the eye can only lower the upper edge.
  function mirrorHeight(h: number) {
    let top = -1
    for (let i = 0; i < 4; i++) {
      const x = i & 1 ? bounds.max.x : bounds.min.x
      const z = i & 2 ? bounds.max.z : bounds.min.z
      corner.set(x, deckHeight, z, 1).applyMatrix4(projection)
      if (corner.y >= 0) return h
      if (corner.w > 0) top = Math.max(top, corner.y / corner.w)
    }
    // Include the normal offset, waves and the texture footprint through mip level four.
    return Math.min(h, Math.ceil(h * (0.5 * top + 0.5 + 0.053)) + 40)
  }
  // Finish both mirrors before the first colour draw. This keeps the main depth and colour tiles together.
  const waterPass = ocean.onBeforeRender
  ocean.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    strength.value = 0
    waterPass.call(this, renderer, scene, camera, geometry, material, group)
    if (camera !== eye || camera.position.y <= deckHeight) return
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    if (!frustum.intersectsBox(bounds)) return
    const weight = 1 - T.MathUtils.smoothstep(-camera.position.z, 8, 20)
    if (!weight) return
    const { width, height } = renderer.domElement
    const scale = Math.min(0.72, 1100 / Math.max(width, height))
    const w = Math.max(1, Math.ceil(width * scale)),
      h = Math.max(1, Math.ceil(height * scale))
    if (scene.userData.reuse === 'pools' && target.width === w && target.height === h) {
      strength.value = weight
      return
    }
    target.setSize(w, h)
    const rows = mirrorHeight(h)
    target.scissorTest = rows < h
    target.scissor.set(0, 0, w, rows)
    // Both mirrors draw the main scene once. Neither one renders the other.
    const visible = ocean.visible,
      paved = stone.visible
    stone.visible = ocean.visible = false
    try {
      mirror.onBeforeRender(renderer, scene, camera, geometry, material, group)
    } finally {
      ocean.visible = visible
      stone.visible = paved
    }
    strength.value = weight
  }
  const material = stone.material
  const before = material.onBeforeCompile.bind(material)
  const key = material.customProgramCacheKey() + '+pools'
  material.customProgramCacheKey = () => key
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer)
    Object.assign(shader.uniforms, {
      wetView: water.tDiffuse,
      wetMatrix: water.textureMatrix,
      puddle: strength,
      sprayField: { value: field },
    })
    shader.fragmentShader =
      `
      uniform highp sampler3D sprayField;
      uniform float puddle;
      uniform sampler2D wetView;
      uniform mat4 wetMatrix;
      float filmHeight(vec3 p){
        vec3 q=vec3(p.x*.022,p.z*.023,.76);
        float local=.54*textureLod(sprayField,q,0.).r+.26*textureLod(sprayField,q*3.78,0.).r
                    +.14*textureLod(sprayField,q*9.4,0.).r+.06*textureLod(sprayField,q*26.1,0.).r;
        float shore=smoothstep(3.5,7.2,-p.z);
        float rim=smoothstep(1.4,2.85,abs(p.x));
        float levelStone=smoothstep(-.0017,-.0001,p.y-(${deckHeight}));
        return smoothstep(.54,.69,local+.075*shore+.1*rim)*levelStone*(1.-smoothstep(4.,10.,p.z));
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
        float film=filmHeight(stonePoint);
        #include <roughnessmap_fragment>
        diffuseColor.rgb*=1.-.39*film;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        if(film*puddle>.001){
          vec4 projected=wetMatrix*vec4(stonePoint.x,-stonePoint.z,0.,1.);
          vec2 uv=projected.xy/projected.w;
          vec3 ns=normalize(normal*mat3(viewMatrix));
          vec3 V=normalize(cameraPosition-stonePoint);
          vec2 p=stonePoint.xz;
          vec2 ripple=vec2(sin(46.*p.x+33.*p.y+lampTime*3.4),cos(64.*p.y-9.*p.x+lampTime*2.7));
          uv+=ns.xz*mix(.052,.008,film)+ripple*.00087;
          float rough=mix(3.5,.42,film);
          vec3 image=textureLod(wetView,clamp(uv,.002,.998),rough).rgb;
          vec3 surface=normalize(mix(ns,vec3(0.,1.,0.),.87*film));
          float fresnel=.023+.977*pow(1.-max(0.,dot(V,surface)),5.);
          float valid=smoothstep(.0,.025,min(min(uv.x,uv.y),1.-max(uv.x,uv.y)));
          outgoingLight=mix(outgoingLight,image,puddle*valid*film*min(.87,.034+fresnel));
        }
        #include <opaque_fragment>
    `,
        )
  }
  return () => {
    mirror.dispose()
    mirror.geometry.dispose()
  }
}
