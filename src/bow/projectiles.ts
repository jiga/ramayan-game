import * as T from 'three'
import { vec } from './art'
import { meteor, meteorRock } from './fire'
import { arrowLength, arrowAt, strokeTime, type Arrow, type Volley } from './physics'
import type { Surfaces } from './surfaces'
import { flexShaft } from './shaft'
import { arrowLight, chargeArrow, createArrow } from './weapon'

// Sample past positions from the same trajectory as the arrowhead. No path extends ahead of the shot.
function wake(scene: T.Scene) {
  const n = 26
  const geometry = new T.PlaneGeometry(1, 1, 1, n)
  const p = geometry.getAttribute('position')
  const tangent = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
  geometry.setAttribute('tangentDir', tangent)
  const strength = { value: 0 }
  const strip = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: { strength },
      depthWrite: false,
      side: T.DoubleSide,
      transparent: true,
      blending: T.AdditiveBlending,
      vertexShader: `
      attribute vec3 tangentDir;
      varying vec2 curve;
      varying float distanceFade;
      void main(){
        vec3 eye=cameraPosition-position;
        vec3 span=normalize(cross(tangentDir,eye));
        curve=vec2(uv.x*2.-1.,uv.y);
        float width=(.009+.032*uv.y)*clamp(.18*length(eye),.55,4.2);
        distanceFade=smoothstep(.43,1.65,length(eye));
        gl_Position=projectionMatrix*viewMatrix*vec4(position+span*width*curve.x,1.);
      }`,
      fragmentShader: `
      varying vec2 curve;
      varying float distanceFade;
      uniform float strength;
      void main() {
        float width=abs(curve.x);
        float energy=exp(-4.5*width)+exp(-152.*width*width)*3.;
        vec3 light=mix(vec3(2.31,1.17,.18),vec3(5.8,1.79,.13),strength);
        gl_FragColor=vec4(energy*light,curve.y*distanceFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  strip.visible = strip.frustumCulled = false
  scene.add(strip)
  return {
    strip,
    trace(shot: Arrow) {
      strength.value = shot.charge
      strip.visible = true
      for (let i = 0; i <= n; i++) {
        const age = Math.max(0, shot.age - (i / n) * (0.099 + 0.07 * shot.charge))
        const { position, velocity } = arrowAt(shot, age)
        for (let j = 0; j < 2; j++) {
          p.setXYZ(i * 2 + j, position.x, position.y, position.z)
          const axis = age > 0 ? velocity : shot.initialVelocity
          tangent.setXYZ(i * 2 + j, axis.x, axis.y, axis.z)
        }
      }
      p.needsUpdate = tangent.needsUpdate = true
    },
  }
}

export function projectiles(scene: T.Scene, s: Surfaces, halo: T.Texture, field: T.Data3DTexture) {
  const arrow = createArrow(s)
  const rock = meteorRock()
  const missiles = Array.from({ length: 6 }, (_, i) => meteor(scene, field, halo, i, rock))
  const lights = [new T.PointLight(0xff741e, 0, 18), new T.PointLight(0xff7e21, 0, 18)]
  const fire = arrowLight()
  scene.add(...lights, fire)
  const shafts = Array.from({ length: 11 }, () => {
    const model = arrow.clone()
    model.visible = false
    scene.add(model)
    return { model, trail: wake(scene), illuminate: chargeArrow(model, halo, fire) }
  })
  const direction = vec(),
    axis = vec(0, 1)
  return (volley: Volley, time: number) => {
    missiles.forEach((m, i) => {
      const ball = volley.balls[i]
      if (!ball) m.group.visible = false
      else m.update(ball.position, ball.radius, ball.velocity, time)
    })
    lights.forEach((light, i) => {
      const ball = volley.balls[i]
      light.intensity = ball ? 26 + 4 * Math.cos(time * 37 + i) : 0
      if (ball) light.position.copy(ball.position)
    })
    fire.intensity = 0
    for (const s of shafts) s.model.visible = s.trail.strip.visible = false
    for (const shot of volley.arrows) {
      if (shot.age <= strokeTime) continue
      const { model, trail, illuminate } = shafts[shot.id % shafts.length]
      direction.copy(shot.velocity).normalize()
      model.visible = true
      flexShaft(model, shot.age, shot.charge)
      model.position.copy(shot.position).addScaledVector(direction, -arrowLength)
      if (shot.orientation) {
        const launch = axis.copy(shot.initialVelocity).normalize()
        model.quaternion.setFromUnitVectors(launch, direction).multiply(shot.orientation)
      } else model.quaternion.setFromUnitVectors(axis.set(0, 1, 0), direction)
      const free = shot.age - strokeTime
      model.rotateY(free * 10)
      const charge = shot.charge * (1 - 0.34 * T.MathUtils.smoothstep(free, 0, 0.16))
      illuminate(time, charge, 1, shot.position.distanceTo(shot.origin))
      trail.trace(shot)
    }
  }
}
