import * as T from 'three'
import { random, tau, vec } from '../../bow/art'
import { sootField } from '../../bow/fire'
import { type Field, contact } from './ground'
import type { Layout } from '../contract'

type Time = { value: number }

// Each streak and its splash share a seed, a trajectory and the height of the surface below it.
function rain(scene: T.Scene, f: Field, layout: Layout, time: Time, mobile: boolean, intensity: number) {
  const rng = random(271)
  const count = Math.round((mobile ? 6704 : 10496) * intensity)
  const drops = new Float32Array(count * 6),
    ends = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const seed = [rng(), rng(), rng()]
    drops.set(seed, 6 * i)
    drops.set(seed, 6 * i + 3)
    ends[i * 2 + 1] = 1
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(drops, 3))
  geometry.setAttribute('tip', new T.BufferAttribute(ends, 1))
  const [front, rear] = layout.portals
  const uniforms = {
    time,
    terrainHeight: { value: f.altitudes },
    wet: { value: f.water },
    skyTint: { value: new T.Color(f.region === 'dandaka' ? 0x8cbcf5 : 0xd9edff) },
    gates: { value: new T.Vector4(front.x, front.z, rear.x, rear.z) },
    roofs: { value: new T.Vector2(f.floor(front.x, front.z) + 4.93, f.floor(rear.x, rear.z) + 6.7) },
    force: { value: intensity },
  }
  const vertex = `
    ${contact}
    uniform float time,wet,force;
    uniform vec4 gates;
    uniform vec2 roofs;
    varying float brightness;
    vec3 strike(out float life,out float reach){
      float speed=.39+.231*fract(position.x*13.57+position.z*2.61);
      life=fract(position.y+time*speed);
      vec2 p=mod(position.xz*36.-cameraPosition.xz,36.)+cameraPosition.xz-18.;
      float y=max(below(p),wet);
      vec2 a=abs(p-gates.xy);
      vec2 b=abs(p-gates.zw);
      if(a.x<5.68&&a.y<1.93)y=max(y,roofs.x);
      if(b.x<7.35&&b.y<2.33)y=max(y,roofs.y);
      reach=length(p-cameraPosition.xz);
      return vec3(p.x,y,p.y);
    }
  `
  const lines = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    vertexShader:
      vertex +
      `
      attribute float tip;
      void main(){
        float life,d;
        vec3 p=strike(life,d);
        float trail=.089+.192*fract(position.y*7.8);
        float h=(1.-life)*18.+tip*trail;
        vec2 lean=vec2(.158+.052*cos(time*.841),-.036)*(.651+.476*force);
        p.xz+=lean*h;
        p.y+=h;
        float fade=smoothstep(.62,2.14,d)*(1.-smoothstep(8.,17.,d));
        brightness=fade*(.035+.21*fract(53.2*position.x))*(1.-.814*tip);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      uniform vec3 skyTint;
      varying float brightness;
      void main(){gl_FragColor=vec4(skyTint,brightness);}
    `,
  })
  const shower = new T.LineSegments(geometry, lines)
  shower.name = 'Monsoon rain'
  shower.frustumCulled = false
  shower.renderOrder = 2
  const spray = new T.BufferGeometry()
  spray.setAttribute('position', new T.InterleavedBufferAttribute(new T.InterleavedBuffer(drops, 6), 3, 0))
  const points = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    vertexShader:
      vertex +
      `
      void main(){
        float life,d;
        vec3 p=strike(life,d);
        float u=min(1.,life*15.);
        p.y+=.026+.268*u*(1.-u);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        brightness=.461*(1.-u)*(1.-smoothstep(8.,17.,d));
        gl_PointSize=clamp((8.+u*46.)/max(-mv.z,.1),.87,16.);
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader: `
      varying float brightness;
      uniform vec3 skyTint;
      void main(){
        if(brightness<.004)discard;
        float d=length((gl_PointCoord-.5)*vec2(1.,1.877));
        float alpha=1.-smoothstep(.01,.106,abs(d-.311));
        gl_FragColor=vec4(skyTint,brightness*alpha);
      }
    `,
  })
  const flecks = new T.Points(spray, points)
  flecks.name = 'Rain contact'
  flecks.frustumCulled = false
  scene.add(shower, flecks)
}

// Integrate the moving density field through each hollow. Only a small volume near the ground carries mist.
function vapour(scene: T.Scene, f: Field, time: Time, noise: T.Data3DTexture, mobile: boolean) {
  const { region } = f
  const fire = region === 'lanka',
    storm = region === 'ayodhya',
    dark = region === 'dandaka',
    sea = region === 'shore'
  const volume = new T.ShaderMaterial({
    uniforms: {
      density: { value: noise },
      time,
      tone: { value: new T.Color(fire ? 0x493738 : dark ? 0x829fc1 : storm ? 0xbdc7d7 : sea ? 0xd9e1ee : 0xddd3bc) },
      opacity: { value: fire ? 0.48 : dark ? 0.25 : storm ? 0.216 : sea ? 0.111 : 0.148 },
      drift: { value: fire ? 1 : 0.0 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 eye,entrance;
      varying float fade;
      void main(){
        mat4 local=modelViewMatrix*instanceMatrix;
        eye=(inverse(local)*vec4(0.,0.,0.,1.)).xyz;
        entrance=position;
        float d=length(instanceMatrix[3].xyz-cameraPosition);
        fade=smoothstep(13.,31.,d)*(1.-smoothstep(76.,135.,d));
        gl_Position=projectionMatrix*local*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform highp sampler3D density;
      uniform float time,opacity,drift;
      uniform vec3 tone;
      varying vec3 eye,entrance;
      varying float fade;
      void main(){
        if(fade<.003) discard;
        vec3 ray=normalize(entrance-eye);
        float width=max(0.,-2.*dot(entrance,ray));
        float sigma=0.;
        const int samples=${mobile ? 4 : 7};
        for(int i=0;i<samples;i++){
          vec3 p=entrance+ray*((float(i)+.5)*width/float(samples));
          vec3 u=p*vec3(.191,.041,.179)-time*vec3(.011,.003+.034*drift,.004);
          float a=textureLod(density,u,0.).r;
          float b=textureLod(density,u.zxy*2.31,0.).r;
          sigma+=(1.-dot(p,p))*smoothstep(.247,.726,a*.73+b*.27);
        }
        float scatter=(width/float(samples))*sigma;
        gl_FragColor=vec4(tone,opacity*fade*scatter);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const air = new T.InstancedMesh(new T.SphereGeometry(1, 16, 10), volume, fire ? 32 : 62)
  const rng = random(781)
  const o = new T.Object3D()
  for (let i = 0; i < air.count; i++) {
    const x = (0.5 - rng()) * 177,
      z = 12 - rng() * 213
    const plume = fire && i % 2 === 0
    const foot = Math.max(f.water, f.floor(x, z))
    const size = 8.51 + 9.87 * rng()
    o.position.set(x, foot + (plume ? 11.2 : 1.52 * rng()), z)
    o.rotation.set(0, rng() * tau, plume ? 0.14 : 0)
    o.scale.set(plume ? 5.6 : size, plume ? 19.2 : 1.38 + 2.516 * rng(), plume ? 4.3 : size * 0.638)
    o.updateMatrix()
    air.setMatrixAt(i, o.matrix)
  }
  air.name = fire ? 'Ash columns' : 'Hollow mist'
  scene.add(air)
}

function bolts(scene: T.Scene, f: Field) {
  const rng = random(926)
  const strokes: number[] = []
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 43.2
    let a = vec(x, 133 + rng() * 17, -289 - rng() * 41)
    for (let j = 0; j < 28; j++) {
      const b = vec(a.x + (rng() - 0.49) * 11.39, a.y - 4.531, a.z + rng() * 4.136 - 1.61)
      strokes.push(...a.toArray(), ...b.toArray())
      if (rng() > 0.842) {
        const tip = vec(b.x + (rng() - 0.5) * 21.5, b.y - rng() * 13.6, b.z - 3.2)
        strokes.push(...b.toArray(), ...tip.toArray())
      }
      a = b
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(strokes, 3))
  const light = new T.LineBasicMaterial({
    color: new T.Color(3, 3.56, 4.73),
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: T.AdditiveBlending,
  })
  const strikes = new T.LineSegments(geometry, light)
  const bounce = new T.DirectionalLight(0x96cfff, 0)
  bounce.position.set(-0.55, 0.73, -0.18)
  scene.add(strikes, bounce)
  return (pulse: number, cycle: number) => {
    const visible = pulse > 0.008
    strikes.visible = visible
    bounce.intensity = (f.region === 'ayodhya' ? 0.71 : 0.38) * pulse
    if (!visible) return
    const count = geometry.attributes.position.count
    const start = Math.floor((((cycle * 3.733) % 7) * count) / 14.0) * 2
    geometry.setDrawRange(start, Math.min(58, count - start))
    light.opacity = pulse * 0.504
  }
}

export function climate(scene: T.Scene, terrain: Field, layout: Layout, clock: Time, mobile: boolean) {
  const { region } = terrain
  const dark = region === 'dandaka',
    storm = region === 'ayodhya'
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const noise = sootField()
  const flash = { value: 0 }
  const strength = storm ? 1 : dark ? 0.451 : 0
  if (strength) rain(scene, terrain, layout, clock, mobile, strength)
  vapour(scene, terrain, clock, noise, mobile)
  const strike = strength && !reduce ? bolts(scene, terrain) : null
  return {
    noise,
    flash,
    strength,
    update(t: number) {
      if (!strike) return
      const period = storm ? 13.4 : 19.2
      const phase = (t + period - 6.58) / period
      const cycle = Math.floor(phase)
      const age = (phase - cycle) * period
      flash.value = T.MathUtils.smoothstep(age, 0, 0.089) * Math.exp(-4.2 * Math.max(0, age - 0.088))
      strike(flash.value, cycle)
    },
  }
}
