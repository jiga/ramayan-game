import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { vec } from './art'
import { surges, type WaterField } from './hydro'
import { seaLevel } from './physics'
import type { Surfaces } from './surfaces'

export const moonDirection = vec(-0.50665, 0.03482, 0.86097).normalize()
// The sea and sky share one horizon in every direction.
const marineAir = `
  vec3 horizonColor(vec3 ray, vec3 sun){
    vec2 strip=ray.xz/max(.0001,length(ray.xz));
    float light=dot(strip,normalize(sun.xz));
    float daylight=smoothstep(-.59,.94,light);
    vec3 haze=mix(vec3(.024,.044,.082),vec3(.27,.057,.025),daylight);
    haze+=vec3(1.86,.84,.22)*pow(max(0.,light),26.);
    haze+=vec3(.066,.044,.021)*pow(max(0.,dot(strip,normalize(moonDir.xz))),19.);
    return haze;
  }
`
const skyFragment = `
  varying vec3 ray;
  uniform sampler2D sky, moon, cloudMap, streaks;
  uniform vec3 moonDir;

  uniform float sunX, span, clock;
  uniform highp sampler3D vapour;
  ${marineAir}
  float weather(vec3 p) {
    return .46*textureLod(vapour,p,0.).r+.26*textureLod(vapour,p.yzx*1.93,0.).r
      +.15*textureLod(vapour,p.zxy*4.21,0.).r+.085*textureLod(vapour,p*8.16,0.).r
      +.045*textureLod(vapour,p*17.54,0.).r;
  }
  void main(){
    vec3 unit=normalize(ray);
    vec3 sun=normalize(vec3(sunX,.148,-1.));
    vec3 night=normalize(moonDir);
    float facing=dot(unit,night);
    vec3 skyLight=vec3(0.);
    // Below the horizon or behind opaque night cloud, the sunset has zero weight.
    if(unit.y>-.003 && facing<.58) {
      float elevation=asin(clamp(unit.y,-1.,1.));
      if(elevation<.469){
        float azimuth=atan(unit.x,-unit.z);
        float y=tan(elevation)*sqrt(1.+sunX*sunX);
        float u=.70066+(azimuth-atan(sunX))/span;
        vec2 projected=vec2(clamp(u,.001,.999),.43835+y*1.055);
        vec3 evening=texture2D(sky,projected).rgb;
        // Keep one sunset. The sky to the south uses only the unlit bank of cloud.
        float inFrame=smoothstep(.013,.11,u)*(1.-smoothstep(.931,.998,u));
        float warm=smoothstep(-.7,.78,dot(sun,unit));
        vec2 south=vec2(.253+.19*sin(azimuth*2.29),.449+y*1.047);
        vec3 sidelight=texture2D(sky,south).rgb*mix(vec3(.064,.15,.34),vec3(.55,.45,.48),warm);
        skyLight=mix(sidelight,evening,inFrame);
        float d=distance(unit,sun);
        skyLight*=1.16+1.28*pow(skyLight.r,6.);
        skyLight+=vec3(5.73,3.36,.83)*exp(-d*98.);
      }
      if (elevation>.28) {
        vec3 p=vec3(unit.xz/max(unit.y,.2)*.087+vec2(.00046,-.00009)*clock,.08);
        float cloud=weather(p);
        float edge=max(.0,cloud-weather(p+vec3(.009,-.003,.005)));
        vec3 haze=mix(vec3(.029,.048,.091),vec3(.004,.007,.013),smoothstep(.29,.66,cloud));
        haze+=vec3(.29,.133,.049)*edge*edge*3.4;
        skyLight=mix(skyLight,haze,smoothstep(.286,.469,elevation));
        skyLight+=vec3(.025,.009,.006)*cloud*(1.-smoothstep(.43,.87,elevation));
      }
    }
    // Wind carries the high cloud layer across the whole hemisphere.
    if(unit.y>-.003 && facing>-.24) {
      vec3 right=normalize(cross(night,vec3(0.,1.,0.)));
      vec3 top=cross(right,night);
      vec2 plane=vec2(dot(unit,right),dot(unit,top))/max(.18,facing);
      // Tangent coordinates in apparent lunar radii. The same direction drives the reflection on the water.
      vec2 disk=plane/vec2(.00968,.00938);
      float radius=length(disk);
      float feather=clamp(fwidth(radius),.003,.16);
      vec2 drift=vec2(.009*sin(clock*.039),.005*sin(clock*.053))*smoothstep(1.04,1.91,radius);
      vec2 cloudPoint=disk;
      float below=max(0.,-disk.y-1.1);
      cloudPoint.y+=below-below/(1.+.46*below);
      vec2 uv=vec2(.33822,.5772)+cloudPoint*vec2(.1092,.2144)+drift;
      vec2 margin=min(uv,1.-uv);
      vec3 bank=texture2D(cloudMap,clamp(uv,.001,.999)).rgb;
      float cover=smoothstep(.0,.129,margin.x)*smoothstep(.0,.132,margin.y);
      vec3 eveningCloud=vec3(0.);
      if (cover<1.) {
        vec2 lateral=unit.xz/(.16+max(0.,unit.y))*.073+vec2(.00063,-.00017)*clock;
        vec3 coord=vec3(lateral,.124+.007*unit.y);
        float cloud=weather(coord);
        float rim=max(0.,cloud-weather(coord+vec3(.0025,.003,.004)));
        float air=exp(-max(unit.y,0.)*13.);
        vec3 skyBlue=mix(vec3(.0013,.004,.022),vec3(.028,.059,.125),air);
        vec3 rain=mix(vec3(.002,.003,.011),vec3(.008,.02,.045),air);
        eveningCloud=mix(skyBlue,rain,smoothstep(.395,.658,cloud));
        eveningCloud+=rim*rim*vec3(.156,.216,.38)*(.5+.7*air);
        float stars=textureLod(vapour,unit*6.75,0.).r;
        eveningCloud+=vec3(.34,.53,.94)*smoothstep(.882,1.,stars)*smoothstep(.025,.24,unit.y);
      }
      vec3 blue=bank*vec3(1.11,1.09,1.24)+vec3(.004,.006,.019);
      vec3 color=mix(eveningCloud,blue,cover);
      // Keep the narrow streaks of high cloud on the same bearing at every focal length.
      vec2 stratus=vec2(.251,.8178)+vec2(25.12,16.747)*plane+.64*drift;
      vec2 frame=min(stratus,1.-stratus);
      float fine=smoothstep(.0,.113,frame.x)*smoothstep(.0,.098,frame.y)*smoothstep(1.028,1.117,radius);
      vec3 cirrus=texture2D(streaks,clamp(stratus,.001,.999)).rgb;
      vec3 glint=cirrus*vec3(1.035,1.012,.87)+vec3(.006,.009,.018);
      color=mix(color,glint,.914*fine);
      // Sample the lunar albedo on a sphere. The Sun illuminates the visible hemisphere.
      if(radius<1.+feather){
        vec3 N=normalize(vec3(disk,sqrt(max(0.,1.-radius*radius))));
        vec3 L=vec3(dot(right,sun),dot(top,sun),-dot(night,sun));
        float incident=max(0.,dot(N,L));
        float powder=2.*incident/max(.001,incident+N.z);
        vec2 globe=.5+vec2(atan(N.x,max(.00001,N.z))*.15915494,asin(clamp(N.y,-1.,1.))*.31830989);
        vec3 albedo=texture2D(moon,globe).rgb;
        vec3 surface=pow(albedo,vec3(1.12))*vec3(4.40,3.04,1.48)*(.21+.79*min(1.28,powder));
        color=mix(surface,color,smoothstep(1.-feather,1.+feather,radius));
      }
      color+=vec3(.051,.023,.008)*exp(-max(0.,radius-1.)*6.8);
      color+=vec3(.012,.009,.021)*exp(-max(0.,radius-1.19)*1.94);
      float lowMist=exp(-max(0.,unit.y)*54.);
      color+=lowMist*vec3(.017,.017,.024)*(1.-cover);
      skyLight=mix(skyLight,color,smoothstep(-.24,.58,facing));
    }
    if(unit.y<.008)skyLight=mix(horizonColor(unit,sun),skyLight,smoothstep(-.003,.008,unit.y));
    gl_FragColor=vec4(skyLight,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

// Five dispersive gravity waves move the mesh. A directional spectrum adds capillary waves.
const seaVertex = `
  varying vec3 pos;
  varying vec2 slope;
  varying float compression;
  varying vec4 image;
  uniform mat4 textureMatrix;
  uniform float time;
  uniform vec4 rings[8];
  void surge(vec2 d, float scale, float h){
    float phase=dot(pos.xz,d)*scale - sqrt(9.81*scale)*time;
    pos.y += h*sin(phase);
    slope -= d*h*scale*cos(phase);
    compression += h*scale*sin(phase);
  }
  void main(){

    pos=(modelMatrix*vec4(position,1.)).xyz;
    slope=vec2(0.);
    compression=0.;
    ${surges}
    for(int i=0;i<8;i++){
      float age=time-rings[i].z;
      if(age<0.||age>3.)continue;
      vec2 delta=pos.xz-rings[i].xy;
      float front=length(delta)-6.5*age;
      float envelope=rings[i].w*.22*exp(-.86*front*front-1.18*age);
      pos.y+=envelope*cos(3.85*front);
      slope+=delta/(length(delta)+.001)*envelope*(3.85*sin(3.85*front)+1.72*front*cos(3.85*front));
      compression+=envelope*2.2;
    }
    // The reflection follows the actual displaced wave crest.
    image=textureMatrix*vec4(position.xy,pos.y-modelMatrix[3].y,1.);
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
  }`

const seaFragment = `
  varying vec3 pos;
  varying vec2 slope;
  varying float compression;
  varying vec4 image;
  uniform sampler2D tDiffuse, spectrum, shallows;
  uniform vec3 sun, moonDir;
  ${marineAir}
  uniform float time;
  void main(){
    vec3 viewDir=normalize(cameraPosition-pos);
    float range=length(cameraPosition-pos);
    vec2 p=pos.xz;
    vec4 a=texture2D(spectrum,p*.029-time*vec2(.005,.012))-.5;
    vec4 b=texture2D(spectrum,mat2(.59,.81,-.81,.59)*p*.076-time*vec2(.016,-.027))-.5;
    vec4 c=texture2D(spectrum,p*.213+time*vec2(.009,.035))-.5;
    vec4 d=texture2D(spectrum,p*.52+time*vec2(-.019,.065))-.5;
    vec2 ripple=slope+a.xy*.232+b.yx*.145+c.xy*.117+d.xy*.08;
    float micro=texture2D(spectrum,p*.34+vec2(.036,-.044)*time).r-.5;
    ripple+=vec2(.096*micro,.043*micro)*smoothstep(7.,50.,range);
    vec3 n=normalize(vec3(ripple.x,1.,ripple.y));
    float nv=clamp(dot(n,viewDir),0.,1.);
    float fresnel=.027+.973*pow(1.-nv,5.);
    vec2 warp=vec2(.145,.131)*ripple*min(1.,47./range);
    vec2 uv=image.xy/image.w;
    vec3 reflection=texture2D(tDiffuse,clamp(uv+warp,.001,.999)).rgb;
    vec2 shoreUv=clamp((vec2(pos.x,-pos.z)+vec2(64.,4.))/128.+.004*(a.ba+b.ab+ripple),0.,1.);
    float beach=textureLod(shallows,shoreUv,2.).r;
    float shallow=textureLod(shallows,shoreUv,4.).r;
    float retreat=.13*sin(beach*42.-time*2.1+c.a);
    float foam= .53*beach+.34*shallow + a.z*.34 + b.a*.48+c.a*.61 + d.z*.71 + compression;
    foam=smoothstep(.245,.89,foam+retreat)*smoothstep(.012,.28,shallow+beach)*(.62+a.a*.36+b.r*.33);
    foam=max(foam,smoothstep(.335,.61,compression+a.z*.39+b.a*.28+c.a*.18+d.z*.27));
    float night=smoothstep(-.05,.59,dot(-viewDir,moonDir));
    vec3 horizon=horizonColor(-viewDir,sun);
    vec3 sea=vec3(0.),blue=vec3(0.);
    if(night<1.){
      vec3 scatter=mix(vec3(.002,.017,.025),vec3(.016,.078,.074),min(.85,n.y*.29+compression*1.5+a.z*.16));
      sea=mix(scatter,reflection,clamp(.17+.73*fresnel,.08,.94));
      float spec=clamp(dot(n,normalize(sun+viewDir)),0.,1.);
      float glint=pow(spec,2400.)*15. + pow(spec,424.)*.38;
      float warmth=pow(max(0.,dot(-viewDir,sun)),14.);
      sea+=vec3(1.,.52,.142)*glint*(.27+.73*warmth);
      sea+=vec3(.071,.014,.004)*warmth;
      sea=mix(sea,vec3(.335,.251,.178)*(.81+c.r*.67),foam);
      sea=mix(sea,horizon,.69*smoothstep(52.,208.,range));
    }
    if(night>0.){
      vec3 lunar=normalize(moonDir+viewDir);
      float lightPath=pow(max(dot(-viewDir,moonDir),0.),44.);
      float crest=pow(max(dot(n,lunar),0.),612.)*4.5+pow(max(dot(n,lunar),0.),92.)*.33;
      blue=mix(vec3(.002,.009,.022),reflection*vec3(.265,.44,.68),.21+.51*fresnel);
      blue+=crest*vec3(1.0,.78,.42)*(.14+1.12*lightPath);
      blue+=foam*vec3(.078,.123,.151);
      vec3 fog=vec3(.046,.084,.154)+vec3(.054,.036,.021)*lightPath;
      blue=mix(blue,fog,1.-exp(-.0142*max(range-18.,0.)));
    }
    vec3 water=mix(sea,blue,night);
    water=mix(water,horizon,smoothstep(121.,211.,range));
    gl_FragColor=vec4(water,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

// The static coast casts a white silhouette at sea level. Wave samples turn it into moving foam.
function traceShore(renderer: T.WebGLRenderer, scene: T.Scene, target: T.WebGLRenderTarget) {
  const over = new T.OrthographicCamera(-64, 64, 64, -64, 1, 65.1)
  over.position.set(0, 60, -60)
  over.up.set(0, 0, -1)
  over.lookAt(0, 0, -60)
  over.layers.set(4)
  const white = new T.MeshBasicMaterial({ fog: false, side: T.DoubleSide })
  const previous = scene.overrideMaterial
  const shadow = renderer.shadowMap.autoUpdate
  const before = renderer.getRenderTarget()
  renderer.shadowMap.autoUpdate = false
  scene.overrideMaterial = white
  renderer.setRenderTarget(target)
  renderer.clear()
  renderer.render(scene, over)
  renderer.setRenderTarget(before)
  scene.overrideMaterial = previous
  renderer.shadowMap.autoUpdate = shadow
  white.dispose()
}

export function atmosphere(scene: T.Scene, surfaces: Surfaces, field: WaterField, vapour: T.Data3DTexture) {
  const sun = vec(0.356, 0.148, -1).normalize()
  const sky = new T.Mesh(
    new T.SphereGeometry(265, 48, 21),
    new T.ShaderMaterial({
      depthWrite: false,
      side: T.BackSide,
      uniforms: {
        vapour: { value: vapour },
        clock: { value: 0 },
        sky: { value: surfaces.sky },
        moon: { value: surfaces.moon },
        cloudMap: { value: surfaces.clouds },
        streaks: { value: surfaces.streaks },
        moonDir: { value: moonDirection },
        sunX: { value: 0.356 },
        span: { value: 1.778 },
      },
      vertexShader:
        'varying vec3 ray;void main(){ray=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww;}',
      fragmentShader: skyFragment,
    }),
  )
  sky.renderOrder = 100
  sky.frustumCulled = false
  const waves = new T.DataTexture(new Uint8Array(surfaces.slopes), 512, 512, T.RGBAFormat)
  waves.wrapS = waves.wrapT = T.RepeatWrapping
  waves.generateMipmaps = true
  waves.minFilter = T.LinearMipmapLinearFilter
  waves.magFilter = T.LinearFilter
  waves.anisotropy = 4
  waves.needsUpdate = true
  const grid = new T.PlaneGeometry(1, 1, 224, 212)
  const p = grid.getAttribute('position')
  // The bridge continues behind Rama. Spend most wave vertices near the deck.
  const distance = (t: number) => 22 * t + 63 * t ** 3 + 142 * t ** 7
  for (let i = 0; i < p.count; i++) p.setXYZ(i, distance(2 * p.getX(i)), distance(2 * p.getY(i)), 0)
  const shore = new T.WebGLRenderTarget(1024, 1024, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true })
  const sea = new Reflector(grid, {
    textureWidth: 1024,
    textureHeight: 576,
    multisample: 0,
    clipBias: 0.0003,
    shader: {
      uniforms: {
        shallows: { value: null },
        rings: { value: null },
        tDiffuse: { value: null },
        color: { value: null },
        textureMatrix: { value: null },
        spectrum: { value: null },
        sun: { value: sun },
        moonDir: sky.material.uniforms.moonDir,
        time: { value: 0 },
      },
      vertexShader: seaVertex,
      fragmentShader: seaFragment,
    },
  })
  const mat = sea.material as T.ShaderMaterial
  mat.uniforms.spectrum.value = waves
  mat.uniforms.shallows.value = shore.texture
  const reflect = sea.onBeforeRender
  let first = true
  sea.onBeforeRender = function (...args) {
    if (first) {
      first = false
      traceShore(args[0], scene, shore)
    } else if (scene.userData.reuse === 'sea') return
    sea.camera.layers.set(scene.userData.overBridge ? 7 : 0)
    reflect.apply(this, args)
  }
  mat.uniforms.rings.value = field.rings
  sea.position.y = seaLevel
  scene.userData.sunDirection = sun
  sea.rotation.x = -Math.PI / 2
  sea.frustumCulled = false
  sea.renderOrder = -8
  scene.add(sky, sea)
  return {
    restoreGraphics() {
      first = true
    },
    update(time: number) {
      mat.uniforms.time.value = time
      sky.material.uniforms.clock.value = time
    },
    dispose() {
      sea.dispose()
      waves.dispose()
      surfaces.sky.dispose()
      surfaces.moon.dispose()
      surfaces.clouds.dispose()
      surfaces.streaks.dispose()
      shore.dispose()
    },
  }
}
