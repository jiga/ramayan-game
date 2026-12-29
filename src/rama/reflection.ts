import * as T from 'three'
import { arrowLength } from '../bow/physics'
import { seamSize } from './wardrobe/weave'

// Divide the part of the shawl near the face and arm into small radiating surfaces.
const rows = [30, 39, 48, 57, 66, 75, 84]
const cuts = [1, 15, seamSize - 2]
const count = (rows.length - 1) * (cuts.length - 1)
const start = 0.176
const thread = new T.Color(0xf4811f)
const fire = new T.Color(0xffb260)

const transfer = `
  uniform vec4 stripStart;
  uniform vec3 stripEnd;
  uniform vec4 panel[${count}];
  uniform vec3 panelNormal[${count}], sunlight[${count}];
  uniform vec3 fireColor;
  uniform float reflected;
  varying vec3 nearLight;
  uniform vec4 hookShape[4];
  varying float handShade;
  // Estimate the part of the hemisphere covered by the palm, thumb and folded fingers.
  float shadeAtAnchor(vec3 p,vec3 n){
    float openSky=1.;
    for(int i=0;i<4;i++){
      vec3 toHand=hookShape[i].xyz-p;
      float inv=inversesqrt(max(dot(toHand,toHand),.00001));
      float solid=clamp(hookShape[i].w*inv,.0,.984);
      float cover=solid*solid*max(0.,dot(n,toHand)*inv);
      openSky*=1.-cover;
    }
    return openSky;
  }

  // Integrate the visible length of the luminous shaft. The distance includes its radius.
  vec3 shaftLight(vec3 p,vec3 n) {
    if(stripStart.w<=0.)return vec3(0.);
    vec3 from=stripStart.xyz-p, to=stripEnd-p;
    float a=dot(n,from),b=dot(n,to);
    if(max(a,b)<=0.)return vec3(0.);
    if(a<0.)from=mix(from,to,-a/(b-a));
    if(b<0.)to=mix(to,from,-b/(a-b));
    vec3 axis=to-from;
    axis/=max(length(axis),.00001);
    float lo=dot(from,axis),hi=dot(to,axis);
    vec3 perpendicular=from-axis*lo;
    float radius2=dot(perpendicular,perpendicular)+.00048;
    float invLo=inversesqrt(radius2+lo*lo),invHi=inversesqrt(radius2+hi*hi);
    vec3 integral=perpendicular*((hi*invHi-lo*invLo)/radius2)+axis*(invLo-invHi);
    return fireColor*stripStart.w*max(dot(n,integral),0.);
  }
  vec3 returnLight(vec3 p,vec3 n){
    vec3 result=vec3(0.);
    for(int i=0;i<${count};i++){
      vec3 d=panel[i].xyz-p;
      float d2=dot(d,d)+.00006;
      float area=panel[i].w;
      vec3 omega=d*inversesqrt(d2);
      float receive=max(0.,dot(n,omega));
      float emit=max(0.,-dot(panelNormal[i],omega));
      result+=sunlight[i]*receive*emit*(area/(d2+area*.31831));
    }
    return reflected*result;
  }
`

