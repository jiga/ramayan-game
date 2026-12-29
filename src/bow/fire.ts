import * as T from 'three'
import { glow, random, vec } from './art'

// One periodic density field feeds the molten crust, smoke and windblown flame.
export function sootField() {
  const rnd = random(1403)
  const volume = new Uint8Array(64 ** 3)
  for (let i = 0; i < volume.length; i++) volume[i] = Math.floor(rnd() * 256)
  const map = new T.Data3DTexture(volume, 64, 64, 64)
  map.wrapR = map.wrapS = map.wrapT = T.RepeatWrapping
  map.minFilter = map.magFilter = T.LinearFilter
  map.format = T.RedFormat
  map.needsUpdate = true
  return map
}
const turbulence = `
  uniform highp sampler3D density;
  uniform float t;
  float fbm(vec3 p){
    vec3 u=p/64.;
    return .52*textureLod(density,u,0.).r
      + .27*textureLod(density,u.zxy*2.12,0.).r
      + .14*textureLod(density,u.yzx*4.41,0.).r
      + .07*textureLod(density,u*9.23,0.).r;
  }`

const emberShader = `
  varying vec3 localP;
  ${turbulence}
  void main(){
    vec3 p=normalize(localP);
    // Broken basalt and glowing cracks rotate with the projectile. Heat moves below the solid crust.
    float grain=fbm(p*21.);
    vec3 warp=p+.105*vec3(fbm(p*5.2),fbm(p.yzx*4.8+.36),fbm(p.zxy*6.6));
    float seam=abs(fbm(warp*2.28+.39)-.49);
    float heat=fbm(warp*4.15+t*.31);
    float opening=1.-smoothstep(.007,.051,seam);
    float ignition=opening;
    if(seam<.173&&opening<.84){
      float scar=abs(fbm(warp*6.9+.18)-.46);
      float branch=(1.-smoothstep(.003,.026,scar))*(1.-smoothstep(.036,.173,seam));
      ignition=max(opening,.84*branch);
    }
    float hot=clamp(.25*grain+.57*heat+.48*ignition,0.,1.);
    vec3 normal=normalize(cross(dFdx(localP),dFdy(localP)));
    float edge=1.-clamp(dot(p,normal),0.,1.);
    vec3 stone=vec3(.069,.030,.017)*(.28+1.08*grain+.94*edge);
    vec3 lava=mix(vec3(1.45,.044,.004),vec3(9.7,2.75,.19),smoothstep(.36,.83,hot));
    float strength=ignition+.32*smoothstep(.58,.86,heat)+.086*exp(-seam*13.);
    vec3 energy=stone+lava*strength*strength;
    gl_FragColor=vec4(energy,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

// Integrate extinction and radiance in front-to-back order. The ray stops at the solid rock.
const flameShader = `
  varying vec3 localP, eye;
  uniform float lengthX, core;
  ${turbulence}
  void main(){
    vec3 dir=normalize(localP-eye);
    vec3 farSide=mix(vec3(-1.65,-2.1,-2.1),vec3(lengthX+1.4,2.1,2.1),step(vec3(0.),dir));
    vec3 distanceToEdge=(farSide-localP)/dir;
    float limit=min(min(distanceToEdge.x,distanceToEdge.y),distanceToEdge.z);
    float stepLength=max(.089,limit/35.);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 start=localP+dir*stepLength*jitter;
    float through=1.;
    vec3 light=vec3(0.);
    for (int i=0;i<35;i++){
      float walked=float(i)*stepLength;
      vec3 p=start+dir*walked;
      if (walked>limit || through<.019 || dot(p,p)<core) break;
      float x=clamp(p.x,0.,lengthX);
      float f=x/lengthX;
      if(f>=1.||(core<0.&&f>=.99)) continue;
      vec2 curl=.17*vec2(sin(.83*x-2.7*t)+.5*cos(2.13*x-4.35*t),cos(1.2*x-2.38*t))*smoothstep(0.,.45,f);
      float r=length(p-vec3(x,curl));
      if(r>1.84) continue;
      vec3 flow=p*vec3(.94,1.84,1.84)-vec3(3.35*t,0.,t*.27);
      float noise=fbm(flow+1.7);
      if(core<0.) {
        // Even the maximum noise value cannot give this sample any opacity.
        if(.85*noise+.36*(.24+1.06*f-r)+.4336<.25999)continue;
        float chaos=fbm(2.4*flow.yzx+t*.45);
        float width=.24+f*1.06+.26*chaos;
        float amount=smoothstep(.26,.86,noise*.85+.34*chaos+.36*(width-r))*(1.-smoothstep(.48,.99,f));
        if(amount<=0.) continue;
        float opacity=1.-exp(-amount*stepLength*.89);
        vec3 soot=vec3(.055,.038,.037)*(.78+noise+.41*chaos);
        soot+=vec3(1.36,.23,.015)*pow(max(0.,1.-f*3.),3.)*chaos;
        light+=through*opacity*soot;
        through*=1.-opacity;
        continue;
      }
      float border=r+.63*f - .4*(noise-.5);
      float alpha=clamp((1.25-border)+(noise-.5)*1.41+.17*f,0.,1.)*(1.-smoothstep(.74,1.,f));
      if(alpha<=0.) continue;
      if(core>0. && p.x<.14)alpha*=.34;
      vec3 color=vec3(.014,.011,.013)*(1.+noise*.91);
      float base=(1.06-.63*r-1.26*f)+.96*(noise-.5);
      float flame=0.;
      // The noise weights sum to one. Keep smoke below the lowest possible flame threshold.
      if(base+.65*.51>.24499){
        float chaos=fbm(2.4*flow.yzx+t*.45);
        float temp=clamp(base+.65*(chaos-.49),0.,1.);
        flame=smoothstep(.245,.626,temp);
        vec3 heat=mix(vec3(1.61,.026,.002),vec3(6.1,.73,.012),smoothstep(.32,.81,temp));
        heat+=vec3(8.,4.9,.47)*pow(temp,6.);
        color=mix(color,heat,flame*flame);
      }
      float opacity=1.-exp(-alpha*stepLength*mix(1.67,2.8,flame));
      light+=through*opacity*color;
      through*=1.-opacity;
    }
    if(through>.996) discard;
    gl_FragColor=vec4(light/(1.-through),1.-through);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

const shaft = vec(1, 0, 0)
const vertex = `
  varying vec3 localP,eye;
  void main(){
    localP=position;
    eye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`

export function plume(field: T.Data3DTexture, seed: number, length: number, kind: 'meteor' | 'smoke' | 'lamp') {
  const uniforms = {
    density: { value: field },
    t: { value: seed },
    lengthX: { value: length },
    core: { value: kind === 'meteor' ? 0.394 : kind === 'smoke' ? -1 : 0 },
  }
  const volume = new T.Mesh(
    new T.BoxGeometry(length + 3.05, 4.2, 4.2).translate(length / 2 - 0.125, 0, 0),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: flameShader,
      depthWrite: false,
      transparent: true,
    }),
  )
  volume.renderOrder = 1
  const rng = random(7109 + seed)
  const seeds = new Float32Array(3 * 109)
  for (let i = 0; i < seeds.length; i++) seeds[i] = rng()
  const flecks = new T.BufferGeometry()
  flecks.setAttribute('position', new T.BufferAttribute(seeds, 3))
  const sparks = new T.Points(
    flecks,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `
      uniform float t,lengthX;
      varying float heat;
      void main() {
        float life=fract(position.x+t*(.42+position.z*.44));
        float angle=position.y*6.283185;
        vec3 p=vec3(life*lengthX,(.67+life*position.z*1.12)*vec2(sin(angle),cos(angle)));
        p.y+=.16*sin(life*8.+t*4.);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        heat=pow(1.-life,.65);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(103.*heat*length(modelMatrix[0].xyz)/(-mv.z),.52,4.25);
      }`,
      fragmentShader: `
      varying float heat;
      void main() {
        gl_FragColor=vec4(3.6,heat*1.47,.12,heat*(1.-smoothstep(.16,.49,length(gl_PointCoord-.5))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
      depthWrite: false,
      blending: T.AdditiveBlending,
      transparent: true,
    }),
  )
  sparks.frustumCulled = false
  sparks.renderOrder = 2
  const group = new T.Group()
  group.add(sparks, volume)
  sparks.visible = kind !== 'smoke'
  return { group, uniforms }
}

// All six fireballs use the same rock. Each plume and rotation has its own seed.
export function meteorRock() {
  const geo = new T.IcosahedronGeometry(0.713, 13)
  const points = geo.getAttribute('position')
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i)
    const scale =
      1 +
      0.056 * Math.sin(7 * x + 4 * y) * Math.cos(13 * z - 3 * y) +
      0.038 * Math.sin(26 * y + 16 * x) * Math.cos(26 * z + 13 * x) +
      0.018 * Math.cos(47 * y + 53 * z)
    points.setXYZ(i, x * scale, y * scale, z * scale)
  }
  geo.computeVertexNormals()
  return geo
}

export function meteor(scene: T.Scene, field: T.Data3DTexture, halo: T.Texture, seed: number, geo: T.BufferGeometry) {
  const { group, uniforms } = plume(field, seed, 8.4, 'meteor')
  const crust = new T.Mesh(geo, new T.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: emberShader }))
  const axis = vec()
  crust.castShadow = true
  const light = glow(halo, 0xff6616, 5.6)
  light.renderOrder = 3
  group.add(crust, light)
  scene.add(group)
  return {
    group,
    update(position: T.Vector3, radius: number, velocity: T.Vector3, t: number) {
      group.visible = true
      group.position.copy(position)
      group.scale.setScalar(radius / 0.713)
      axis.copy(velocity).negate()
      axis.y -= 2.31
      group.quaternion.setFromUnitVectors(shaft, axis.normalize())
      crust.rotation.set(t * 0.93, seed + t * 0.72, t * 0.41)
      light.material.opacity = 0.29 + 0.09 * Math.sin(t * 17 + seed)
      uniforms.t.value = t + seed
    },
  }
}

// Smoke crosses the ramparts in the same wind as the standards and the silk at the grip.
export function siege(scene: T.Scene, field: T.Data3DTexture) {
  const sites = [
    [-37, 7.5, -111, 1.81],
    [-19, 6.6, -102, 1.13],
    [22, 8.83, -116, 1.44],
    [43, 7.5, -118, 1.83],
  ]
  const smoke = sites.map(([x, y, z, size], index) => {
    const { group, uniforms } = plume(field, 52 + index, 10.3, 'smoke')
    group.position.set(x, y, z)
    group.rotation.z = 1.98
    group.scale.set(size * 1.18, size, size * 0.94)
    scene.add(group)
    return { group, uniforms }
  })
  return (time: number) => {
    smoke.forEach(({ group, uniforms }, i) => {
      uniforms.t.value = time * 0.42 + i * 3.56
      group.rotation.z = 1.98 + 0.04 * Math.sin(time * 0.87 + i)
    })
  }
}
