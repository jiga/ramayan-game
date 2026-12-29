import * as T from 'three'
import { vertexNormals } from '../../bow/shape'

const { smoothstep } = T.MathUtils

/** Add local volume to the scan under load. Preserve the broad resting shape at zero effort. */
export function fitMuscles(mesh: T.SkinnedMesh) {
  const geometry = mesh.geometry
  const p = geometry.getAttribute('position')
  const n = geometry.getAttribute('normal')
  const joints = geometry.getAttribute('skinIndex')
  const weights = geometry.getAttribute('skinWeight')
  const shapes = Array.from({ length: 3 }, () => new Float32Array(p.count * 3))
  const bones = mesh.skeleton.bones
  const bind = bones.map((_, i) => new T.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i]).negate())
  const distal = bones.map((bone) => bones.findIndex((other) => other.parent === bone))
  const point = new T.Vector3()
  const axis = new T.Vector3()
  const sideNormal = new T.Vector3()

  for (let i = 0; i < p.count; i++) {
    const id = joints.getX(i)
    const name = bones[id].name
    point.fromBufferAttribute(p, i)
    const side = point.x < 0 ? 0 : 1
    // The initial scan already leans 50 degrees. Use its upright coordinates for rib and scapula masks.
    const y = point.y * 0.643 - point.z * 0.766
    const z = point.y * 0.766 + point.z * 0.643
    const x = Math.abs(point.x)
    const core = smoothstep(y, -0.04, 0.106) * (1 - smoothstep(y, 0.245, 0.329)) * (1 - smoothstep(x, 0.125, 0.215))
    const lat = core * smoothstep(z, 0.039, 0.113) * smoothstep(x, 0.006, 0.077)
    const breathing = core * (0.0027 + 0.0015 * (1 - smoothstep(z, 0.06, 0.17)))
    let flex = 0.006 * lat * smoothstep(x, 0.068, 0.143)
    if (name.startsWith('Shoulder') || name.startsWith('Elbow')) {
      const lead = name.startsWith('Shoulder')
      axis.subVectors(bind[distal[id]], bind[id])
      const u = point.sub(bind[id]).dot(axis) / axis.lengthSq()
      // Avoid the rigid armlets. The biceps and forearm swell between the bands.
      const volume = lead
        ? 0.0088 * smoothstep(u, -0.056, 0.14) * (1 - smoothstep(u, 0.196, 0.335)) +
          0.006 * smoothstep(u, 0.62, 0.71) * (1 - smoothstep(u, 0.74, 0.898))
        : 0.0059 * smoothstep(u, 0.025, 0.207) * (1 - smoothstep(u, 0.284, 0.497))
      flex += volume * weights.getX(i)
    }
    sideNormal.fromBufferAttribute(n, i)
    point
      .copy(sideNormal)
      .multiplyScalar(flex)
      .toArray(shapes[side], i * 3)
    sideNormal.multiplyScalar(breathing).toArray(shapes[2], i * 3)
  }
  geometry.morphTargetsRelative = true
  geometry.morphAttributes.position = shapes.map((a) => new T.BufferAttribute(a, 3))
  const rest = new T.BufferGeometry().setIndex(geometry.getIndex())
  const positions = p.clone() as T.BufferAttribute
  rest.setAttribute('position', positions)
  vertexNormals(rest)
  const neutral = rest.getAttribute('normal').array.slice()
  geometry.morphAttributes.normal = shapes.map((delta) => {
    for (let i = 0; i < delta.length; i++) positions.array[i] = p.array[i] + delta[i]
    vertexNormals(rest)
    const diff = new Float32Array(neutral.length)
    const moved = rest.getAttribute('normal').array
    for (let i = 0; i < diff.length; i++) diff[i] = moved[i] - neutral[i]
    return new T.BufferAttribute(diff, 3)
  })
  mesh.updateMorphTargets()
}

