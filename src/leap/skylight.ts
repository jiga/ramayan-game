import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// The coast map covers 192 by 1,456 metres. Each column has ten samples, from sea level to 45 metres.
const columns = 96,
  rows = 728,
  levels = 10
const chart = `
  vec2 chart(vec3 p) { return (vec2(p.x,-p.z)+vec2(96.,56.))/vec2(192.,1456.); }
  float seaHeight(vec4 samplePoint) {return 80.*samplePoint.g*samplePoint.g;}
`

// Capture the actual surface colour, angle to the sun and elevation at each point on the coast.
function relief(sun: T.Vector3, scene: T.Scene, renderer: T.WebGLRenderer, target: T.WebGLRenderTarget) {
  const top = new T.OrthographicCamera(-96, 96, 728, -728, 0.1, 320)
  top.position.set(0, 230, -672)
  top.up.set(0, 0, -1)
  top.lookAt(0, 0, -672)
  top.layers.set(5)
  const uniforms = {
    sun: { value: sun },
    base: { value: new T.Color() },
    surface: { value: null as T.Texture | null },
    textured: { value: false },
  }
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms,
    vertexShader: `
     attribute vec3 color;
     varying vec3 tint,n;
     varying vec2 at;
     varying float h;
     void main(){
       vec4 pos=vec4(position,1.);
       vec3 up=normal;
       #ifdef USE_INSTANCING
        mat3 basis=mat3(instanceMatrix);
        up=basis*(up/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
        pos=instanceMatrix*pos;
       #endif
       n=(vec4(normalMatrix*up,0.)*viewMatrix).xyz;
       tint=color;
       at=uv;
       vec4 world=modelMatrix*pos;
       h=world.y;
       gl_Position=projectionMatrix*viewMatrix*world;
     }
    `,
    fragmentShader: `
     uniform sampler2D surface;
     uniform bool textured;
     uniform vec3 base, sun;
     varying vec3 tint,n;
     varying vec2 at;
     varying float h;
     void main(){
       vec3 color=base*tint;
       if(textured)color*=texture2D(surface,at).rgb;
       float reflectance=dot(color,vec3(.33,.57,.10));
       gl_FragColor=vec4(clamp(.54+h*.36,0.,1.),sqrt(max(0.,h/80.)),sqrt(reflectance),max(0.,dot(normalize(n),sun)));
     }`,
  })
  material.onBeforeRender = (_r, _s, _c, _g, node) => {
    const original = (node as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>).material
    uniforms.base.value.copy(original.color)
    uniforms.surface.value = original.map
    uniforms.textured.value = !!original.map
    material.uniformsNeedUpdate = true
  }
  // The city lies beyond the flight camera at takeoff. It still belongs in the map.
  const hidden = scene.children.filter((node) => node instanceof T.Scene && !node.visible)
  const override = scene.overrideMaterial
  for (const node of hidden) node.visible = true
  scene.overrideMaterial = material
  renderer.setRenderTarget(target)
  renderer.clear()
  renderer.render(scene, top)
  scene.overrideMaterial = override
  for (const node of hidden) node.visible = false
  material.dispose()
}

const sunTest = `
  uniform sampler2D land;
  uniform vec3 sun;
  // A soft angular edge covers the finite sun and the footprint of a height sample.
  float sunAccess(vec3 p){
    float occluded=0., d=1.;
    for(int i=0;i<21;i++){
      vec3 q=p+sun*d;
      vec2 uv=chart(q);
      float h=seaHeight(textureLod(land,uv,max(0.,log2(.070*d))));
      float fade=1.-smoothstep(.455,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
      occluded=max(occluded,fade*smoothstep(.11,.61+.021*d,h-q.y));
      d=d*1.22+.35;
    }
    return 1.-occluded;
  }
`

// Trace the sun once from the actual surface. Store the return from water and stone separately.
const radiance =
  chart +
  sunTest +
  `
  varying vec2 st;
  void main(){
    vec4 terrain=textureLod(land,st,0.);
    float y=seaHeight(terrain);
    vec3 p=vec3(st.x*192.-96.,y,56.-st.y*1456.);
    float lit=sunAccess(p);
    float solid=smoothstep(.38,.74,terrain.r);
    float rock=terrain.b*terrain.b*(.43+3.15*terrain.a*lit);
    gl_FragColor=vec4((1.-solid)*(.16+.84*lit),solid*rock,terrain.g,1.);
  }
`

// Integrate the visible angular bands of the sea and the cliffs. A nearer ridge hides lower surfaces behind it.
const probes =
  chart +
  sunTest +
  `
 uniform sampler2D returned;
 void main(){
    float layer=floor(gl_FragCoord.x/${columns}.);
    vec2 st=vec2(mod(gl_FragCoord.x,${columns}.),gl_FragCoord.y)/vec2(${columns}.,${rows}.);
    vec3 p=vec3(st.x*192.-96.,.5*layer*(layer+1.),56.-st.y*1456.);
    vec2 total=vec2(0.);
    float sky=0.;
    for(int i=0;i<16;i++){
      float a=(float(i)+.5)*.39269908;
      vec2 direction=vec2(cos(a),sin(a))/vec2(192.,1456.);
      float d=.67;
      float horizon=-1.;
      for(int j=0;j<12;j++){
        vec4 tap=textureLod(returned,st+d*direction,max(0.,log2(.17*d)));
        float rise=80.*tap.b*tap.b-p.y;
        float altitude=rise*inversesqrt(rise*rise+d*d);
        float width=max(0.,altitude-horizon);
        total+=tap.rg*width;
        horizon=max(horizon,altitude);
        d=d*1.41+.34;
      }
      sky+=1.-pow(max(0.,horizon),2.);
    }
    gl_FragColor=vec4(sqrt(total/32.),sunAccess(p),sky/16.);
 }
`