// Approximate the reflected strip of fire on each nearby gold ridge. The reflection follows
// the surface normal while the hot metal leaves the rest.
const gilding = `
    vec3 axis=stripEnd-stripStart.xyz;
    float span=max(.001,length(axis));
    axis/=span;
    vec3 viewRay=normalize(vViewPosition);
    vec3 sight=normalize(reflect(-viewRay,normal)*mat3(viewMatrix));
    vec3 P=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec3 offset=P-stripStart.xyz;
    float alignment=dot(axis,sight);
    float u=clamp((dot(axis,offset)-alignment*dot(sight,offset))/max(.001,1.-alignment*alignment),.0,span+.055);
    vec3 direction=axis*u-offset;
    float distance2=dot(direction,direction)+.00027;
    float spread=.0022+.106*roughnessFactor*roughnessFactor;
    float arc=1.-dot(direction,sight)*inversesqrt(distance2);
    float energy=stripStart.w*exp(-arc/spread)/(distance2+.0021);
    outgoingLight+=vec3(1.,.572,.142)*diffuseColor.rgb*metalnessFactor*energy*.461;
`
export function costumeLight(scene: T.Scene, actor: T.Group) {
  const panels = Array.from({ length: count }, () => new T.Vector4())
  const normals = panels.map(() => new T.Vector3())
  const energy = panels.map(() => new T.Color())
  const hook = actor.getObjectByName('hook')!
  // Approximate volumes in the draw hand's own coordinates, in metres.
  const local = [
    new T.Vector4(0.014, -0.011, 0.046, 0.037),
    new T.Vector4(-0.014, 0.019, 0.036, 0.0175),
    new T.Vector4(0.024, -0.005, 0.006, 0.025),
    new T.Vector4(0.023, -0.031, 0.013, 0.019),
  ]
  const spheres = local.map((v) => v.clone())
  const arrows: T.Object3D[] = []
  const sources: T.DirectionalLight[] = []
  scene.traverse((node) => {
    if (node.userData.radiant) arrows.push(node)
    if (node instanceof T.DirectionalLight) sources.push(node)
  })
  const lit = sources.map((light) => ({
    incoming: new T.Vector3().subVectors(light.position, light.target.position).normalize(),
    color: light.color.clone().multiplyScalar(light.intensity),
  }))
  const first = new T.Vector4(),
    last = new T.Vector3()
  const skin = new Set<T.MeshStandardMaterial>()
  const gold = new Set<T.MeshStandardMaterial>()
  let wrap!: T.SkinnedMesh
  actor.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    if (node.material.name === 'ShoulderWrap') wrap = node as T.SkinnedMesh
    if (
      node.material instanceof T.MeshStandardMaterial &&
      node.material.metalness > 0.55 &&
      (['Rosewood limb', 'Plaited grip'].includes(node.parent?.name ?? '') ||
        ['Engraving', 'ChasedGold'].includes(node.material.name))
    )
      gold.add(node.material)
    if (['RamaSkin', 'Rama hands'].includes(node.material.name) || node.name === 'Rama · face and neck')
      skin.add(node.material)
  })
  for (const material of gold) {
    const base = material.onBeforeCompile.bind(material)
    const id = material.customProgramCacheKey() + '+heated'
    material.customProgramCacheKey = () => id
    material.onBeforeCompile = (shader, renderer) => {
      base(shader, renderer)
      shader.uniforms.stripStart = { value: first }
      shader.uniforms.stripEnd = { value: last }
      shader.fragmentShader =
        'uniform vec4 stripStart;uniform vec3 stripEnd;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          'if(stripStart.w>.0){' + gilding + '}\n#include <opaque_fragment>',
        )
    }
  }
  for (const material of [...skin, wrap.material as T.MeshStandardMaterial]) {
    const previous = material.onBeforeCompile.bind(material)
    const id = material.customProgramCacheKey() + '+saffron'
    material.customProgramCacheKey = () => id
    material.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer)
      Object.assign(shader.uniforms, {
        reflected: scene.userData.bounce,
        hookShape: { value: spheres },
        stripStart: { value: first },
        stripEnd: { value: last },
        fireColor: { value: fire },
        panel: { value: panels },
        panelNormal: { value: normals },
        sunlight: { value: energy },
      })
      shader.vertexShader =
        transfer +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
         #include <project_vertex>
         vec3 lightPoint=(modelMatrix*vec4(transformed,1.)).xyz;
         vec3 lightNormal=normalize(transformedNormal*mat3(viewMatrix));
         handShade=${material.name === 'Rama hands' ? '1.' : 'shadeAtAnchor(lightPoint,lightNormal)'};
         nearLight=shaftLight(lightPoint,lightNormal);
         ${skin.has(material) ? 'nearLight+=returnLight(lightPoint,lightNormal);' : ''}
      `,
        )
      shader.fragmentShader =
        'varying vec3 nearLight; varying float handShade;\n' +
        shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          'irradiance=(irradiance+nearLight)*handShade;iblIrradiance*=handShade;radiance*=handShade;\n#include <lights_fragment_end>',
        )
    }
  }

  const a = new T.Vector3(),
    b = a.clone(),
    c = a.clone(),
    d = a.clone(),
    point = a.clone()
  const direction = a.clone(),
    origin = a.clone(),
    center = a.clone()
  const head = actor.getObjectByName('Rama · face and neck')!
  const arm = actor.getObjectByName('ShoulderL')!,
    elbow = actor.getObjectByName('ElbowL')!
  const blockers = [
    { p: a.clone(), r: 0.084 },
    { p: a.clone(), r: 0.072 },
  ]
  const skip = a.clone()
  function openness(l: T.Vector3, range: number) {
    let amount = 1
    for (const { p, r } of blockers) {
      skip.subVectors(p, point)
      const depth = skip.dot(l)
      if (depth > 0 && depth < range)
        amount *= T.MathUtils.smoothstep(skip.addScaledVector(l, -depth).length(), r * 0.64, r * 1.25)
    }
    return amount
  }
  const vertex = (target: T.Vector3, row: number, col: number) =>
    wrap.getVertexPosition(row * seamSize + col, target).applyMatrix4(wrap.matrixWorld)
  return () => {
    // Use the same active shaft during the power stroke, free flight and reload.
    first.w = 0
    let nearest = 3,
      length = 0
    for (const arrow of arrows) {
      if (!arrow.visible) continue
      const { power, formed } = arrow.userData.radiant
      const end = Math.min(arrowLength - 0.06, formed.value)
      if (end <= start) continue
      arrow.localToWorld(origin.set(0, start, 0))
      const distance = origin.length()
      if (distance >= nearest) continue
      nearest = distance
      arrow.localToWorld(last.set(0, end, 0))
      length = last.distanceTo(origin)
      first.set(origin.x, origin.y, origin.z, 0.154 * power.value * (1 - T.MathUtils.smoothstep(distance, 1.25, 3)))
      center.lerpVectors(origin, last, 0.49)
    }
    for (let index = 0; index < local.length; index++) {
      const v = local[index]
      hook.localToWorld(a.set(v.x, v.y, v.z))
      spheres[index].set(a.x, a.y, a.z, v.w)
    }
    head.localToWorld(blockers[0].p.set(0, -0.016, 0.079))
    arm.getWorldPosition(blockers[1].p).lerp(elbow.getWorldPosition(b), 0.48)
    let i = 0
    for (let r = 1; r < rows.length; r++)
      for (let j = 1; j < cuts.length; j++) {
        vertex(a, rows[r - 1], cuts[j - 1])
        vertex(b, rows[r - 1], cuts[j])
        vertex(c, rows[r], cuts[j - 1])
        vertex(d, rows[r], cuts[j])
        point.copy(a).add(b).add(c).add(d).multiplyScalar(0.25)
        const n = normals[i].crossVectors(d.sub(a), c.sub(b))
        panels[i].set(point.x, point.y, point.z, n.length() * 0.5)
        n.normalize()
        const color = energy[i].setRGB(0.23, 0.29, 0.49)
        for (const { incoming, color: light } of lit) {
          const amount = Math.max(0, n.dot(incoming)) * openness(incoming, Infinity)
          color.r += light.r * amount
          color.g += light.g * amount
          color.b += light.b * amount
        }
        if (first.w > 0) {
          direction.subVectors(center, point)
          const radius = direction.length()
          const flux =
            (first.w * length * Math.max(0, n.dot(direction.normalize())) * openness(direction, radius)) /
            (0.007 + radius * radius)
          color.r += fire.r * flux
          color.g += fire.g * flux
          color.b += fire.b * flux
        }
        color.multiply(thread).multiplyScalar(1 / Math.PI)
        i++
      }
  }
}
