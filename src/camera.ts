import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { yieldToBrowser } from './scheduling'
import { drawPose } from './pose'

const vertexShader = `
  varying vec2 st;
  void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
`

// Average in scene light units, before the sky and hot metal are clipped for the display.
const extract = `
  varying vec2 st;
  uniform sampler2D frame;
  uniform vec2 pixel;
  void main(){
    vec3 a=vec3(0.);
    for(float i=-1.;i<=1.;i+=2.) for(float j=-1.;j<=1.;j+=2.){
      vec3 s=texture2D(frame, st+vec2(i,j)*pixel).rgb;
      float energy=max(max(s.r,s.g),s.b);
      a+=min(s,vec3(12.))*smoothstep(.72,1.65,energy);
    }
    gl_FragColor=vec4(a*.25,1.);
  }
`

// The entire image shares one view of the solar disc. Sample it on the full-screen triangle.
const solarVertex = `
  varying vec2 st;
  flat varying float halo;
  uniform vec3 source;
  uniform vec2 pixel;
  uniform sampler2D depth;
  void main(){
    st=uv;
    gl_Position=vec4(position.xy,0.,1.);
    halo=0.;
    for(int i=0;i<8;i++){
      float a=float(i)*.785398;
      vec2 at=source.xy+.010*vec2(cos(a)*pixel.x/pixel.y,sin(a));
      float depthAtSun=textureLod(depth,at,0.).r;
      halo+=smoothstep(.99981,1.,depthAtSun)*.125;
    }
  }
`

// The actual depth buffer removes the rays where a palace, canopy or moving body blocks the sky.
const atmosphere = `
  uniform vec3 source;
  uniform vec2 pixel;
  uniform sampler2D frame, depth;
  varying vec2 st;
  flat varying float halo;
  void main() {
    vec2 delta=source.xy-st;
    vec2 optical=delta*vec2(pixel.y/pixel.x,1.);
    float r=length(optical);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    float scattering=0.;
    float total=0.;
    for(int i=0;i<32;i++){
      float u=(float(i)+jitter)/32.;
      vec2 sampleAt=st+delta*(u*.93);
      float weight=1.-u*.8;
      total+=weight;
      float visibility=smoothstep(.99956,.999998,textureLod(depth,sampleAt,0.).r);
      if(visibility==0.)continue;
      vec3 hdr=textureLod(frame,sampleAt,0.).rgb;
      float sunlight=smoothstep(.16,1.56,dot(hdr,vec3(.35,.58,.07)));
      float opacity=visibility*(.12+.88*sunlight);
      scattering+=opacity*weight;
    }
    float rays=scattering/total;
    float intensity=source.z*(.64*pow(max(0.,rays),1.45)*exp(-3.55*r)+.23*halo*exp(-9.*r));
    float streak=exp(-abs(optical.y)*221.)*exp(-abs(optical.x)*5.5)*.16*halo;
    gl_FragColor=vec4(vec3(1.1,.63,.235)*(intensity+streak),1.);
  }
`