export const probeVertex =
  chart +
  `
  uniform sampler2D coastalLight;
  varying vec4 coast;
  varying vec3 coastPoint;
  void sampleCoast(vec3 p){
    coastPoint=p;
    vec2 st=chart(p);
    float layer=clamp(sqrt(.25+2.*max(0.,p.y))-.5,0.,${levels - 1}.);
    vec2 uv=vec2((clamp(st.x,.006,.994)+floor(layer))/${levels}.,st.y);
    vec4 a=textureLod(coastalLight,uv,0.);
    vec4 b=textureLod(coastalLight,uv+vec2(1./${levels}.,0.),0.);
    float edge=smoothstep(.422,.49,max(abs(st.x-.5),abs(st.y-.5)));
    coast=mix(mix(a,b,fract(layer)),vec4(.707,0.,1.,1.),edge);
    coast.rg*=coast.rg;
  }
`

export const probeFragment = `
  varying vec4 coast;
  varying vec3 coastPoint;
  uniform float bounceLight;
  // Use the baked sun coverage beyond the high-detail shadow camera. Blend before its edge.
  float localShadow(float close){
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      vec3 uv=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;
      vec3 edge=2.*abs(uv-.5);
      return mix(close,coast.b,smoothstep(.69,.984,max(edge.x,max(edge.y,edge.z))));
    #else
      return coast.b;
    #endif
  }
`

export function coastalLight(scene: T.Scene, sun: T.Vector3) {
  const land = new T.WebGLRenderTarget(512, 4096, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true })
  const light = new T.WebGLRenderTarget(columns * levels, rows, { depthBuffer: false })
  const bounceLight = { value: 1 }
  scene.userData.bounce = bounceLight
  const uniforms = { coastalLight: { value: light.texture }, bounceLight }
  function bake(renderer: T.WebGLRenderer) {
    const before = renderer.getRenderTarget()
    const shadows = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    relief(sun, scene, renderer, land)
    const reflected = new T.WebGLRenderTarget(256, 2048, {
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
      depthBuffer: false,
    })
    function pass(fragmentShader: string, target: T.WebGLRenderTarget) {
      const material = new T.ShaderMaterial({
        uniforms: { sun: { value: sun }, land: { value: land.texture }, returned: { value: reflected.texture } },
        vertexShader: 'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader,
        depthWrite: false,
        depthTest: false,
      })
      const draw = new FullScreenQuad(material)
      renderer.setRenderTarget(target)
      draw.render(renderer)
      material.dispose()
    }
    pass(radiance, reflected)
    pass(probes, light)
    renderer.setRenderTarget(before)
    renderer.shadowMap.autoUpdate = shadows
    reflected.dispose()
  }
  return {
    land,
    uniforms,
    bake,
    dispose() {
      land.dispose()
      light.dispose()
    },
  }
}

// The full coast map resolves about five centimetres. A second view preserves shadows from the crown and the hair.
export const portraitShadow = `
  uniform highp sampler2DShadow silhouette;
  uniform mat4 fromSun;
  float heroAccess() {
    vec3 uv=(fromSun*vec4(coastPoint,1.)).xyz*.5+.5;
    if(any(greaterThan(abs(uv-.5),vec3(.495))))return 1.;
    uv.z-=.00069;
    vec2 d=.56/vec2(textureSize(silhouette,0));
    return .25*(texture(silhouette,uv+vec3( d.x, d.y,0.))+texture(silhouette,uv+vec3(-d.x, d.y,0.))
               +texture(silhouette,uv+vec3(-d.x,-d.y,0.))+texture(silhouette,uv+vec3( d.x,-d.y,0.)));
  }
`

export function heroShadow(scene: T.Scene, sun: T.Vector3) {
  const size = 768
  const camera = new T.OrthographicCamera(-2.38, 2.38, 2.38, -2.38, 0.05, 10)
  camera.layers.set(6)
  const depth = new T.DepthTexture(size, size)
  depth.compareFunction = T.LessEqualCompare
  depth.minFilter = depth.magFilter = T.LinearFilter
  const shadow = new T.WebGLRenderTarget(size, size, { depthTexture: depth })
  const block = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })
  const matrix = new T.Matrix4()
  const pivot = new T.Vector3()
  let hero: T.Group
  let stamp = -1
  return {
    uniforms: { silhouette: { value: depth }, fromSun: { value: matrix } },
    restoreGraphics() {
      stamp = -1
    },
    follow(model: T.Group) {
      hero = model
      model.traverse((part) => {
        if (part instanceof T.Mesh && part.castShadow) part.layers.enable(6)
      })
    },
    draw(renderer: T.WebGLRenderer, clock: number) {
      if (stamp === clock) return
      stamp = clock
      hero.getWorldPosition(pivot)
      camera.position.copy(pivot).addScaledVector(sun, 5)
      camera.lookAt(pivot)
      camera.updateMatrixWorld()
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      const previous = renderer.getRenderTarget(),
        shadows = renderer.shadowMap.autoUpdate,
        original = scene.overrideMaterial
      renderer.shadowMap.autoUpdate = false
      scene.overrideMaterial = block
      renderer.setRenderTarget(shadow)
      renderer.render(scene, camera)
      renderer.setRenderTarget(previous)
      scene.overrideMaterial = original
      renderer.shadowMap.autoUpdate = shadows
    },
    dispose() {
      shadow.dispose()
      block.dispose()
    },
  }
}
