import * as T from 'three'
import { random } from '../../../bow/art'
import { clamp, ease } from '../route'
import { face } from '../../../rama/head/face'
import { portrait as neutral } from '../../../rpg/hero/portrait'
import complexion from './complexion.webp?url'
import rest from './face.bin?url'
import visibility from './light.bin?url'

export const skin = 0xa76d53

// Each lash follows the skin triangle beneath its root. Use the same attachment during a blink.
function lashes(face: T.BufferGeometry) {
  const p = face.attributes.position,
    motion = face.morphAttributes.position![0],
    index = face.index!.array
  const candidates: number[] = []
  for (let i = 0; i < index.length; i += 3) {
    const id = index[i],
      x = Math.abs(p.getX(id))
    if (x > 0.017 && x < 0.052 && Math.abs(p.getY(id)) < 0.01 && p.getZ(id) < 0.013) candidates.push(i)
  }
  const rng = random(532)
  const points: number[] = [],
    blink: number[] = [],
    triangles: number[] = []
  for (const side of [-1, 1])
    for (const top of [false, true]) {
      const count = top ? 95 : 33
      for (let j = 0; j < count; j++) {
        const u = (j + 0.15 + 0.7 * rng()) / count
        const s = top ? 1.786 * u - 0.803 : 1.59 * u - 0.627
        const arc = Math.sqrt(1 - s * s)
        const x = side * (0.0332 + 0.01156 * s)
        const y =
          0.00085 +
          0.00114 * s -
          0.0003 * s * s +
          (top ? 0.00364 : -0.00364) * arc +
          (top ? 0.00061 : -0.00053) * (0.67 + 0.57 * rng())
        let z = 1,
          dy = 0,
          dz = 0
        for (const k of candidates) {
          const a = index[k],
            b = index[k + 1],
            c = index[k + 2]
          const u0 = p.getX(a),
            v0 = p.getY(a)
          const ux = p.getX(b) - u0,
            uy = p.getY(b) - v0,
            vx = p.getX(c) - u0,
            vy = p.getY(c) - v0
          const area = ux * vy - uy * vx
          if (Math.abs(area) < 1e-13) continue
          const f = ((x - u0) * vy - (y - v0) * vx) / area
          const g = ((y - v0) * ux - (x - u0) * uy) / area
          if (f < 0 || g < 0 || f + g > 1) continue
          const h = 1 - f - g
          const q = p.getZ(a) * h + p.getZ(b) * f + p.getZ(c) * g
          if (q >= z) continue
          z = q
          dy = motion.getY(a) * h + motion.getY(b) * f + motion.getY(c) * g
          dz = motion.getZ(a) * h + motion.getZ(b) * f + motion.getZ(c) * g
        }
        if (z === 1) continue
        const width = (top ? 0.00009 : 0.000049) * (0.51 + 0.68 * rng())
        const length = (top ? 0.0071 : 0.0025) * (0.46 + 0.57 * Math.sin(u * 2.58)) * (0.52 + 0.71 * rng())
        const fan = side * (0.18 + 0.56 * s + 0.443 * (rng() - 0.5))
        const curl = (top ? 0.422 : -0.284) + 0.35 * (rng() - 0.5)
        for (let n = 0; n <= 5; n++) {
          const t = n / 5,
            r = width * (1 - t * t)
          const len = length * t
          const k = points.length / 3
          for (const edge of [-1, 1]) {
            points.push(
              x + fan * len + edge * r,
              y + len * ((top ? -0.096 : -0.43) + curl * t),
              z + 0.00015 - len * (0.95 - 0.28 * t),
            )
            blink.push(0, dy - len * (top ? 0.44 : 0.013), dz + len * (top ? 0.147 : 0))
          }
          if (n > 0) triangles.push(k - 2, k - 1, k, k, k - 1, k + 1)
        }
      }
    }
  const g = new T.BufferGeometry()
  g.setIndex(triangles)
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.computeVertexNormals()
  g.morphTargetsRelative = true
  g.morphAttributes.position = [new T.Float32BufferAttribute(blink, 3)]
  return g
}