const develop = `
  uniform sampler2D frame, highlights, depth, rays;
  uniform mat4 reprojection;
  uniform float shutter;
  uniform int inspection;
  uniform float focalDistance;
  uniform float aperture, portrait, grad;
  uniform mat4 inverseProjection;
  uniform vec2 pixel;
  varying vec2 st;

  // The display cameras are perspective lenses, including the off-centre portrait crop.
  float cameraZ(vec2 uv) {
    float z=texture2D(depth,uv).r*2.-1.;
    return inverseProjection[3].z/(inverseProjection[2].w*z+inverseProjection[3].w);
  }
  vec3 unproject(vec2 uv) {
    vec2 slope=vec2(inverseProjection[0].x,inverseProjection[1].y)*(2.*uv-1.)+inverseProjection[3].xy;
    float z=cameraZ(uv);
    return vec3(-z*slope,z);
  }
  float shade(vec3 p) {
    vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
    if (p.z < -180. || p.z > -.005) return 1.;
    // Keep the shadow radius in proportion to the visible surface, including with a long lens.
    float footprint=-2.*p.z*inverseProjection[1][1]*pixel.y;
    float radius=clamp(28.*footprint,.018,1.26);
    // Rotate the sample pattern so that a thin occluder cannot cast parallel copies of itself.
    float angle=6.2831853*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    vec2 axis=vec2(cos(angle),sin(angle));
    float weight=0.;
    mat2 shift=mat2(-.737,.675,-.675,-.737);
    for(int j=0;j<12;j++){
      float scale=1.6+float(j)*1.37;
      vec3 offset=unproject(st+axis*pixel*scale)-p;
      float len=length(offset);
      float occ=dot(normal,offset)/max(.000001,len)-.085;
      weight+=clamp(occ,0.,1.)*(1.-smoothstep(.04,1.,len/radius));
      axis=shift*axis;
    }
    return clamp(1.-weight*.237,.5,1.);
  }
  vec3 bloom(float level) {
    vec2 d=pixel*exp2(level)*mix(1.64,1.21,portrait);
    vec2 h=vec2(d.x,0.),v=vec2(0.,d.y);
    return (textureLod(highlights,st+h,level).rgb + textureLod(highlights,st-h,level).rgb +
             textureLod(highlights,st+v,level).rgb + textureLod(highlights,st-v,level).rgb)*.25;
  }
  // Re-project the same surface through the previous camera. Occlusion rejects
  // samples across depth edges, and nearby held objects stay in focus.
  vec3 lens(vec3 p) {
    vec3 color=texture2D(frame,st).rgb;
    vec4 prev=reprojection*vec4(p,1.);
    float distance=-p.z;
    float protect=smoothstep(focalDistance*.78,focalDistance*1.55,distance);
    vec2 movement=(prev.xy/max(.001,prev.w)*.5+.5-st)*shutter*protect;
    movement*=min(1.,.015/max(length(movement),.00001));
    float blur=aperture*smoothstep(focalDistance*2.,focalDistance*14.,distance);
    if(portrait>.5){
      // Focus behind the fingers, on the eyes. Keep the moon legible.
      blur=aperture*smoothstep(1.075,1.84,distance/focalDistance);
      if(distance>180.)blur=aperture*.073;
      if(blur>1.3){
        vec3 bokeh=color;
        float area=1.;
        vec2 ray=vec2(1.,0.);
        for(int j=0;j<15;j++){
          vec2 at=st+ray*pixel*blur*sqrt((float(j)+.5)/15.);
          float z=-cameraZ(at);
          float w=smoothstep(.78,.964,z/distance);
          bokeh+=texture2D(frame,at).rgb*w;
          area+=w;
          ray=mat2(-.73737,.67549,-.67549,-.73737)*ray;
        }
        return bokeh/area;
      }
    }
    if (dot(movement/pixel,movement/pixel)<1.2 && blur<.25) return color;
    float weight=1.;
    vec2 axis=vec2(.9,.0);
    for(int i=0;i<7;i++){
      float delta=(float(i)/6.-.5);
      vec2 next=st+delta*movement+axis*blur*pixel;
      float z=-cameraZ(next);
      float w=1.-smoothstep(.06,.32,abs(z-distance)/max(z,distance));
      color+=texture2D(frame,next).rgb*w;
      weight+=w;
      axis=mat2(.623,.782,-.782,.623)*axis;
    }
    return color/weight;
  }
  void main(){
    vec3 position=unproject(st);
    vec3 light=lens(position);
    float occlusion=shade(position);
    if(inspection>0){
      // These are the same buffers and transforms used by the final view.
      vec3 study;
      if(inspection==1)study=vec3(1.-clamp(log(1.-position.z)/log(180.),0.,1.));
      else if(inspection==2)study=.5+.5*normalize(cross(dFdx(position),dFdy(position)));
      else if(inspection==3)study=vec3(max(0.,occlusion*2.-1.));
      else if(inspection==4)study=clamp(bloom(0.)*.41+bloom(2.)*.34+bloom(4.)*.25,0.,1.);
      else if(inspection==5){
        vec4 prev=reprojection*vec4(position,1.);
        vec2 v=(prev.xy/max(.001,prev.w)*.5+.5-st)*26.;
        study=vec3(.5+v,.5);
      }else study=pow(max(vec3(.001),texture2D(rays,st).rgb*2.),vec3(.62));
      gl_FragColor=vec4(study,1.);
      return;
    }
    light*=occlusion;
    // A longer lens keeps the glow around the metal close to the source.
    vec3 glare=.069*bloom(0.)+.073*bloom(1.6)+.066*bloom(3.3)+.056*bloom(5.);
    // Reduce distant lunar glare over an opaque foreground. Bright hot metal still blooms.
    float foreground=portrait*(1.-smoothstep(1.34,2.7,-position.z/focalDistance));
    float hot=smoothstep(.27,1.4,max(light.r,max(light.g,light.b)));
    light+=glare*mix(.82,.35,foreground*(1.-hot));
    vec3 scatter=texture2D(rays,st).rgb;
    light+=scatter*(.07+.93*smoothstep(3.,68.,-position.z));
    float brightness=dot(light,vec3(.213,.715,.072));
    light=mix(vec3(brightness),light,1.016+.017*portrait);
    light*=mix(vec3(.97,1.0,1.06),vec3(1.03,1.,.965),smoothstep(.02,.67,brightness));
    // A graduated filter holds detail in the lower silk while the moon stays bright.
    float shadeBelow=grad*(1.-smoothstep(.072,.382,st.y));
    light*=pow(1.-shadeBelow,1.99);
    light+=vec3(.010,.014,.022)*shadeBelow;
    float corner=length(st-.5);
    light*=1.-.28*smoothstep(.27,.76,corner);
    #ifdef JOURNEY
      // A soft shoulder in the warm light keeps detail in gilded ornament and wet foliage.
      float y=dot(light,vec3(.2126,.7152,.0722));
      float low=1.-smoothstep(.02,.37,y);
      light=mix(vec3(y),light,.899+.054*smoothstep(.12,1.,y));
      light*=mix(vec3(1.037,1.017,.987),vec3(.867,.946,1.032),low);
      light+=vec3(.0015,.003,.0041)*low;
      light*=1.-.154*smoothstep(.31,.748,corner);
    #endif
    gl_FragColor=vec4(max(light,.0),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
    gl_FragColor.rgb+=noise*.006;
  }
`

