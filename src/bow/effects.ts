import * as T from 'three'
import { random } from './art'
import { deckHeight } from './physics'
import { bowl } from './approach/masonry'

// Dust drifts through the backlight. The hotter grains rise from each wick into the crosswind.
export function ash(scene: T.Scene) {
  const rng = random(76)
  const points: number[] = [],
    grains: number[] = []
  function scatter(count: number, center: number[], span: number[], heat: number) {
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) points.push(center[k] + span[k] * (rng() - 0.5))
      grains.push(rng(), rng(), rng(), heat)
    }
  }
  scatter(112, [2.35, -0.43, -0.12], [5.3, 1.98, 6.4], 0.27)
  scatter(258, [0, 5.6, -41], [32, 18, 64], 0.06)
  for (const side of [-1, 1]) scatter(37, [side * bowl.x, deckHeight + bowl.height, bowl.z], [0.13, 0.01, 0.12], 1)
  // The sheltered part of the causeway carries the last hot flecks downwind of the archer.
  scatter(216, [1.23, -0.56, 1.14], [3.58, 1.59, 1.87], 0.63)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('grain', new T.Float32BufferAttribute(grains, 4))
  const clock = { value: 0 }
  const dust = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: { clock },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      attribute vec4 grain;
      uniform float clock;
      varying vec4 tint;
      varying vec2 drift;
      void main(){
        float lamp=step(.8,grain.w);
        float spark=step(.5,grain.w)*(1.-lamp);
        float farField=step(grain.w,.1);
        float life=fract(grain.x+clock*(.109+.084*grain.y+.23*lamp));
        float gust=sin(.86*clock+position.x*1.6+.23*position.z);
        float sway=life*6.283+grain.z*32.;
        vec3 p=position;
        p.x-=mix(4.64*life,2.51*life*life,lamp)+.068*sin(sway*1.53)+.105*gust;
        p.y+=mix(.62*life,1.83*life-.63*life*life,lamp)+.052*cos(sway);
        p.z+=life*(.83+.88*grain.z)+.115*gust;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float d=max(.001,-eye.z);
        float radius=mix(.0019+.0025*grain.y,.01+.02*grain.z,farField);
        float pixel=radius*410.*projectionMatrix[1][1]/d;
        float glow=lamp*(1.-life)+.26*grain.z;
        float weight=sin(life*3.141593)*smoothstep(.10,.98,pixel)*smoothstep(.4,1.6,d);
        tint=vec4(mix(vec3(.94,.48,.22),vec3(3.2,.85,.11),glow),weight*(.44+.21*glow));
        vec2 velocity=(mat3(modelViewMatrix)*vec3(-4.64,.62+.41*cos(sway),.83+.88*grain.z)).xy;
        drift=spark*normalize(velocity+vec2(.0001));
        tint.rgb+=spark*vec3(4.3,1.09,.083)*(.63+.37*cos(11.*sway));
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(pixel*(1.45+2.8*spark),1.,4.6+5.8*spark);
      }`,
      fragmentShader: `
      varying vec4 tint;
      varying vec2 drift;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        float crosswind=dot(uv,drift.yx);
        float r=sqrt(dot(uv,uv)+10.*crosswind*crosswind);
        gl_FragColor=vec4(tint.rgb,tint.a*(1.-smoothstep(.07,.5,r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  )
  dust.name = 'Cinders in the sea wind'
  scene.add(dust)
  return (time: number) => {
    clock.value = time
  }
}
