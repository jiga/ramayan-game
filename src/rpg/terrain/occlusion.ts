import { Vector3, type Group, type Object3D } from 'three'
import type { Stance } from '../contract'

// One pelvis and two heel-to-toe segments per actor. The ground uses world positions,
// so the shade recedes as the foot lifts and stays on the slope when the camera moves.
const limit = 4
export function occlusion() {
  const subjects: { root: Group; stance?: Stance; distance: number }[] = []
  const points = new Float32Array(limit * 5 * 4)
  const count = { value: 0 }
  const position = new Vector3()
  const scale = new Vector3()
  let cursor = 0
  function put(joint: Object3D, x: number, y: number, z: number, radius: number) {
    joint.localToWorld(position.set(x, y, z))
    position.toArray(points, cursor)
    points[cursor + 3] = radius
    cursor += 4
  }
  function update(eye: Vector3) {
    for (const s of subjects) s.distance = s.root.visible ? s.root.position.distanceToSquared(eye) : Infinity
    subjects.sort((a, b) => a.distance - b.distance)
    cursor = 0
    for (const { root, stance, distance } of subjects) {
      if (distance > 24 * 24 || cursor >= points.length) break
      if (stance) {
        const { pelvis, ankles, toes } = stance
        const size = pelvis.getWorldScale(scale).y
        put(pelvis, 0, 0, 0, size)
        for (const [i, ankle] of ankles.entries()) {
          put(ankle, 0, toes ? -0.039 : -0.028, 0.019, 0.056 * size)
          if (toes) put(toes[i], 0, 0.014, -0.032, 0.062 * size)
          else put(ankle, 0, -0.029, -0.145, 0.067 * size)
        }
      } else {
        // The guides keep a fixed stance and turn at the root.
        put(root, 0, 0.84, 0, 1)
        for (const side of [-1, 1]) {
          put(root, side * 0.13, 0.055, 0.03, 0.069)
          put(root, side * 0.155, 0.055, -0.14, 0.073)
        }
      }
    }
    count.value = cursor / 20
  }
  return {
    uniforms: { bodyPoints: { value: points }, bodyCount: count },
    shade(root: Group, stance?: Stance) {
      subjects.push({ root, stance, distance: Infinity })
    },
    update,
  }
}

// Approximate the fraction of sky that a limb hides from the surface.
export const groundOcclusion = `
  uniform vec4 bodyPoints[${limit * 5}];
  uniform int bodyCount;
  float coverBy(vec3 d, float radius) {
    float inv = inversesqrt(max(dot(d,d), radius*radius));
    float angle = radius*inv;
    return angle*angle*clamp(.5+.5*d.y*inv,0.,1.);
  }
  float limb(vec3 p, vec4 hip, vec4 heel, vec4 toe) {
    vec3 axis=toe.xyz-heel.xyz;
    float t=clamp(dot(p-heel.xyz,axis)/max(.0001,dot(axis,axis)),0.,1.);
    vec4 foot=mix(heel,toe,t);
    vec3 shin=mix(heel.xyz,hip.xyz,.217);
    return .88*coverBy(foot.xyz-p,foot.w)+.92*coverBy(shin-p,.133*hip.w);
  }
  float skyAccess(vec3 p) {
    float light=1.;
    for (int i=0; i<bodyCount; ++i) {
      int j=i*5;
      vec4 hip=bodyPoints[j];
      vec3 d=hip.xyz-p;
      float span=dot(d,d)/(hip.w*hip.w);
      if(span>6.25)continue;
      float shade=coverBy(d,.352*hip.w);
      shade+=limb(p,hip,bodyPoints[j+1],bodyPoints[j+2]);
      shade+=limb(p,hip,bodyPoints[j+3],bodyPoints[j+4]);
      light*=1.-min(.94,shade)*(1.-smoothstep(2.25,6.25,span));
    }
    return light;
  }
`
