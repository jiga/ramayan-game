import * as T from 'three'

// The terrain shadow spans 36–48 m. A smaller map resolves eyelids, curls and fingers near the camera.
const softShadow = `
#if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
float actorShadow(sampler2D depths, vec2 dimensions, float strength, float bias, float radius, vec4 projected) {
  vec3 p=projected.xyz/projected.w;
  if(projected.w<=0.||any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))return 1.;
  p.z+=bias;
  float z=projected.w;
  float base=1./dimensions.x;
  // Short blockers cast a tight shadow. Further from the surface the light wraps around them.
  float gap=0., total=0.;
  vec2 dir=vec2(.758,.652);
  mat2 spiral=mat2(-.73737,.67549,-.67549,-.73737);
  for(int i=0;i<8;i++) {
    vec2 uv=p.xy+dir*(base+.011*float(i)*.142857);
    float sampleZ=unpackRGBAToDepth(texture2D(depths,uv));
    float metres=5.4/(5.4-4.4*sampleZ);
    float distanceToBlocker=clamp(z-metres-.002,.0,.31);
    float blocked=smoothstep(.0,.007,distanceToBlocker);
    gap+=distanceToBlocker*blocked;
    total+=blocked;
    dir=spiral*dir;
  }
  float width=clamp(.165*gap/max(.5,total)/z,base,.026);
  float visibility=0.;
  float tolerance=.00032+.016*width;
  for(int i=0;i<16;i++) {
    vec2 q=dir*sqrt((float(i)+.5)/16.)*width;
    float blockZ=unpackRGBAToDepth(texture2D(depths,p.xy+q));
    visibility+=smoothstep(-tolerance,tolerance,blockZ-p.z+.023*length(q));
    dir=spiral*dir;
  }
  return mix(1.,visibility/16.,strength);
}
#endif
`

// Keep the same GPU program when leaving a conversation. Skip the inactive light on ordinary frames.
const spotLoop = /(spotLight = spotLights\[ i \];)([\s\S]*?RE_Direct\([^;]*;)/

export function soften(root: T.Object3D, cast = true) {
  const seen = new Set<T.Material>()
  root.traverse((node) => {
    if (
      !(node instanceof T.Mesh) ||
      !(node.material instanceof T.MeshStandardMaterial || node.material instanceof T.MeshLambertMaterial)
    )
      return
    const material = node.material
    if (seen.has(material)) return
    seen.add(material)
    const compile = material.onBeforeCompile.bind(material)
    const key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => key + (cast ? '-portraits' : '-land')
    material.onBeforeCompile = (shader, renderer) => {
      compile(shader, renderer)
      if (shader.fragmentShader.includes('float actorShadow(')) return
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin)
        .replace(spotLoop, '$1\nif(any(greaterThan(spotLight.color,vec3(0.)))){ $2 }')
      if (cast)
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + softShadow)
          .replace('getShadow( spotShadowMap[ i ],', 'actorShadow( spotShadowMap[ i ],')
    }
  })
}

export function portraitKey(scene: T.Scene, mobile: boolean) {
  const key = new T.SpotLight(0xffefdd, 0, 5.4, 0.435, 0.67, 2)
  key.castShadow = true
  key.shadow.autoUpdate = false
  key.shadow.needsUpdate = true
  key.shadow.camera.near = 1
  key.shadow.mapSize.setScalar(mobile ? 896 : 1280)
  key.shadow.bias = -0.00019
  key.shadow.normalBias = 0.00074
  key.shadow.intensity = 0.78
  scene.add(key, key.target)
  return (subject: T.Object3D, amount: number, eyeHeight: number) => {
    key.intensity = amount > 0.001 ? 19.6 * amount : 0
    if (!key.intensity) return
    key.target.position.copy(subject.position)
    key.target.position.y += eyeHeight - 0.251
    key.position
      .set(-1.53, eyeHeight + 1.18, -1.98)
      .applyQuaternion(subject.quaternion)
      .add(subject.position)
    key.shadow.needsUpdate = true
  }
}