// Broader red response at the edge of a shadow. Maintain neutral light where the surface faces the source.
export function skinLight(shader: T.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_physical_pars_fragment>',
    `
    #include <lights_physical_pars_fragment>
    void scatterSita(const in IncidentLight incident, const in vec3 P, const in vec3 N,
      const in vec3 V, const in vec3 coat, const in PhysicalMaterial tissue,
      inout ReflectedLight result) {
      RE_Direct_Physical(incident,P,N,V,coat,tissue,result);
      float n=dot(incident.direction,N);
      vec3 radius2=vec3(.096,.036,.017);
      vec3 soft=(n+sqrt(n*n+radius2))/(1.+sqrt(1.+radius2));
      result.directDiffuse+=incident.color*BRDF_Lambert(tissue.diffuseColor)*(soft-max(0.,n));
    }
    #undef RE_Direct
    #define RE_Direct scatterSita
  `,
  )
}

const bell = (x: number, c: number, width: number) => Math.exp(-(((x - c) / width) ** 2))

// The original blink overlaps at the centre of Sita's lids. Relax the closed seam before it moves.
function closeLids(g: T.BufferGeometry) {
  const p = g.attributes.position,
    blink = g.morphAttributes.position![0]
  const q = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
  const active: number[] = [],
    weights = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + blink.getX(i),
      y = p.getY(i) + blink.getY(i),
      z = p.getZ(i) + blink.getZ(i)
    q.setXYZ(i, x, y, z)
    const value = 0.56 * bell(Math.abs(x), 0.033, 0.01) * bell(y, -0.00174, 0.00179) * bell(z, -0.00063, 0.0019)
    if (value > 1e-7) {
      weights[i] = value
      active.push(i)
    }
  }
  const links: number[] = [],
    count = new Uint8Array(p.count)
  const triangles = g.index!.array
  for (let i = 0; i < triangles.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const id = triangles[i + j]
      if (weights[id] > 0) {
        links.push(3 * id, 3 * triangles[i + ((j + 1) % 3)])
        count[id]++
      }
    }
  }
  const sum = new Float32Array(q.array.length)
  for (let pass = 0; pass < 8; pass++) {
    sum.fill(0)
    for (let k = 0; k < links.length; k += 2) {
      for (let j = 0; j < 3; j++) sum[links[k] + j] += q.array[links[k + 1] + j]
    }
    for (const i of active)
      for (let j = 3 * i; j < 3 * i + 3; j++) q.array[j] += weights[i] * (sum[j] / count[i] - q.array[j])
  }
  return q
}

function expression(g: T.BufferGeometry, slot: number, pose: T.BufferAttribute) {
  const changed = new T.BufferGeometry()
  changed.setAttribute('position', pose)
  changed.setIndex(g.index)
  changed.computeVertexNormals()
  const points = new T.BufferAttribute(new Float32Array(pose.count * 3), 3)
  const normals = new T.BufferAttribute(new Float32Array(pose.count * 3), 3)
  for (let i = 0; i < points.array.length; i++) {
    points.array[i] = pose.array[i] - g.attributes.position.array[i]
    normals.array[i] = changed.attributes.normal.array[i] - g.attributes.normal.array[i]
  }
  g.morphAttributes.position![slot] = points
  g.morphAttributes.normal![slot] = normals
  changed.dispose()
}