/** Fine directional highlights follow the strands. The same weave covers the garment and loose ends. */
export function shade(base: T.MeshStandardMaterial) {
  const kind = base.name
  const dark = kind === 'Hair' || kind === 'Mane'
  const hair = kind === 'Fur' || dark
  const cloth = kind === 'Vermilion' || kind === 'Saffron'
  const skin = kind === 'Skin'
  if (!hair && !cloth && !skin) return base.clone()
  const material = new T.MeshPhysicalMaterial({
    name: base.name,
    side: base.side,
    color: base.color,
    map: base.map,
    vertexColors: base.vertexColors,
    metalness: base.metalness,
    metalnessMap: base.metalnessMap,
    roughness: base.roughness,
    roughnessMap: base.roughnessMap,
    normalMap: base.normalMap,
    normalScale: base.normalScale,
    sheen: dark ? 0.06 : hair ? 0.22 : cloth ? 0.36 : 0.106,
    sheenColor: hair ? 0xe79760 : cloth ? 0xff7840 : 0xff9565,
    sheenRoughness: hair ? 0.62 : cloth ? 0.46 : 0.74,
    anisotropy: dark ? 0.15 : hair ? 0.55 : 0,
    anisotropyRotation: Math.PI * 0.5,
  })
  if (hair) {
    material.roughness *= dark ? 1.237 : 1.171
    material.specularIntensity = dark ? 0.318 : 0.49
    material.normalScale.multiplyScalar(0.75)
    material.color.multiplyScalar(dark ? 1.61 : 0.98)
  }
  if (skin) {
    material.color.multiplyScalar(1.054)
    material.normalScale.multiplyScalar(0.93)
    material.specularIntensity = 0.67
  }
  for (const map of [material.map, material.normalMap, material.roughnessMap]) if (map) map.anisotropy = 4
  // Scatter incident sunlight according to the material. The same shadow test gates all three responses.
  const scattering = cloth
    ? `
      float transmit = pow(max(0.,-nl),1.4);
      light.directDiffuse+=body.diffuseColor*source.color*vec3(.278,.136,.069)*transmit;
  `
    : skin
      ? `
      vec3 range=vec3(.16,.072,.044);
      vec3 shoulder=.5*(nl+sqrt(nl*nl+range*range))-max(0.,nl);
      light.directDiffuse+=BRDF_Lambert(body.diffuseColor)*source.color*shoulder;
      float rim=pow(1.-clamp(dot(N,V),0.,1.),3.)*pow(max(0.,-dot(V,source.direction)),5.);
      light.directDiffuse+=rim*source.color*vec3(.312,.091,.016)*smoothstep(-.72,.16,nl);
  `
      : `
      float sheen=clamp(dot(strand,normalize(source.direction+V)), -1., 1.);
      float glint=pow(1.-sheen*sheen,18.)*(.32+.68*max(0.,nl));
      light.directSpecular+=${dark ? 'vec3(.012,.009,.005)' : 'vec3(.051,.027,.013)'}*glint*source.color;
  `
  material.customProgramCacheKey = () => kind
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_physical_pars_fragment>',
      `
      #include <lights_physical_pars_fragment>
      ${hair ? 'vec3 strand;' : ''}
      void sunOnBody(const in IncidentLight source,const in vec3 P,const in vec3 N,const in vec3 V,
        const in vec3 coat,const in PhysicalMaterial body,inout ReflectedLight light) {
          RE_Direct_Physical(source,P,N,V,coat,body,light);
          float nl=dot(N,source.direction);
          ${scattering}
      }
      #undef RE_Direct
      #define RE_Direct sunOnBody
    `,
    )
    if (hair)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      strand=normalize(tbn[1]);
      float filament=vMapUv.x*163.+.43*sin(11.*vMapUv.y+18.*vMapUv.x);
      float groove=(1.-smoothstep(1.,4.,fwidth(filament)))*sin(filament);
      diffuseColor.rgb*=1.+.31*groove;
      roughnessFactor+=.052*groove;
    `,
      )
  }
  return material
}