export function cameraPipeline(renderer: T.WebGLRenderer, deferred = false) {
  const queue = deferred ? renderer.getContext() : null
  // Read the limit before the shader queue fills. A later query can wait for the entire queue.
  renderer.capabilities.getMaxAnisotropy()
  async function prepare(scene: T.Scene, camera: T.Camera, stale: () => boolean, progress?: (part: number) => void) {
    if (stale()) return
    // Start the shader jobs before uploading the maps. A first encounter should not pay for either.
    const target = renderer.getRenderTarget()
    renderer.setRenderTarget(frame ?? null)
    const maps = new Set<T.Texture>()
    const collect = (value: unknown) => {
      if (value instanceof T.Texture && !value.isRenderTargetTexture && value.image?.width) maps.add(value)
    }
    const visible = new Set<T.Material>()
    scene.traverseVisible((object) => {
      const { material } = object as T.Mesh
      if (Array.isArray(material)) material.forEach((m) => visible.add(m))
      else if (material) visible.add(material)
    })
    let materials: Set<T.Material>
    try {
      materials = renderer.compile(scene, camera)
    } finally {
      renderer.setRenderTarget(target)
    }
    // Keep this load's programs. A reset replaces the renderer's material table during compilation.
    type Program = NonNullable<typeof renderer.info.programs>[number]
    const programs = new Set<Program>()
    for (const material of materials) {
      const { currentProgram, uniforms } = renderer.properties.get(material) as {
        currentProgram?: Program
        uniforms?: Record<string, T.IUniform>
      }
      if (currentProgram) programs.add(currentProgram)
      if (!visible.has(material)) continue
      for (const value of Object.values(material)) collect(value)
      // Shader hooks also supply skin, water and terrain maps.
      if (uniforms) for (const { value } of Object.values(uniforms)) collect(value)
    }
    const gl = renderer.getContext()
    const parallel = gl.getExtension('KHR_parallel_shader_compile')
    if (parallel) {
      const waiting = new Set(programs)
      while (waiting.size) {
        if (stale() || gl.isContextLost()) return
        for (const job of waiting)
          if (!job.program || gl.getProgramParameter(job.program, parallel.COMPLETION_STATUS_KHR)) waiting.delete(job)
        if (waiting.size) {
          progress?.(0.32 * (1 - waiting.size / programs.size))
          await new Promise((resolve) => setTimeout(resolve, 12))
        }
      }
    }
    progress?.(0.32)
    await yieldToBrowser()
    let start = performance.now()
    let done = 0
    // WebKit can stall when it looks up each shader input for the first time.
    // Resolve these bindings in the same short batches as the texture uploads.
    const jobs = [...programs, ...maps]
    for (const job of jobs) {
      if (stale()) return
      if (job instanceof T.Texture) renderer.initTexture(job)
      else if (job.program) job.getUniforms()
      done++
      if (performance.now() - start >= 8) {
        progress?.(0.32 + (0.62 * done) / jobs.length)
        await yieldToBrowser()
        start = performance.now()
      }
    }
    await yieldToBrowser()
    if (!stale() && frame && scene.userData.cinema && frame.width === 1) {
      // The title camera hides the guide. Upload the walking view before the player presses Begin.
      renderer.setRenderTarget(frame)
      try {
        renderer.render(scene, camera)
      } finally {
        renderer.setRenderTarget(target)
      }
      await yieldToBrowser()
    }
  }
  const frame = renderer.extensions.has('EXT_color_buffer_float')
    ? new T.WebGLRenderTarget(1, 1, {
        depthTexture: new T.DepthTexture(1, 1),
        type: T.HalfFloatType,
        samples: 4,
      })
    : null
  if (!frame)
    return Object.assign(
      (scene: T.Scene, camera: T.Camera, _elapsed = 0) => {
        renderer.render(scene, camera)
        queue?.flush()
      },
      {
        prepare,
        release() {},
      },
    )
  const highlights = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const rays = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })
  const previous = new T.Matrix4()
  const point = new T.Vector3()
  let previousScene: T.Scene | undefined
  let previousPortrait = false
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const uniforms = {
    rays: { value: null as T.Texture | null },
    inspection: { value: 0 },
    source: { value: new T.Vector3() },
    reprojection: { value: new T.Matrix4() },
    shutter: { value: 0 },
    focalDistance: { value: 6.5 },
    aperture: { value: 0 },
    portrait: { value: 0 },
    grad: { value: 0 },
    frame: { value: frame.texture },
    highlights: { value: highlights.texture },
    depth: { value: frame.depthTexture },
    pixel: { value: new T.Vector2() },
    inverseProjection: { value: new T.Matrix4() },
  }
  const pass = (fragmentShader: string, vertex = vertexShader) =>
    new FullScreenQuad(
      new T.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
      }),
    )
  const lights = pass(extract)
  const fog = pass(atmosphere, solarVertex)
  const final = pass(develop)
  const cinema = pass('#define JOURNEY\n' + develop)
  const present = (scene: T.Scene, camera: T.Camera, elapsed = 0) => {
    const { width: w, height: h } = renderer.domElement
    if (frame.width !== w || frame.height !== h) {
      // Very large drawing buffers already provide more samples than the logical viewport.
      frame.samples = devicePixelRatio >= 2 || w * h > 4200000 || renderer.getPixelRatio() < 1 ? 0 : 4
      frame.setSize(w, h)
      rays.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2))
      previousScene = undefined
      highlights.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2))
      uniforms.pixel.value.set(1 / w, 1 / h)
    }
    uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse)
    const dir: T.Vector3 | undefined = scene.userData.sunDirection
    const flags = scene.userData
    uniforms.inspection.value = flags.debug ?? 0
    const source = uniforms.source.value
    camera.updateMatrixWorld()
    if (dir) {
      point.copy(dir).multiplyScalar(200).add(camera.position).project(camera)
      source.set(
        0.5 + 0.5 * point.x,
        0.5 + 0.5 * point.y,
        point.z > 1 ? 0 : 1 - T.MathUtils.smoothstep(Math.max(Math.abs(point.x), Math.abs(point.y)), 0.76, 1.08),
      )
      source.z *= scene.userData.sunVisibility ?? 1
    } else source.set(0, 0, 0)
    uniforms.focalDistance.value = flags.focalDistance ?? 6.5
    uniforms.aperture.value = (flags.aperture ?? 0.52) * Math.min(1.6, h / 820)
    uniforms.portrait.value = flags.portrait ? 1 : 0
    uniforms.grad.value =
      flags.portrait && camera instanceof T.PerspectiveCamera && camera.view?.enabled
        ? 0.973 * (1 - T.MathUtils.smoothstep(w / h, 0.7, 1.28)) * T.MathUtils.smoothstep(camera.view.height, 0.58, 1)
        : 0
    uniforms.shutter.value =
      previousScene === scene && previousPortrait === !!flags.portrait && !reduced && elapsed > 0 && elapsed <= 0.065
        ? Math.min(0.85, 0.006 / elapsed)
        : 0
    uniforms.reprojection.value.multiplyMatrices(previous, camera.matrixWorld)
    previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    previousScene = scene
    previousPortrait = !!flags.portrait
    renderer.setRenderTarget(frame)
    drawPose(scene, () => renderer.render(scene, camera))
    // A deferred draw runs outside the refresh callback. Start the GPU while we prepare the lens passes.
    queue?.flush()
    renderer.setRenderTarget(highlights)
    lights.render(renderer)
    // A null texture binds Three's black pixel. Do not reuse the last sun when the camera turns.
    uniforms.rays.value = source.z >= 0.001 ? rays.texture : null
    if (uniforms.rays.value) {
      renderer.setRenderTarget(rays)
      fog.render(renderer)
    }
    renderer.setRenderTarget(null)
    if (flags.cinema) cinema.render(renderer)
    else final.render(renderer)
    queue?.flush()
  }
  return Object.assign(present, {
    prepare,
    release() {
      previousScene = undefined
      for (const target of [frame, highlights, rays]) target.setSize(1, 1)
    },
  })
}
