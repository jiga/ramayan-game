import * as T from 'three'
import type { Flight } from './flight'

/** The rain moves with the same crosswind that acts on the flight path.
 * Wrap drops in a camera-sized volume while retaining their world position. */
export function squall(scene: T.Scene) {
  const geometry = new T.BufferGeometry()
  const count = 4600
  const positions = new Float32Array(count * 6)
  let seed = 91823
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < count; i++) {
    const x = random() * 56,
      y = random() * 36,
      z = random() * 48
    positions.set([x, y, z, x, y, z], i * 6)
  }
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  const material = new T.ShaderMaterial({
    uniforms: { travel: { value: new T.Vector3() }, flow: { value: new T.Vector3() }, strength: { value: 0 } },
    depthWrite: false,
    transparent: true,
    vertexShader: `
      uniform vec3 travel, flow;
      attribute float tip;
      varying float opacity;
      void main(){
        vec3 size=vec3(56.,36.,48.);
        vec3 p=mod(position+travel-cameraPosition+vec3(28.,18.,44.),size)-vec3(28.,18.,44.);
        float t=float(gl_VertexID%2);
        vec3 delta=p+(t-.5)*flow;
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+delta,1.);
        opacity=(1.-smoothstep(16.,43.,length(p)))*smoothstep(1.,5.,length(p))*smoothstep(-.05,.6,p.y+cameraPosition.y)*(.08+.42*t);
      }
    `,
    fragmentShader: `
      uniform float strength;
      varying float opacity;
      void main(){
        gl_FragColor=vec4(.76,.845,.91,opacity*.52*strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const rain = new T.LineSegments(geometry, material)
  rain.frustumCulled = false
  rain.renderOrder = 4
  scene.add(rain)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const lightning = new T.DirectionalLight(0xddecff, 0)
  lightning.position.set(-34, 68, 4)
  scene.add(lightning, lightning.target)
  let thunder = false
  return (pilot: Flight, dt: number) => {
    const amount = pilot.storm
    rain.visible = amount > 0.001
    const u = material.uniforms
    const drift = u.travel.value
    drift.x += dt * pilot.crosswind * 1.32
    drift.y -= dt * 21
    drift.z += dt * 2.2
    u.flow.value.set(pilot.crosswind * 1.32 - pilot.vx, -21 - pilot.vy, pilot.speed + 2.2).multiplyScalar(0.019)
    u.strength.value = amount * (reduced ? 0.45 : 1)
    // A single cloud flash far behind the ridge. The rumble arrives later.
    const lit = reduced ? 0 : Math.exp(-(((pilot.distance - 594) / 7) ** 2))
    lightning.intensity = lit * 2.6
    if (!thunder && pilot.distance >= 628) {
      thunder = true
      return true
    }
    return false
  }
}
