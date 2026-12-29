import { imageMap } from '../maps'
import * as T from 'three'
import { coastalLight, probeVertex, probeFragment, portraitShadow, heroShadow } from './skylight'
import { Reflector } from 'three/addons/objects/Reflector.js'
import panorama from '../landscape/flight-sky.webp'
import spectrum from '../landscape/swell.bin?url'
import { waves, mountainAt, radius, type Flight } from './flight'

// The position of the sun in the dome also drives the specular track on the water.
const sunVector = new T.Vector3(0.311, 0.218, -1).normalize()
const domeShader = `
  uniform sampler2D sky;
  uniform float storm;
  uniform vec3 sun;
  vec3 skyLight(vec3 d) {
    float yaw=atan(d.x,-d.z);
    float u=yaw/2.52+.5;
    float behind=smoothstep(.93,1.248,abs(yaw));
    float v=max(0., asin(d.y))*.89+.158;
    vec3 color=texture2D(sky,vec2(u,v)).rgb;
    // Fold the unlit cloud bank around the rear hemisphere without a second sun.
    vec3 clouds=texture2D(sky,vec2(.225+.203*sin(2.*yaw),v)).rgb;
    vec3 bank=texture2D(sky,vec2(.23+.19*cos(3.*yaw),v)).rgb;
    clouds=mix(clouds,bank,.52*(1.-smoothstep(.0,.43,abs(cos(2.*yaw)))));
    color=mix(color,clouds*vec3(.50,.72,.97),behind);
    color=mix(color,vec3(.065,.174,.346),smoothstep(.87,1.24,v));
    float disc=distance(d,sun);
    float luma=dot(color,vec3(.22,.71,.07));
    color*=.89 + 1.32*pow(luma,6.);
    color+=vec3(7.6,4.7,1.9)*exp(-disc*92.);
    color+=vec3(.53,.28,.11)*exp(-disc*11.);
    float cover=mix(texture2D(sky,vec2(u,.31+v*.77)).r,clouds.r,behind);
    vec3 grey=vec3(.129,.183,.246)+vec3(.39,.51,.57)*cover;
    grey*=.52+.48*(1.-smoothstep(.04,.56,v));
    float air=1.-smoothstep(-.05,.055,d.y);
    vec3 lowSky=mix(vec3(.21,.282,.403),vec3(.99,.584,.304),smoothstep(-.37,.95,dot(d,sun)));
    color=mix(color,lowSky,air*.54);
    grey=mix(grey,vec3(.185,.292,.368),1.-smoothstep(.0,.068,d.y));
    return mix(color,grey,storm*.992);
  }`
const skyView =
  domeShader +
  `
  varying vec3 ray;
  void main(){
    gl_FragColor=vec4(skyLight(normalize(ray)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

const interaction = `
  uniform vec4 pilot;
  uniform float emergence;
  vec3 waterMotion(vec3 point) {
    float aft=point.z - pilot.y;
    float side=abs(point.x-pilot.x+pilot.z*max(0.,aft));
    float wash=pilot.w*smoothstep(-2.,.35,aft)*(1.-smoothstep(5.,16.,aft));
    float wave=side-.46*max(0.,aft)-.4;
    float wake=wash*exp(-.76*wave*wave);
    float dist=length(point.xz-vec2(0.,-${mountainAt}.));
    float radial=dist-20.*emergence;
    float heave=sin(3.14159*emergence)*exp(-pow(abs(radial)*.19,2.));
    return vec3(wake*cos(wave*4.)*.22+heave*(.94+.62*cos(radial*1.85)),wake,heave);
  }
