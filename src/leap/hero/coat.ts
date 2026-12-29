import { imageMap } from '../../maps'
import * as T from 'three'
import { random } from '../../bow/art'
import undercoat from './undercoat.webp?url'

const smooth = T.MathUtils.smoothstep

export async function coatMap() {
  const map = await imageMap(undercoat)
  map.colorSpace = T.SRGBColorSpace
  map.wrapT = map.wrapS = T.MirroredRepeatWrapping
  map.anisotropy = 4
  return map
}

// Store the coat direction in each region's rest frame. The wrist and palm remain bare.
export function flightCoat(mesh: T.SkinnedMesh) {
  const g = mesh.geometry
  const { position: p, skinIndex: bone, skinWeight: weight } = g.attributes
  const anatomy = new T.BufferAttribute(new Float32Array(p.count * 4), 4)
  const region = mesh.skeleton.bones.map((b) =>
    b.name.startsWith('Wrist') || b.name.startsWith('Ankle') || b.name === 'Head' ? 0 : 1,
  )
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i) * 0.64279 - p.getZ(i) * 0.76604
    const z = p.getY(i) * 0.76604 + p.getZ(i) * 0.64279
    const w = weight.getX(i) * region[bone.getX(i)] + weight.getY(i) * region[bone.getY(i)]
    anatomy.setXYZW(i, x, y - 0.52, z, Math.max(0, Math.min(1, w)))
  }
  g.setAttribute('anatomy', anatomy)
}

