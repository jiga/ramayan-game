import * as T from 'three'
import { random, vec } from './art'

// Each discharge joins two impact positions in world space.
const fragment = `
  varying vec2 path;
  varying float brightness;
  uniform float age;
  uniform vec3 energy;
  void main() {
    float d=abs(path.y);
    float passed=age-path.x*.026;
    float pulse=smoothstep(-.015,.0,passed)*(1.-smoothstep(.04,.26,passed));
    float head=exp(-abs(passed)*77.);
    float light=exp(-4.8*d)+4.6*exp(-164.*d*d)+head*2.8*exp(-8.*d*d);
    gl_FragColor=vec4(energy*light*brightness,pulse*(1.-smoothstep(.63,.97,d)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export function arc(parent: T.Object3D) {
  const mainSteps = 91,
    branchSteps = 14,
    branches = 9
  const vertices = (mainSteps + branches * branchSteps) * 6
  const position = new T.BufferAttribute(new Float32Array(vertices * 3), 3)
  const path = new T.BufferAttribute(new Float32Array(vertices * 3), 3)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', position)
  geo.setAttribute('route', path)
  const uniforms = { age: { value: 1 }, energy: { value: new T.Color() } }
  const mesh = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
      attribute vec3 route;
      varying vec2 path;
      varying float brightness;
      void main() {
        path=route.xy;
        brightness=route.z;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: fragment,
    }),
  )
  mesh.renderOrder = 5
  mesh.visible = mesh.frustumCulled = false
  parent.add(mesh)

  return {
    fire(from: T.Vector3, to: T.Vector3, seed: number) {
      uniforms.age.value = 0
      uniforms.energy.value.setRGB(0.23, 1.74, 3.8)
      const rnd = random(133 + seed * 5923)
      const axis = to.clone().sub(from)
      const normal = vec(-axis.y, axis.x, axis.z * 0.11).normalize()
      const bend = Math.min(1.1, axis.length() * 0.086)
      const points: T.Vector3[] = []
      let count = 0
      function segment(a: T.Vector3, b: T.Vector3, t0: number, t1: number, r: number, light: number) {
        for (const k of [0, 1, 2, 1, 2, 3]) {
          const point = k < 2 ? a : b,
            side = k % 2 === 0 ? 1 : -1
          position.setXYZ(
            count,
            point.x + r * side * normal.x,
            point.y + r * side * normal.y,
            point.z + r * side * normal.z,
          )
          path.setXYZ(count++, k < 2 ? t0 : t1, side, light)
        }
      }
      for (let i = 0; i <= mainSteps; i++) {
        const t = i / mainSteps
        const offset =
          Math.sin(t * 23 + seed) * 0.52 + Math.sin(t * 59) * 0.36 + Math.sin(t * 123) * 0.16 + (rnd() - 0.5) * 0.51
        const point = from
          .clone()
          .lerp(to, t)
          .addScaledVector(normal, bend * offset * Math.sin(Math.PI * t))
        points.push(point)
        if (i) segment(points[i - 1], point, (i - 1) / mainSteps, t, 0.125, 1)
      }
      for (let j = 0; j < branches; j++) {
        const start = 8 + Math.floor(rnd() * 67)
        const span = (rnd() < 0.5 ? -1 : 1) * 1.76
        let p = points[start]
        for (let k = 1; k <= branchSteps; k++) {
          const f = k / branchSteps
          const next = points[start + k].clone().addScaledVector(normal, span * (f + 0.18 * (rnd() - 0.5)))
          segment(p, next, (start + k - 1) / mainSteps, (start + k) / mainSteps, 0.048 * (1.02 - f), 0.37 * (1 - f))
          p = next
        }
      }
      geo.setDrawRange(0, count)
      position.needsUpdate = path.needsUpdate = true
    },
    update(dt: number) {
      const age = (uniforms.age.value += dt)
      mesh.visible = age >= 0 && age < 0.35
    },
  }
}