// The scan keeps its own jaw, pigmentation and exposure. Both poses use the same eye rig.
export async function sculpt(skull: T.Group, grain: T.Texture | null, grove: boolean, royal: boolean) {
  const paint = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.508,
    bumpMap: grain,
    bumpScale: 0.00018,
  })
  const actor = await face(skull, {
    ...neutral,
    rest,
    visibility,
    complexion,
    skin: (atlas) => {
      atlas.colorSpace = T.SRGBColorSpace
      atlas.anisotropy = 8
      paint.map = atlas
      return paint
    },
  })
  const { head } = actor
  head.name = 'Sita · face and neck'
  paint.addEventListener('dispose', actor.dispose)
  const { position: p, cavity, uv } = head.geometry.attributes
  const rgb = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
  // Only Sita moves this jaw. The archer may still read the original expression from the shared file.
  const openJaw = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
  const cheeks = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
  const colour = new T.Color()
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i),
      x = Math.abs(px),
      y = p.getY(i),
      z = p.getZ(i)
    const cheek = bell(x, 0.037, 0.023) * bell(y, -0.029, 0.022)
    const socket = bell(x, 0.032, 0.018) * bell(y, 0.001, 0.012)
    const nose = bell(x, 0.01, 0.014) * bell(y, -0.035, 0.011)
    const chin = bell(x, 0, 0.043) * bell(y, -0.099, 0.027)
    const front = 1 - ease((z - 0.011) / 0.032)
    const fatigue = grove ? 0.072 * bell(y, -0.01, 0.009) * bell(x, 0.033, 0.015) : 0
    const value = 1 - (0.093 * chin + 0.048 * socket + fatigue) * front
    const opening = -y - 0.06157 + 0.00166 * ease((x - 0.005) / 0.012)
    const lower = ease((opening + 0.0008) / 0.0016)
    const weight = lower * (1 - ease((x - 0.012) / 0.021)) * (1 - ease((z - 0.006) / 0.025)) * ease((y + 0.115) / 0.025)
    const d = weight * (0.0041 - 0.0012 * ease(opening / 0.037))
    openJaw.setXYZ(i, px, y - d, z + 0.37 * d)
    // The lip corners lift and widen with the cheeks. Leave the margins of the eyelids fixed.
    const corner = front * bell(x, 0.023, 0.014) * bell(y, -0.061, 0.013)
    const muscle = cheek * front * ease((-y - 0.009) / 0.015)
    const pull = 1 + 0.096 * Math.sign(px)
    cheeks.setXYZ(
      i,
      px + pull * Math.sign(px) * (0.0019 * corner + 0.00084 * muscle),
      y + pull * (0.00246 * corner + 0.00168 * muscle),
      z + 0.00098 * corner - 0.00126 * muscle,
    )
    const access = cavity.getX(i)
    const warm = front * ((grove ? 0.04 : 0.11) * cheek + 0.06 * nose)
    const shade = 0.38 + 0.62 * access
    colour.setHex(skin).multiplyScalar(shade * value * (grove ? 0.919 : 1))
    rgb.setXYZ(i, colour.r * (1 + warm * 0.45), colour.g * (1 - warm * 0.64), colour.b * (1 - warm * 0.48))
    uv.setXY(i, (px - 0.56 * z) * 19.7, (y + 0.42 * z) * 19.7)
  }
  head.geometry.setAttribute('color', rgb)
  expression(head.geometry, 0, closeLids(head.geometry))
  expression(head.geometry, 1, openJaw)
  expression(head.geometry, 2, cheeks)
  head.updateMorphTargets()
  // The pigment follows the jaw. The eyelids and lips keep their own relief.
  paint.onBeforeCompile = (shader) => {
    skinLight(shader)
    const sample = 'varying vec3 restPoint; varying float exposure;\n'
    shader.vertexShader =
      sample +
      'attribute float cavity;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nrestPoint=position; exposure=cavity;',
      )
    shader.fragmentShader =
      sample +
      shader.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float x=abs(restPoint.x);
      float y=restPoint.y;
      float z=restPoint.z;
      float front=1.-smoothstep(.016,.054,z);
      float mouth=1.-smoothstep(.011,.024,abs(y+.0616));
      float upper=1.-smoothstep(.031,.049,x);
      float wing=1.-smoothstep(.012,.019,abs(y+.039));
      float nose=wing*(1.-smoothstep(.012,.025,x));
      // Map the brow, nostril, vermilion line and chin to separate rows in the skin scan.
      float row=550.-y*6024.+15.*smoothstep(.017,.042,-y)+21.*smoothstep(.042,.061,-y);
      row+=mix(5.4,-2.4,smoothstep(.012,.052,x))*smoothstep(.008,.015,y)*(1.-smoothstep(.023,.035,y));
      row+=11.*smoothstep(.056,.071,-y)+4.*smoothstep(.068,.092,-y);
      row+=mouth*upper*6.8*smoothstep(.006,.020,x);
      float col=629.-restPoint.x*(6050.-490.*nose-229.*mouth*upper-320.*smoothstep(.038,.069,x));
      // Map each lid from the edge of its actual opening. Keep the pigment on the folds during a blink.
      float span=(x-.03320)/.01156;
      float local=clamp(span,-1.,1.);
      float aperture=sqrt(max(0.,1.-local*local));
      float margin=y-.00085-.00114*local+.0003*local*local;
      float canthus=1.-smoothstep(.915,1.125,abs(span));
      float orbital=1.-smoothstep(.0117,.022,abs(x-.0332));
      float lid=orbital*(1.-smoothstep(.004,.017,abs(margin)));
      float weight=orbital*(1.-smoothstep(.006,.018,abs(margin)));
      float toTop=margin-.00364*aperture;
      float toBottom=margin+.00364*aperture;
      float bottom=571.-5.1*local+22.8*aperture-5590.*toBottom;
      float top=564.-6.1*local-46.3*aperture-5270.*toTop;
      float line=mix(bottom,top,smoothstep(-.0006,.0006,margin));
      col=mix(col,628.-sign(restPoint.x)*(194.+92.4*span),weight);
      row=mix(row,line,weight);
      vec2 sampleUV=vec2(col,1254.-row)/1254.;
      vec3 pigment=texture2D(map,sampleUV).rgb;
      float outer=(1.-smoothstep(.056,.071,x))*(1.-smoothstep(.058,.075,y))*smoothstep(-.105,-.093,y);
      float level=front*outer;
      // Preserve the natural asymmetry of both brows and the fine skin between the hairs.
      vec3 albedo=clamp(pigment/vec3(.550,.253,.166),vec3(.019),vec3(1.98));
      float brow=orbital*smoothstep(.010,.015,y)*(1.-smoothstep(.022,.028,y));
      float lips=(1.-smoothstep(.019,.027,x))*(1.-smoothstep(.005,.013,abs(y+.0616)))*front;
      float fold=smoothstep(.003,.008,-margin)*(1.-smoothstep(.009,.019,-margin))*orbital;
      albedo*=1.+.249*fold+.126*nose;
      float rim=length(vec3(x-.03226,y-.001,z-.01302))-.01413;
      // No colour from the iris belongs on the eyelids.
      float eye=canthus*(1.-smoothstep(-.00044,.00088,rim));
      vec3 eyelid=mix(vec3(.83,.65,.59),vec3(.669,.465,.407),smoothstep(-.003,.004,margin));
      albedo=mix(albedo,eyelid,eye);
      albedo=mix(albedo,vec3(.845,.783,.742),fold*.37);
      albedo=mix(albedo,vec3(.83,.712,.65),lid*.28);
      albedo=mix(albedo,vec3(.575,.289,.348),lips*.176);
      float duct=(1.-smoothstep(.0021,.0048,distance(vec2(x,y),vec2(.02013,-.00254))))*front;
      albedo=mix(albedo,vec3(.808,.539,.457),duct);
      diffuseColor.rgb*=mix(vec3(1.),albedo,level*mix(.91,.996,max(brow,lips)));
      float ear=smoothstep(.064,.075,x)*(1.-smoothstep(.008,.021,y))*smoothstep(-.055,-.033,y);
      ear*=smoothstep(.026,.055,z)*(1.-smoothstep(.117,.139,z));
      vec2 earUV=vec2(628.-sign(restPoint.x)*(460.+(z-.053)*1430.),699.+y*6120.)/1254.;
      vec3 cartilage=clamp(texture2D(map,earUV).rgb/vec3(.463,.195,.116),vec3(.36),vec3(1.47));
      diffuseColor.rgb*=mix(vec3(1.),cartilage*vec3(1.11,.91,.83),ear*.71);
      float arch = y+.06142-.00183*smoothstep(.006,.018,x)+.00042*(1.-smoothstep(.0,.007,x));
      float seam=(1.-smoothstep(.0,.0015,abs(arch)))*front*(1.-smoothstep(.008,.026,x));
      float kohl=1.-smoothstep(.00019,.00146,abs(toTop-.00027));
      float edge=canthus*front;
      float wet=(1.-smoothstep(.00024,.00098,abs(rim)))*step(margin,0.)*edge;
      float punctum=(1.-smoothstep(.43,1.,length(vec2((x-.0214)/.00318,(y+.0014)/.00189))))*front;
      diffuseColor.rgb *= 1.-.46*kohl*edge;
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.47,.62,.73),max(.68*wet,punctum));
      float hairline=smoothstep(.046,.079,y)+smoothstep(.052,.071,x)*smoothstep(.008,.034,y);
      float throat=smoothstep(.016,.047,z)*smoothstep(.078,.116,-y);
      float chinShade=(1.-smoothstep(.105,.159,-y))*throat;
      float clavicle=.103-.955*z;
      float height=y+.137+.032*clavicle/max(.01,length(vec2(x*.952,clavicle)));
      float contact=(1.-smoothstep(-.002,.011,height))*smoothstep(.099,.127,-y);
      diffuseColor.rgb*=mix(vec3(1.),vec3(1.13,.911,.886),lips);
      diffuseColor.rgb*=1.-.124*seam-.029*lid*front-.21*min(hairline,1.)-.307*chinShade;
      float mottle=texture2D(bumpMap,vBumpMapUv*.077).r-.529;
      float pore=texture2D(bumpMap,vBumpMapUv*.56).r-.539;
      diffuseColor.rgb*=vec3(1.)+vec3(.257,.302,.344)*mottle+vec3(.371,.283,.289)*pore;
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
       #include <roughnessmap_fragment>
       roughnessFactor=clamp(roughnessFactor+.045*lid-.074*lips-.057*nose+.044*throat+.15*mottle+.19*pore-.41*max(wet,punctum)+.209*seam,.125,.73);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      // Preserve the direction of small creases as the cheek turns into the light.
      vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
      vec3 a=cross(dy,normal),b=cross(normal,dx);
      float det=dot(dx,a);
      float detail=log(max(.035,dot(pigment,vec3(.30,.58,.12))));
      vec3 slope=(a*dFdx(detail)+b*dFdy(detail))*sign(det)/max(abs(det),1.e-13);
      float response=1.-smoothstep(.00065,.0019,max(length(dx),length(dy)));
      normal=normalize(normal-level*(1.-eye)*(1.-.68*max(lid,max(brow,lips)))*response*clamp(.000147*slope,vec3(-.16),vec3(.16)));
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      outgoingLight-=min(outgoingLight,reflectedLight.directSpecular+reflectedLight.indirectSpecular)*max(.94*(1.-exposure),.96*seam);
      outgoingLight*=1.-.257*seam-.55*contact;
      outgoingLight+=max(wet,punctum)*vec3(.124,.085,.074)*(.54+pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.));
      #include <opaque_fragment>
    `,
        )
  }
  let lashMotion: number[] = []
  skull.traverse((n) => {
    if (n instanceof T.Mesh) {
      n.castShadow = n.receiveShadow = true
      n.name = n.name.replace('Rama', 'Sita')
      if (n.name.includes('brows')) {
        n.geometry.dispose()
        n.geometry = lashes(head.geometry)
        n.updateMorphTargets()
        lashMotion = n.morphTargetInfluences!
        n.material.color.setHex(0x321c13)
      }
    }
  })
  const aim = new T.Vector3()
  let last = 0
  return {
    position: p,
    animate(t: number, bow: number, lookAt: T.Vector3 | undefined, talk: number) {
      if (lookAt) {
        skull.worldToLocal(aim.copy(lookAt))
        aim.y -= 0.001
        aim.z -= 0.013
        aim.normalize()
      } else aim.set(0.024 * Math.sin(t * 1.226), 0.036 - 0.081 * bow, -1)
      actor.update(clamp(t - last, 0, 1 / 30), t, 0, 0, aim)
      last = t
      const pose = head.morphTargetInfluences!
      const lift = grove ? -0.063 : -0.017
      pose[0] = (1 + lift) * Math.max(pose[0], ease((bow - 0.32) / 0.53)) - lift
      lashMotion[0] = pose[0]
      const syllable = 0.4 + 0.27 * Math.sin(t * 15.5) + 0.21 * Math.sin(t * 23.8) + 0.096 * Math.sin(t * 4.21)
      pose[1] = talk * syllable * ease(0.85 + 0.86 * Math.sin(2.76 * t))
      const warmth = grove ? 0.023 : royal ? 0.652 : 0.376
      pose[2] =
        (warmth + 0.091 * Math.sin(t * 1.79 + 0.42 * Math.sin(t * 1.124))) * (1 - 0.741 * bow) +
        talk * (0.117 + 0.18 * Math.sin(t * 4.01))
    },
  }
}