export function coat(material: T.MeshStandardMaterial, map: T.Texture) {
  const apply = material.onBeforeCompile.bind(material)
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-short-coat'
  material.onBeforeCompile = (shader, renderer) => {
    apply(shader, renderer)
    shader.uniforms.undercoat = { value: map }
    const vary = 'varying vec4 pelage;\n'
    shader.vertexShader =
      vary +
      'attribute vec4 anatomy;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      pelage=anatomy;
    `,
      )
    shader.fragmentShader =
      vary +
      'uniform sampler2D undercoat;\n' +
      shader.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `
      {
        vec3 p = pelage.xyz;
        float sternum=(1.-smoothstep(.035,.224,abs(p.x)))*(1.-smoothstep(.025,.18,p.z));
        vec3 w = abs(cross(dFdx(p),dFdy(p)));
        w=w*w;
        w/=max(1.e-19,dot(w,vec3(1.)));
        vec3 track = p/.101 + vec3(.192,.379,.554);
        track.y += .23*abs(track.x) + .052*sin(3.54*track.x+track.z);
        vec3 nap=w.x*texture2D(undercoat,track.zy).rgb+w.y*texture2D(undercoat,track.xz).rgb+w.z*texture2D(undercoat,track.xy).rgb;
        float coatLevel=pelage.w*(.786-.42*sternum);
        float hairValue=dot(nap,vec3(.34,.53,.13));
        float shadow=clamp(dot(diffuseColor.rgb,vec3(.32,.51,.17))/.154,.09,1.19);
        vec3 tint=nap*mix(vec3(1.24,1.17,1.03),vec3(1.981,2.189,2.08),sternum);
        // Occlusion rises gently where the jaw shades the throat.
        float chin=(1.-smoothstep(.076,.123,abs(p.x)))*smoothstep(-.248,-.172,p.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,tint*shadow,coatLevel)*(1.-.32*chin);
        roughnessFactor=mix(roughnessFactor,.631-.26*hairValue,coatLevel);
        vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
        vec3 u=cross(ty,normal),v=cross(normal,tx);
        float det=dot(tx,u);
        float width=1.-smoothstep(.00043,.0024,max(length(tx),length(ty)));
        vec3 slope=(u*dFdx(hairValue)+v*dFdy(hairValue))*sign(det)/max(abs(det),1.e-14);
        normal=normalize(normal-clamp(slope*.00113,vec3(-.22),vec3(.22))*width*coatLevel);
      }
      #include <lights_physical_fragment>
    `,
      )
  }
  material.addEventListener('dispose', () => map.dispose())
}

// Place guard hairs on skin triangles by area. Each ribbon tapers towards its tip.
export function cheekHair(parent: T.Object3D, g: T.BufferGeometry, upright?: T.Matrix4) {
  const idx = g.index!
  const { position, normal, vanara } = g.attributes
  const world = new T.Matrix3().setFromMatrix4(upright ?? new T.Matrix4())
  const rng = random(61034)
  const root = new T.Vector3(),
    outward = new T.Vector3(),
    cross = new T.Vector3(),
    dir = new T.Vector3()
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    v = new T.Vector3()
  const tone = new T.Color(),
    tip = new T.Color(),
    n = new T.Vector3(),
    base = new T.Color(0x472414)
  const flight = !!upright
  const stages = flight ? 2 : 3
  const density = flight ? 69700 : 174000
  const vertices: number[] = [],
    normals: number[] = [],
    pigment: number[] = [],
    triangles: number[] = []
  function fibre(length: number, width: number, arch: number, hue: number, shade: number) {
    dir.addScaledVector(outward, -0.79 * dir.dot(outward)).normalize()
    cross.crossVectors(dir, outward).normalize()
    const wave = rng() - 0.5
    const weight = rng() * 0.73 + 0.43

    tip
      .setHex(0xc2824f)
      .lerp(gold, hue)
      .multiplyScalar(weight * shade)
    n.copy(outward)
      .addScaledVector(cross, 0.49 * wave)
      .normalize()
    for (let j = 0; j <= stages; j++) {
      const t = j / stages,
        id = vertices.length / 3
      const h = (0.03 + 0.97 * (1 - t ** 1.51)) * width * (flight ? 1.48 : 1)
      const bend = length * t * wave * 0.65 * Math.sin(3.47 * t)
      v.copy(root)
        .addScaledVector(dir, length * t)
        .addScaledVector(outward, arch * Math.sin(2.4 * t) - 0.00043)
      tone.copy(base).lerp(tip, 0.09 + 0.91 * Math.sqrt(t))
      for (const side of [-1, 1]) {
        vertices.push(
          v.x + cross.x * (bend + side * h),
          v.y + cross.y * (bend + side * h),
          v.z + cross.z * (bend + side * h),
        )
        normals.push(n.x, n.y, n.z)
        pigment.push(tone.r, tone.g, tone.b)
      }
      if (j < stages) triangles.push(id, id + 1, id + 2, id + 2, id + 1, id + 3)
    }
  }
  const gold = new T.Color(0xffdb96)
  for (let k = 0; k < idx.count; k += 3) {
    const i = idx.getX(k),
      j = idx.getX(k + 1),
      l = idx.getX(k + 2)
    const h = vanara.getY(i),
      x = Math.abs(vanara.getX(i)),
      z = vanara.getZ(i)
    if (h < 0.024 || h > 0.232 || x > 0.105 || z > 0.018) continue
    a.fromBufferAttribute(position, i)
    b.fromBufferAttribute(position, j).sub(a)
    c.fromBufferAttribute(position, l).sub(a)
    const area = v.crossVectors(b, c).length() * 0.5
    const count = Math.floor(area * density + rng())
    for (let m = 0; m < count; m++) {
      const u = Math.sqrt(rng()),
        v1 = u * rng(),
        v2 = u - v1
      root.copy(a).addScaledVector(b, v1).addScaledVector(c, v2)
      if (upright) root.applyMatrix4(upright)
      const y = root.y,
        r = Math.abs(root.x),
        side = Math.sign(root.x),
        f = -root.z
      const brow =
        smooth(r, 0.012, 0.019) * (1 - smooth(r, 0.056, 0.069)) * smooth(y, 0.167, 0.175) * (1 - smooth(y, 0.179, 0.19))
      const temple = smooth(r, 0.042, 0.057) * smooth(f, -0.012, 0.046) * (1 - smooth(r, 0.074, 0.088))
      const beard = (1 - smooth(y, 0.049, 0.073)) * smooth(f, 0.043, 0.096)
      const cheek = (1 - smooth(y, 0.128, 0.146)) * smooth(r, 0.035, 0.052) * smooth(f, 0.056, 0.093)
      const chin = Math.max(beard, temple, cheek) * smooth(y, 0.027, 0.049) * (1 - smooth(y, 0.156, 0.208))
      const crest =
        smooth(y, 0.177, 0.199) * (1 - smooth(y, 0.214, 0.233)) * smooth(f, -0.006, 0.074) * smooth(r, 0.013, 0.026)
      const given = Math.max(chin, brow, crest)
      if (given < rng()) continue
      outward
        .fromBufferAttribute(normal, i)
        .multiplyScalar(1 - u)
        .addScaledVector(v.fromBufferAttribute(normal, j), v1)
        .addScaledVector(v.fromBufferAttribute(normal, l), v2)
        .applyMatrix3(world)
        .normalize()
      if (outward.dot(root) < -0.2) continue
      const wave = Math.sin(256 * r + 208 * y + 39 * f) + 0.48 * Math.cos(69 * r + 347 * f)
      const fine = rng()
      if (brow > chin && brow > crest) {
        dir.set(side, 0.51 - 8 * r + 0.13 * wave, 0.18 + 0.17 * rng())
        fibre(0.004 + 0.008 * fine, 0.000055 + 0.000108 * rng(), 0.001 + 0.0013 * rng(), 0.03, 0.48)
      } else if (crest > chin) {
        dir.set(side * (0.32 + 0.21 * wave), 0.91, 1.13 + 0.33 * rng())
        fibre(0.012 + 0.022 * fine, 0.000061 + 0.000219 * rng(), 0.002 + 0.0024 * rng(), 0, 0.36)
      } else {
        const jaw = 1 - smooth(y, 0.051, 0.111)
        const length = (0.011 + 0.023 * fine + 0.006 * wave) * (1 - 0.54 * jaw)
        const tint = 0.151 + 0.37 * rng() - 0.136 * jaw
        dir.set(side * (0.76 - 0.97 * jaw + 0.26 * wave), -0.75 - 0.26 * wave, 0.34 + 0.38 * wave - 0.18 * jaw)
        fibre(length, 0.000087 + 0.000224 * rng(), length * (0.18 + 0.23 * rng()), tint, 0.611)
      }
    }
  }
  const geo = new T.BufferGeometry().setIndex(triangles)
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(pigment, 3))
  const hair = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.789 }))
  hair.name = 'Hanuman · cheek coat'
  if (upright) hair.rotation.x = -Math.atan2(upright.elements[6], upright.elements[5])
  hair.receiveShadow = true
  parent.add(hair)
}

// Keep the shoulder edge soft in side light. The shafts follow the same bind pose as the underlying arms.
export function guardHairs(skin: T.SkinnedMesh) {
  const { geometry: g, skeleton } = skin
  const { anatomy: h, position, normal, skinIndex, skinWeight } = g.attributes
  const index = g.index!
  const rng = random(22187)
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    root = new T.Vector3(),
    out = new T.Vector3()
  const direction = new T.Vector3(),
    side = new T.Vector3(),
    tip = new T.Vector3()
  const points: number[] = [],
    colour: number[] = [],
    normals: number[] = [],
    joints: number[] = [],
    weights: number[] = []
  for (let k = 0; k < index.count; k += 3) {
    const i = index.getX(k),
      j = index.getX(k + 1),
      l = index.getX(k + 2)
    const region = Math.abs(h.getX(i))
    if (h.getW(i) < 0.87 || region < 0.157 || h.getY(i) < -0.61) continue
    a.fromBufferAttribute(position, i)
    b.fromBufferAttribute(position, j).sub(a)
    c.fromBufferAttribute(position, l).sub(a)
    const count = Math.floor(side.crossVectors(b, c).length() * 7600 + rng())
    for (let m = 0; m < count; m++) {
      const u = Math.sqrt(rng()),
        v = u * rng()
      root
        .copy(a)
        .addScaledVector(b, v)
        .addScaledVector(c, u - v)
      out
        .fromBufferAttribute(normal, i)
        .multiplyScalar(1 - u)
        .addScaledVector(side.fromBufferAttribute(normal, j), v)
        .addScaledVector(side.fromBufferAttribute(normal, l), u - v)
        .normalize()
      const sign = Math.sign(h.getX(i))
      direction.set(sign * (0.51 + 0.33 * Math.sin(h.getY(i) * 118)), -0.94, 0.46 * (rng() - 0.45))
      direction.addScaledVector(out, -direction.dot(out)).normalize()
      side
        .crossVectors(direction, out)
        .normalize()
        .multiplyScalar(0.00015 + 0.00016 * rng())
      const length = 0.004 + 0.007 * rng()
      tip
        .copy(root)
        .addScaledVector(direction, length)
        .addScaledVector(out, 0.21 * length + 0.0015 * rng())
      root.addScaledVector(out, -0.00042)
      points.push(
        root.x - side.x,
        root.y - side.y,
        root.z - side.z,
        root.x + side.x,
        root.y + side.y,
        root.z + side.z,
        tip.x,
        tip.y,
        tip.z,
      )
      const value = 0.235 + 0.218 * rng()
      for (let offset = 0; offset < 3; offset++) {
        const light = value * (offset === 2 ? 1.51 : 0.89)
        normals.push(out.x, out.y, out.z)
        colour.push(light, 0.417 * light, 0.159 * light)
        joints.push(skinIndex.getX(i), skinIndex.getY(i), skinIndex.getZ(i), skinIndex.getW(i))
        weights.push(skinWeight.getX(i), skinWeight.getY(i), skinWeight.getZ(i), skinWeight.getW(i))
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colour, 3))
  geo.setAttribute('skinIndex', new T.Uint8BufferAttribute(joints, 4))
  geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  const fur = new T.SkinnedMesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.721 }))
  fur.name = 'Hanuman · shoulder coat'
  fur.receiveShadow = true
  fur.bind(skeleton, skin.bindMatrix)
  skin.parent!.add(fur)
}