`
const seaVertex =
  interaction +
  probeVertex +
  `
  #include <common>
  #include <shadowmap_pars_vertex>
  uniform float t;
  uniform mat4 textureMatrix;
  varying vec4 mirror;
  varying vec3 p;
  varying vec2 slope;
  varying float crest;
  void swell(vec2 dir, float k, float amplitude) {
    float phase=k*dot(dir,p.xz)-sqrt(9.81*k)*t;
    float elevation=sin(phase)*amplitude;
    p.y+=elevation;
    slope-=dir*cos(phase)*(amplitude*k);
    crest+=k*elevation;
  }
  void main(){
    p=(modelMatrix*vec4(position,1.)).xyz;
    slope=vec2(0.);
    crest=0.;
    ${waves.map(([x, z, k, a]) => `swell(vec2(${x},${z}),${k},${a});`).join('\n    ')}
    p.y+=waterMotion(p).x;
    vec4 worldPosition=vec4(p,1.);
    vec3 transformedNormal=normalize(mat3(viewMatrix)*vec3(slope.x,1.,slope.y));
    #include <shadowmap_vertex>
    sampleCoast(p);
    mirror=textureMatrix*vec4(position.xy,p.y,1.);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`

const seaFragment =
  interaction +
  `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  uniform float t;
  uniform sampler2D tDiffuse, waves, land, floorRock;
  ${domeShader}
  ${probeFragment}
  varying vec4 mirror;
  varying vec3 p;
  varying vec2 slope;
  varying float crest;

  // Area change in a beam refracted through adjacent wave normals.
  float area(vec2 q) {
    vec2 u=dFdx(q),v=dFdy(q);
    return abs(u.x*v.y-u.y*v.x);
  }

  void main(){
    vec3 eye=normalize(cameraPosition-p);
    float z=distance(cameraPosition,p);
    vec2 uv=p.xz;
    vec4 a=texture2D(waves,uv*.051 - t*vec2(.012,.027))-.5;
    vec4 b=texture2D(waves,mat2(.82,.57,-.57,.82)*uv*.087 + t*vec2(.016,-.037))-.5;
    vec4 c=texture2D(waves,uv*.257 + t*vec2(.015,-.062))-.5;
    vec4 s=texture2D(waves,uv*.643 + t*vec2(.06,-.09))-.5;
    vec2 ripple=a.xy*.31+b.yx*.265+c.xy*.143+s.xy*.067;
    vec3 motion=waterMotion(p);
    vec2 response=vec2(motion.x-waterMotion(p+vec3(.04,0.,0.)).x, motion.x-waterMotion(p+vec3(0.,0.,.04)).x)*25.;
    ripple*=1.+storm*.8;
    vec3 normal=normalize(vec3(slope.x+ripple.x+response.x,1.,slope.y+ripple.y+response.y));
    float shadow=localShadow(getShadowMask())*(1.-storm*.962);
    float ndv=max(dot(normal,eye),.0);
    float fresnel=.022+.978*pow(1.-ndv,5.);
    vec2 shoreUv=(vec2(p.x,-p.z)+vec2(96.,56.))/vec2(192.,1456.);
    vec2 shore=clamp(shoreUv+vec2(.0016,.00023)*(a.zw+b.zw+normal.xz),.0,1.);
    float contact=textureLod(land,shore,1.).r;
    float edge=textureLod(land,shore,3.).r;
    float shallow=textureLod(land,shore,5.).r;
    float bar=textureLod(land,shore,6.).r;
    float turbidity=smoothstep(.00,.43,bar+.09*a.w);
    float visibility=1.-smoothstep(.83,.996,max(abs(shoreUv.x-.5),abs(shoreUv.y-.5))*2.);
    contact*=visibility;
    edge*=visibility;
    shallow*=visibility;
    float pale=smoothstep(.04,.5,shallow*.9+edge*.48+a.w*.13);
    float backlight=pow(max(.0,dot(-eye,sun)),4.);
    float light=.253+max(dot(sun,normal),.0)*.73;
    // Follow a refracted eye ray down the submerged slope of the rock shelf.
    vec3 ray=refract(-eye,normal,.7502);
    float depth=max(.12,p.y+.56+12.*pow(1.-turbidity*visibility,2.));
    vec2 probe=ray.xz*depth/max(.28,-ray.y);
    vec2 location=shoreUv+probe*vec2(1./192.,-1./1456.);
    float reef=textureLod(land,location,4.).r*visibility;
    float bank=textureLod(land,location,6.).r*visibility;
    float shelf=smoothstep(.02,.615,.59*reef+.85*bank);
    float column=max(.10,p.y+.45+12.*pow(1.-shelf,2.));
    vec2 bottom=uv+ray.xz*column/max(.28,-ray.y);
    vec3 stone=texture2D(floorRock,bottom*.224).rgb;
    float sand=texture2D(floorRock,mat2(.106,.048,-.048,.106)*bottom).r;
    float grain=smoothstep(.031,.131,.6*stone.r+.4*sand);
    vec3 bed=mix(stone*1.72,vec3(.56,.505,.342),grain);
    vec3 transmitted=refract(-sun,normalize(vec3(slope.x,1.,slope.y)),.7502);
    vec2 spot=uv+transmitted.xz*min(2.8,column)/max(.28,-transmitted.y);
    float focus=clamp(area(uv)/max(.000001,area(spot)),.51,1.97);
    vec3 attenuation=exp(-vec3(.575,.239,.187)*column*(1./max(.4,-ray.y)+.91));
    vec3 albedo=mix(vec3(.003,.049,.067),vec3(.008,.119,.129),clamp(.19+crest*.79+a.w*.13+turbidity*.76*visibility,0.,1.));
    albedo*=light+.29;
    albedo+=bounceLight*attenuation*bed*(.419+.91*focus*shadow);
    albedo+=vec3(.076,.281,.230)*max(0.,crest)*backlight*.53;
    vec2 hit=mirror.xy/mirror.w;
    vec2 displacement=normal.xz*vec2(.041,.056)*min(1.,45./z);
    vec2 frame=min(hit,1.-hit);
    float guard=smoothstep(.001,.046,min(frame.x,frame.y));
    vec2 projected=clamp(hit+guard*displacement,.001,.999);
    float roughness=.031+.036*storm+.024*clamp(length(fwidth(normal))*4.,0.,1.);
    float blur=clamp(.46+roughness*15.+.71*smoothstep(18.,112.,z),0.,2.65);
    vec3 reflected=textureLod(tDiffuse,projected,blur).rgb;
    if(guard<1.)reflected=mix(skyLight(reflect(-eye,normal)),reflected,guard);
    vec3 result=mix(albedo,min(reflected,vec3(2.6)),min(.964,.104+fresnel*.862));

    vec3 halfway=normalize(sun+eye);
    float facing=clamp(dot(normal,halfway),0.,1.);
    // A distribution of small wave slopes broadens the sun as the wind picks up.
    float variance=roughness*roughness;
    float denom=facing*facing*(variance-1.)+1.;
    float ggx=variance/(3.141593*denom*denom);
    float reflectivity=.022+.978*pow(1.-clamp(dot(eye,halfway),0.,1.),5.);
    float nl=max(dot(sun,normal),0.);
    float lobe=min(27.,ggx*reflectivity*nl/max(.04,4.*ndv*nl+2.*roughness*(ndv+nl)));
    result*=mix(vec3(.48,.65,.78),vec3(1.),shadow)*(.57+.43*coast.a);
    result+=bounceLight*vec3(.22,.148,.08)*coast.g*(1.-storm*.73);
    result+=vec3(1.,.659,.31)*shadow*lobe*(.46+.63*backlight);
    float rip=sin(edge*32. + a.w*1.7 - t*2.);
    float breaking=smoothstep(.025,.6,edge)*(.44+.115*rip)+contact*.19;
    float froth=breaking + .07*pale + a.w*.64 + b.w*.58 + c.w*.56 + s.w*.68;
    float foam=smoothstep(.24,.82,froth)*smoothstep(0.,.21,edge+shallow*.18);
    foam*=.71+.31*smoothstep(.08,.44,a.z+b.w+c.x);
    foam=max(foam,smoothstep(.39,.59,crest+a.z*.46+b.z*.18)*.94);
    foam=max(foam,smoothstep(.16,.94,(motion.y*1.04+motion.z)*(1.+a.w*2.+b.z+s.x)));
    foam=max(foam,emergence*smoothstep(0.,.57,a.w+b.w+.35)*(1.-smoothstep(11.,18.,length(vec2(p.x,p.z+${mountainAt}.)))));
    result=mix(result,vec3(.81,.88,.89)*(.47+light*.42+a.w*.31)*(.57+.43*shadow),foam);
    result=mix(result,result*vec3(.52,.708,.843)+vec3(.005,.015,.032),storm);
    float rain=smoothstep(.42,.475,s.z+c.z*.24);
    result+=vec3(.55,.65,.7)*rain*storm;
    float mist=1.-exp(-.000005*z*z);
    result=mix(result,vec3(.47,.474,.48)+vec3(.24,.115,.023)*backlight,mist);
    result=mix(result,vec3(.17,.237,.31),storm*smoothstep(117.,330.,z));
    vec3 horizon=skyLight(normalize(vec3(-eye.x,0.,-eye.z)));
    result=mix(result,mix(horizon,vec3(.188,.29,.366),storm),smoothstep(162.,353.,z));
    gl_FragColor=vec4(result,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

// Approximate the glowing ring with samples on its actual circumference. The sea reflects the same ring below it.
const wheelLight = `
  uniform vec4 gate;
  varying vec2 wheel;
  void gateLight(vec3 p,vec3 n) {
    wheel=vec2(0.);
    if(gate.w<=.001||abs(gate.z-p.z)>13.)return;
    for(int i=0;i<8;i++){
      float a=(float(i)+.5)*.7853981634;
      vec3 source=gate.xyz+vec3(cos(a),sin(a),0.)*${radius};
      vec3 d=source-p;
      float r=inversesqrt(dot(d,d)+.346);
      wheel.x+=max(0.,dot(n,d))*r*r*r;
      d.y=-source.y-p.y;
      float b=inversesqrt(dot(d,d)+.586);
      float f=.022+.978*pow(1.-clamp(abs(d.y)*b,0.,1.),5.);
      wheel.y+=max(0.,dot(n,d))*b*b*b*(.056+f)*coast.r;
    }
    wheel*=gate.w*2.14*(1.-smoothstep(8.,13.,abs(gate.z-p.z)));
  }
`

const weather = `
  uniform vec4 gate;
  varying vec2 wheel;
  uniform vec2 climate;
  uniform sampler2D sprayField;
  // Intersect the reflected view ray with the same luminous circle that the player crosses.
  vec3 wheelReflection(vec3 point,vec3 direction,float roughness) {
    if(gate.w<=.001||abs(direction.z)<.015)return vec3(0.);
    float reach=(gate.z-point.z)/direction.z;
    if(reach<=.0||reach>15.)return vec3(0.);
    float offset=length(point.xy+direction.xy*reach-gate.xy)-${radius};
    float width=.107+roughness*roughness*reach;
    float visibility=1.-smoothstep(9.,15.,reach);
    return vec3(4.6,1.72,.271)*gate.w*visibility*exp(-offset*offset/(width*width))*(.107/width);
  }
`

// The waterline follows the same frequencies and phase as the flight simulation.
const wetStone = `
  float tide=0.;
  ${waves.map(([x, z, k, a]) => `tide+=${a}*sin(${k}*dot(coastPoint.xz,vec2(${x},${z}))-sqrt(9.81*${k})*climate.x);`).join('\n  ')}
  vec2 rockUv=vec2(coastPoint.x+.741*coastPoint.z,coastPoint.y);
  vec2 streak=texture2D(sprayField,rockUv*vec2(.087,.012)).rg;
  float waterline=coastPoint.y-tide+.29*(streak.x-.5);
  float wash=1.-smoothstep(.12,1.09+.77*streak.y,waterline);
  float skyReach=clamp(.48+inverseTransformDirection(normal,viewMatrix).y,0.,1.)*coast.a;
  float shower=storm*(.15+.54*skyReach+.39*streak.x);
  float wet=clamp(max(shower,wash),0.,1.)*(1.-metalnessFactor);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.39,.495,.48),wet);
  roughnessFactor=mix(roughnessFactor,max(.147,roughnessFactor*.294),wet);
  normal=normalize(mix(normal,nonPerturbedNormal,wet*.24));
`

const wetActor = `
  float waterFilm=climate.y*(1.-metalnessFactor);
  roughnessFactor=mix(roughnessFactor,max(.16,roughnessFactor*.46),waterFilm);
  diffuseColor.rgb*=1.-.126*waterFilm;
`

export async function horizon(scene: T.Scene) {
  const [skyTexture, slopes] = await Promise.all([
    imageMap(panorama),
    fetch(spectrum).then((response) => response.arrayBuffer()),
  ])
  skyTexture.colorSpace = T.SRGBColorSpace
  const waves = new T.DataTexture(new Uint8Array(slopes), 512, 512, T.RGBAFormat)
  waves.wrapS = waves.wrapT = T.RepeatWrapping
  waves.minFilter = T.LinearMipmapLinearFilter
  waves.magFilter = T.LinearFilter
  waves.generateMipmaps = true
  waves.anisotropy = 4
  waves.needsUpdate = true
  scene.userData.sunDirection = sunVector
  const sun = new T.DirectionalLight(0xffdfa9, 3.15)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.041
  sun.shadow.bias = -0.00025
  Object.assign(sun.shadow.camera, { left: -47, right: 47, top: 41, bottom: -41, near: 2, far: 241 })
  sun.shadow.camera.updateProjectionMatrix()
  const skyFill = new T.HemisphereLight(0xcfeaff, 0x29343e, 0.8)
  scene.add(sun, sun.target, skyFill)
  scene.fog = new T.FogExp2(0xc6b3a3, 0.00432)

  const storm = { value: 0 }
  const sky = new T.Mesh(
    new T.SphereGeometry(1420, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sky: { value: skyTexture }, sun: { value: sunVector }, storm },
      vertexShader: `varying vec3 ray;void main(){ray=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
      fragmentShader: skyView,
    }),
  )
  sky.frustumCulled = false
  sky.renderOrder = 100
  scene.add(sky)

  // Concentrate the displaced grid near the player, where individual waves are visible.
  const grid = new T.RingGeometry(0.0007, 1, 222, 172)
  const verts = grid.getAttribute('position')
  for (let i = 0; i < verts.count; i++) {
    const x = verts.getX(i),
      y = verts.getY(i)
    const f = Math.hypot(x, y)
    const scale = 26 + 70 * f + 422 * f ** 5
    verts.setXYZ(i, x * scale, y * scale, 0)
  }
  const lighting = coastalLight(scene, sunVector)
  const close = heroShadow(scene, sunVector)
  const ocean = new Reflector(grid, {
    textureWidth: 864,
    textureHeight: 512,
    multisample: 0,
    clipBias: 0.001,
    shader: {
      uniforms: {
        tDiffuse: { value: null },
        color: { value: null },
        textureMatrix: { value: null },
        land: { value: null },
        waves: { value: null },
        t: { value: 0 },
        sun: { value: sunVector },
      },
      vertexShader: seaVertex,
      fragmentShader: seaFragment,
    },
  })
  ocean.rotation.x = -Math.PI / 2
  ocean.frustumCulled = false
  const mat = ocean.material as T.ShaderMaterial
  mat.lights = true
  ocean.receiveShadow = true
  Object.assign(mat.uniforms, T.UniformsUtils.clone(T.UniformsLib.lights), {
    ...lighting.uniforms,
    sky: { value: skyTexture },
    storm,
    pilot: { value: new T.Vector4() },
    emergence: { value: 0 },
  })
  mat.uniforms.land.value = lighting.land.texture
  mat.uniforms.waves.value = waves
  ocean.renderOrder = -10
  const mirror = ocean.getRenderTarget()
  mirror.texture.generateMipmaps = true
  mirror.texture.minFilter = T.LinearMipmapLinearFilter
  // Wave peaks can reflect points beyond the frame. Capture a wider image to keep those points in the mirror.
  const wide = new T.PerspectiveCamera()
  const reflect = ocean.onBeforeRender
  let baked = false
  ocean.onBeforeRender = function (...args) {
    if (!baked) {
      baked = true
      lighting.bake(args[0])
    }
    // The chase shot and a reverse view use the same mesh and displaced reflection.
    this.position.set(args[2].position.x, 0, args[2].position.z)
    this.updateMatrixWorld()
    const { width, height } = args[0].domElement
    const fraction = Math.min(0.76, 1520 / Math.max(width, height))
    mirror.setSize(Math.max(1, Math.round(width * fraction)), Math.max(1, Math.round(height * fraction)))
    close.draw(args[0], climate.x)
    const camera = args[2]
    if (camera instanceof T.PerspectiveCamera) {
      wide.copy(camera, false)
      wide.projectionMatrix.elements[0] *= 0.84
      wide.projectionMatrix.elements[5] *= 0.81
      wide.projectionMatrixInverse.copy(wide.projectionMatrix).invert()
      args[2] = wide
    }
    reflect.apply(this, args)
  }
  scene.add(ocean)
  const gate = new T.Vector4()
  const climate = new T.Vector2()
  const atmosphere = { gate: { value: gate }, climate: { value: climate }, sprayField: { value: waves } }

  const directional = T.ShaderChunk.lights_fragment_begin.replace(
    /getShadow\( directionalShadowMap[^)]+\)/,
    'localShadow($&)',
  )
  return {
    gate,
    restoreGraphics() {
      baked = false
      close.restoreGraphics()
    },
    atmosphere(hero: T.Group, basalt: T.Texture) {
      mat.uniforms.floorRock = { value: basalt }
      close.follow(hero)
      // Bind each material once, even when several parts share it.
      const materials = new Map<T.MeshStandardMaterial, 'sky' | 'hero' | 'stone'>()
      scene.traverse((node) => {
        if (node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial) {
          if (node.castShadow && node.material.map && !node.material.alphaTest) node.layers.enable(5)
          materials.set(node.material, node.layers.isEnabled(3) || node.layers.isEnabled(4) ? 'stone' : 'sky')
        }
      })
      hero.traverse((node) => {
        if (node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial) {
          materials.set(node.material, 'hero')
        }
      })
      for (const [mat, kind] of materials) {
        const hook = mat.onBeforeCompile
        const actor = kind === 'hero'
        const key = mat.customProgramCacheKey() + '-aerial-' + kind
        mat.customProgramCacheKey = () => key
        mat.onBeforeCompile = (shader, renderer) => {
          hook.call(mat, shader, renderer)
          Object.assign(shader.uniforms, lighting.uniforms, atmosphere)
          if (actor) Object.assign(shader.uniforms, close.uniforms)
          shader.vertexShader =
            probeVertex +
            wheelLight +
            shader.vertexShader.replace(
              '#include <project_vertex>',
              `
            #include <project_vertex>
            vec4 probePos=vec4(transformed,1.);
            #ifdef USE_INSTANCING
              probePos=instanceMatrix*probePos;
            #endif
            sampleCoast((modelMatrix*probePos).xyz);
            gateLight(coastPoint,normalize(transformedNormal*mat3(viewMatrix)));
          `,
            )
          shader.uniforms.sky = { value: skyTexture }
          shader.uniforms.storm = storm
          shader.uniforms.sun = { value: sunVector }
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <shadowmap_pars_fragment>',
              '#include <shadowmap_pars_fragment>\n' + probeFragment + weather + (actor ? portraitShadow : ''),
            )
            .replace(
              '#include <lights_physical_fragment>',
              `
              { ${kind === 'stone' ? wetStone : actor ? wetActor : ''} }
              #include <lights_physical_fragment>
            `,
            )
            .replace(
              '#include <lights_fragment_begin>',
              actor ? directional.replace('localShadow(', 'heroAccess()*localShadow(') : directional,
            )
            .replace(
              '#include <lights_fragment_end>',
              `
              vec3 outward=inverseTransformDirection(normal,viewMatrix);
              float openness=clamp(coast.a,.0,1.);
              float skyWeight=.294+.706*openness;
              irradiance*=skyWeight;
              iblIrradiance*=skyWeight;
              vec3 cloudy=vec3(.53,.73,.91)*dot(radiance,vec3(.25,.62,.13));
              radiance=mix(radiance,cloudy,storm*.74)*(.44+.56*openness);
              radiance+=wheelReflection(coastPoint,reflect(normalize(coastPoint-cameraPosition),outward),material.roughness);
              float spill=clamp(.5-.50*outward.y,0.,1.);
              vec3 water=vec3(.178,.915,1.146)*coast.r*(.18+spill);
              float glint=max(0.,dot(outward,vec3(sun.x,-sun.y,sun.z)));
              water+=vec3(1.,.648,.301)*coast.r*glint*1.38*(1.-storm);
              vec3 cliff=vec3(1.,.68,.42)*coast.g*(4.25+spill);
              irradiance+=bounceLight*(water+cliff)*(1.-.53*storm);
              irradiance+=vec3(1.,.346,.071)*(wheel.x+bounceLight*wheel.y);
              #include <lights_fragment_end>
            `,
            )
            .replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + domeShader)
            .replace(
              '#include <fog_fragment>',
              `
              vec3 lineOfSight=inverseTransformDirection(-vViewPosition,viewMatrix);
              float farMist=smoothstep(148.,372.,vFogDepth);
              float spray=1.-exp(-.0028*max(.0,vFogDepth-15.));
              float dusk=pow(max(.0,dot(lineOfSight,sun)),5.);
              vec3 mistColor=mix(vec3(.20,.287,.326)+vec3(.45,.205,.064)*dusk,vec3(.195,.29,.368),storm);
              spray=mix(spray,1.-exp(-.0092*max(.0,vFogDepth-5.)),storm);
              gl_FragColor.rgb=mix(gl_FragColor.rgb,mistColor,spray);
              gl_FragColor.rgb=mix(gl_FragColor.rgb,skyLight(lineOfSight),farMist);
          `,
            )
        }
      }
    },
    update(t: number, camera: T.Camera, f: Flight) {
      const exposure = Math.max(f.storm, f.skim)
      const wet = T.MathUtils.damp(climate.y, exposure, exposure > climate.y ? 3.4 : 0.3, Math.max(0, t - climate.x))
      climate.set(t, wet)
      storm.value = f.storm
      sun.intensity = 3.15 * (1 - 0.9 * f.storm)
      skyFill.intensity = 0.8 + 0.25 * f.storm
      skyFill.color.setRGB(0.56 - 0.21 * f.storm, 0.78 - 0.18 * f.storm, 1)
      scene.environmentIntensity = 0.496 - 0.229 * f.storm
      mat.uniforms.pilot.value.set(f.x, -f.distance, f.vx / Math.max(6, f.speed), f.skim)
      mat.uniforms.emergence.value = f.rise
      mat.uniforms.t.value = t
      sky.position.copy(camera.position)
      sun.target.position.set(0, 4, camera.position.z - 23)
      sun.position.copy(sun.target.position).addScaledVector(sunVector, 142)
    },
    dispose() {
      ocean.dispose()
      lighting.dispose()
      close.dispose()
      waves.dispose()
      skyTexture.dispose()
    },
  }
}
