import {
  DepthTexture,
  DirectionalLight,
  LessEqualCompare,
  LinearFilter,
  Material,
  Mesh,
  NearestFilter,
  PCFSoftShadowMap,
  ShaderChunk,
  WebGLRenderTarget,
  type Scene,
  type WebGLRenderer,
} from 'three'

// Three's soft filter has the same four weights along each axis. Each pair fits one filtered depth lookup.
export const filtered = `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
uniform highp sampler2DShadow directDepth[NUM_DIR_LIGHT_SHADOWS];
float filteredSun(highp sampler2DShadow depths, vec2 size, float strength, float bias, float radius, vec4 projected){
  vec3 p=projected.xyz/projected.w;
  p.z+=bias;
  if(any(lessThan(p.xy,vec2(0.)))||any(greaterThan(p.xy,vec2(1.)))||p.z>1.)return 1.;
  vec2 q=p.xy*size;
  vec2 f=fract(q+.5);
  vec2 a=2.-f, b=1.+f;
  vec2 base=q-f;
  vec2 lo=(base-1.+1./a)/size;
  vec2 hi=(base+1.+f/b)/size;
  vec2 lower=vec2(texture(depths,vec3(lo,p.z)),texture(depths,vec3(hi.x,lo.y,p.z)));
  vec2 upper=vec2(texture(depths,vec3(lo.x,hi.y,p.z)),texture(depths,vec3(hi,p.z)));
  float shadow=dot(vec2(a.x,b.x),lower*a.y+upper*b.y)/9.;
  return mix(1.,shadow,strength);
}
#endif
`

// Install once after the scene is complete. The standard color map still serves skin and blockers.
export function filteredShadows(scene: Scene, renderer: WebGLRenderer) {
  if (renderer.shadowMap.type !== PCFSoftShadowMap || !renderer.shadowMap.enabled) return
  const casters: DirectionalLight[] = []
  scene.traverseVisible((node) => {
    if (node instanceof DirectionalLight && node.castShadow) casters.push(node)
  })
  if (!casters.length || casters.some((light) => light.shadow.map !== null)) return
  const depths = casters.map(({ shadow }) => {
    const { x: w, y: h } = shadow.mapSize
    const depth = new DepthTexture(w, h)
    depth.compareFunction = LessEqualCompare
    depth.minFilter = depth.magFilter = LinearFilter
    shadow.map = new WebGLRenderTarget(w, h, {
      depthTexture: depth,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
    })
    shadow.camera.updateProjectionMatrix()
    return depth
  })
  const receivers = new Set<Material>()
  scene.traverse((node) => {
    if (!(node instanceof Mesh) || !node.receiveShadow) return
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) receivers.add(m)
  })
  for (const material of receivers) {
    const compile = material.onBeforeCompile.bind(material)
    const key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => key + '-depth-compare'
    material.onBeforeCompile = (shader, context) => {
      compile(shader, context)
      const source = shader.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        ShaderChunk.lights_fragment_begin,
      )
      const direct = source.replace('getShadow( directionalShadowMap[ i ],', 'filteredSun( directDepth[ i ],')
      if (direct === source) return
      shader.uniforms.directDepth = { value: depths }
      shader.fragmentShader = filtered + direct
    }
  }
}
