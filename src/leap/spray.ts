import * as T from 'three'
import { mountainAt, type Flight } from './flight'

// Emit droplets in world space. They keep their initial momentum when the
// hero changes direction. The eruption uses the same particles as the wake.
export function oceanSpray(scene: T.Scene) {
  const count = 1750
  const launch = new Float32Array(4 * count)
  launch.fill(-100)
  const motion = new Float32Array(4 * count)
  const geometry = new T.BufferGeometry()
  const source = new T.BufferAttribute(launch, 4).setUsage(T.DynamicDrawUsage)
  const velocity = new T.BufferAttribute(motion, 4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3))
  geometry.setAttribute('start', source)
  geometry.setAttribute('speed', velocity)
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      attribute vec4 start, speed;
      varying float alpha;
      varying vec3 hue;
      void main(){
        float age=time-start.w;
        vec3 p=start.xyz;
        float air=1.-exp(-1.1*age);
        p.xz+=speed.xz*air/1.1;
        p.y+=age*(speed.y-4.905*age);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float mist=step(.6,speed.w);
        alpha=(1.-smoothstep(.32,1.12,age))*smoothstep(-.2,.3,p.y)*mix(.52,.039,mist)*smoothstep(.7,3.,-eye.z);
        hue=mix(vec3(.63,.81,.87),vec3(1.72,1.34,.82),fract(17.93*speed.x));
        gl_PointSize=clamp((2.3+speed.w*speed.w*91.)*(1.+age)*12./max(-eye.z,1.),1.,98.);
      }
    `,
    fragmentShader: `
      varying vec3 hue;
      varying float alpha;
      void main(){
        float q=length(gl_PointCoord*2.-1.);
        if(q>1.)discard;
        gl_FragColor=vec4(hue,alpha*(1.-smoothstep(.0,1.,q)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const spray = new T.Points(geometry, material)
  spray.frustumCulled = false
  spray.renderOrder = 5
  scene.add(spray)
  let head = 0,
    debt = 0,
    seed = 18047
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return (f: Flight, dt: number) => {
    material.uniforms.time.value = f.clock
    if (!f.active || dt === 0) return
    const eruption = f.rise > 0.1 && f.rise < 1 ? Math.sin((Math.PI * (f.rise - 0.1)) / 0.9) : 0
    const rate = eruption * 1420 + f.skim * (590 + f.speed * 19)
    debt += dt * rate
    if (debt < 1) return
    for (; debt >= 1; debt--) {
      const i = head++ % count
      const mist = rnd() < 0.14
      const size = mist ? 0.64 + rnd() * 0.6 : 0.07 + rnd() * 0.25
      if (eruption && rnd() * rate < eruption * 1420) {
        const a = rnd() * Math.PI * 2
        const radius = (0.38 + 0.62 * f.rise) * (8 + 6 * rnd())
        const v = 1 + 8 * rnd()
        source.setXYZW(i, radius * Math.cos(a), 0, radius * Math.sin(a) - mountainAt, f.clock)
        velocity.setXYZW(i, v * Math.cos(a), 1 + Math.pow(rnd(), 1.6) * 15 * eruption, v * Math.sin(a), size * 1.28)
      } else {
        const side = rnd() > 0.5 ? 1 : -1
        source.setXYZW(i, f.x + side * (0.2 + rnd() * 0.44), f.water + 0.035, -f.distance + rnd() * 0.36, f.clock)
        velocity.setXYZW(
          i,
          f.vx * 0.37 + side * (1 + 7 * rnd()),
          0.76 + f.skim * rnd() * 6.6,
          -f.speed * (0.06 + 0.37 * rnd()),
          size,
        )
      }
    }
    source.needsUpdate = velocity.needsUpdate = true
  }
}
