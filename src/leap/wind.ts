import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const tau = Math.PI * 2

// A solid bronze sun wheel catches the light. The moving inner band emits it.
export function solarWheel() {
  const parts: T.BufferGeometry[] = [
    new T.TorusGeometry(1.071, 0.039, 12, 132),
    new T.TorusGeometry(1.157, 0.012, 8, 132),
  ]
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48
    const height = i % 6 === 0 ? 0.224 : i % 2 === 0 ? 0.129 : 0.082
    const ray = new T.OctahedronGeometry(1).scale(i % 6 === 0 ? 0.075 : 0.045, height * 0.55, 0.035)
    ray.translate(0, 1.081 + height * 0.4, 0).rotateZ(a)
    parts.push(ray)
    if (i % 3 === 0) {
      const stud = new T.SphereGeometry(0.031, 8, 6).translate(0, 1.076, 0.026).rotateZ(a)
      parts.push(stud)
    }
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))
}

export function sunGate(radius: number, wheel: T.BufferGeometry) {
  const metal = new T.MeshStandardMaterial({
    color: 0xffbd52,
    roughness: 0.3,
    metalness: 0.78,
    emissive: 0x6c2a06,
    transparent: true,
  })
  const ornament = new T.Mesh(wheel, metal)
  ornament.scale.setScalar(radius)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { t: { value: 0 }, opacity: { value: 1 } },
    vertexShader: `
      varying vec2 xy;
      void main(){
        xy=(uv-.5)*3.4;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 xy;
      uniform float t,opacity;
      void main(){
        float a=atan(xy.y,xy.x),r=length(xy);
        float w=max(.002,fwidth(r));
        float offset=.015*sin(a*13.+2.*t)+.014*cos(a*7.-t*2.)+.006*sin(a*39.+5.*t);
        float d=abs(r-1.);
        float f=abs(r-.976-offset);
        float b=abs(r-1.145+.009*cos(a*16.-t));
        float sparks=pow(max(0.,cos(27.*a-6.*t+sin(a*8.))),36.);
        float tips=.47*exp(-32.*b)+sparks*exp(-21.*b);
        float core=1.-smoothstep(.009,.019+w,d);
        float flame=exp(-f*48.)+exp(-d*18.)*.56;
        float flare=pow(max(0.,cos(a*4.-t*.75)),48.);
        vec3 col=vec3(4.4,1.83,.28)*(core+tips*.62)+vec3(2.5,.68,.055)*flame;
        col+=vec3(2.4,.59,.035)*exp(-6.*d)*(.19+.47*flare);
        col+=vec3(3.8,2.7,.91)*exp(-35.*d)*flare;
        gl_FragColor=vec4(col,opacity);
      }`,
  })
  const halo = new T.Mesh(new T.PlaneGeometry(radius * 3.4, radius * 3.4), material)
  halo.renderOrder = 3
  halo.add(ornament)
  return {
    mesh: halo,
    update(t: number, dz: number) {
      halo.visible = dz < 100 && dz > -5
      if (!halo.visible) return
      const alpha = T.MathUtils.smoothstep(100 - dz, 0, 35) * T.MathUtils.smoothstep(dz, -5, -1)
      material.uniforms.t.value = t
      material.uniforms.opacity.value = metal.opacity = alpha
      ornament.rotation.z = t * 0.102
    },
  }
}

/** Streaks converge on the flight path. Their length follows the extra speed from each gate. */
export function gust(scene: T.Scene) {
  const count = 73
  const geo = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(count * 6), 3)
  position.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', position)
  const mat = new T.LineBasicMaterial({
    color: 0xffef9e,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const lines = new T.LineSegments(geo, mat)
  lines.frustumCulled = false
  scene.add(lines)
  return (camera: T.Camera, boost: number, distance: number) => {
    lines.position.copy(camera.position)
    lines.quaternion.copy(camera.quaternion)
    lines.visible = distance > 0
    mat.opacity = 0.075 + boost * 0.34
    for (let i = 0; i < count; i++) {
      const angle = i * tau * 0.61803
      const rad = 1.54 + ((i * 91) % 63) * 0.059
      const x = rad * Math.cos(angle)
      const y = rad * Math.sin(angle)
      const z = ((distance + i * 43.744) % 25) - 25
      position.setXYZ(i * 2, x, y, z)
      position.setXYZ(i * 2 + 1, x, y, z - 0.32 - boost * 1.71)
    }
    position.needsUpdate = true
  }
}

/** A line of sparks traces the turn. A burst fans out as Hanuman passes through a gate. */
export function sunTrail(scene: T.Scene, course: { x: number; y: number; d: number }[]) {
  const guides = 9,
    sparks = 46
  const positions = new T.BufferAttribute(new Float32Array((guides + sparks) * 3), 3)
  const intensities = new T.BufferAttribute(new Float32Array(guides + sparks), 1)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', positions)
  geo.setAttribute('energy', intensities)
  const lights = new T.Points(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute float energy;
      varying float opacity;
      void main() {
        vec4 p = modelViewMatrix*vec4(position,1.);
        gl_PointSize = clamp(391./max(-p.z,3.),3.,40.)*(.4+.6*energy);
        gl_Position = projectionMatrix*p;
        opacity = energy;
      }`,
      fragmentShader: `
      varying float opacity;
      void main(){
        vec2 c=abs(gl_PointCoord-.5);
        float glow=1.-smoothstep(.02,.5,length(c));
        float body=1.-smoothstep(.10,.22,c.x*1.38+c.y*.88);
        float ray=1.-smoothstep(.0,.02,c.x*c.y);
        vec3 col=mix(vec3(1.,.46,.024),vec3(1.,1.,.869),body);
        gl_FragColor=vec4(col,opacity*(body+.57*glow+.33*ray*glow));
      }`,
    }),
  )
  lights.frustumCulled = false
  scene.add(lights)
  return (t: number, distance: number, next: number, boost: number) => {
    const from = course[next - 1],
      to = course[next]
    lights.visible = !!from
    if (!from) return
    for (let i = 0; i < guides && to; i++) {
      const d = (i + 1) / (guides + 1)
      const f = d * d * (3 - 2 * d)
      const z = T.MathUtils.lerp(from.d, to.d, d)
      positions.setXYZ(i, T.MathUtils.lerp(from.x, to.x, f), T.MathUtils.lerp(from.y, to.y, f), -z)
      intensities.setX(i, T.MathUtils.smoothstep(z - distance, 2, 9) * (0.74 + 0.24 * Math.cos(7 * t - i)))
    }
    for (let i = 0; i < sparks; i++) {
      const a = tau * (i * 0.618 + boost * 0.14)
      const r = (2.78 - boost * 1.62) * (1 + 0.25 * Math.sin(i * 1.54))
      positions.setXYZ(
        guides + i,
        from.x + Math.cos(a) * r,
        from.y + Math.sin(a) * r,
        -distance + (1 - boost) * 8 * Math.sin(i),
      )
      intensities.setX(guides + i, Math.max(0, (boost - 0.29) * 1.27))
    }
    geo.setDrawRange(to ? 0 : guides, (to ? guides : 0) + (boost > 0.29 ? sparks : 0))
    positions.needsUpdate = true
    intensities.needsUpdate = true
  }
}
