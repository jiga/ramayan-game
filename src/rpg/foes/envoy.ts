import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { eyeMap, expression, flightTilt, gaze } from '../../leap/hero/expression'
import { crest } from '../../leap/hero/mission'
import { cheekHair } from '../../leap/hero/coat'
import { characterPigment, pigment } from '../../leap/hero/portrait'
import { shade } from '../../leap/hero/surface'
import { skinBend } from '../../rama/skin'
import { vec } from '../../bow/art'
import { tail } from './tail'
import original from '../../leap/hero/hanuman.glb?url'

// The two poses share the same 128 samples around the neck. A UV seam can split one point in two.
function collar(g: T.BufferGeometry, border: Set<number>, slots: Map<number, number>, source: T.Mesh, neck: T.Group) {
  const { position: p, normal: n } = g.attributes
  const base = source.geometry.attributes.position
  const unit = source.geometry.attributes.normal
  const shared = new Map<string, number[]>()
  const a = vec()
  const common = Array.from({ length: p.count }, (_, i) => {
    if (p.getY(i) > 0.105 || p.getZ(i) < -0.128) return i
    const key = a.fromBufferAttribute(p, i).toArray().join()
    const group = shared.get(key) ?? []
    group.push(i)
    shared.set(key, group)
    return group[0]
  })
  const rim = new Set<number>()
  for (const vertex of border) {
    const i = slots.get(vertex)
    if (i !== undefined) rim.add(common[i])
  }
  const angle = (i: number) => Math.atan2(p.getZ(i), p.getX(i))
  const from = Array.from(shared.values())
    .filter((group) => rim.has(group[0]))
    .sort(([i], [j]) => angle(i) - angle(j))
  const target: number[] = []
  for (let i = 0; i < base.count; i++) if (base.getY(i) < -0.12599) target.push(i)
  if (target.length !== from.length || target.length !== 128) throw Error('Check the two neck loops on Hanuman.')
  const at = (i: number) => Math.atan2(base.getZ(i) - neck.position.z, base.getX(i) - neck.position.x)
  target.sort((a, b) => at(a) - at(b))
  const seam = new Map<number, number>()
  for (let j = 0; j < from.length; j++) {
    const id = target[j]
    a.fromBufferAttribute(base, id).sub(neck.position).divideScalar(neck.scale.x)
    for (const i of from[j]) {
      p.setXYZ(i, a.x, a.y, a.z)
      seam.set(i, id)
    }
  }
  // Distribute the shift into the lower throat, with the jaw and ears fixed.
  const adjacent = new Map<number, number[]>()
  const index = Array.from(g.index!.array, (i) => common[i])
  for (let k = 0; k < index.length; k += 3)
    for (let j = 0; j < 3; j++) {
      const i = index[k + j]
      if (p.getY(i) > 0.087 || p.getZ(i) < -0.099 || seam.has(i)) continue
      const list = adjacent.get(i) ?? []
      list.push(index[k + ((j + 1) % 3)])
      adjacent.set(i, list)
    }
  const b = vec()
  for (let pass = 0; pass < 39; pass++)
    for (const [i, neighbors] of adjacent) {
      a.setScalar(0)
      for (const j of neighbors) a.add(b.fromBufferAttribute(p, j))
      const mix =
        (1 - T.MathUtils.smoothstep(p.getY(i), 0.044, 0.087)) * T.MathUtils.smoothstep(p.getZ(i), -0.099, -0.068)
      a.divideScalar(neighbors.length).lerp(b.fromBufferAttribute(p, i), 1 - mix * 0.57)
      p.setXYZ(i, a.x, a.y, a.z)
    }
  const neckSurface = new T.BufferGeometry().setIndex(index).setAttribute('position', p)
  neckSurface.computeVertexNormals()
  for (const group of shared.values()) {
    const i = group[0]
    if (!adjacent.has(i)) continue
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(neckSurface.attributes.normal, i)
    for (const id of group) {
      p.setXYZ(id, a.x, a.y, a.z)
      n.setXYZ(id, b.x, b.y, b.z)
    }
  }
  neckSurface.dispose()
  const dye = source.geometry.attributes.color
  for (const [i, id] of seam) {
    n.setXYZ(i, unit.getX(id), unit.getY(id), unit.getZ(id))
    g.attributes.color.setXYZ(i, dye.getX(id), dye.getY(id), dye.getZ(id))
  }
  skinBend(g)
  for (const [i, id] of seam) g.attributes.skinBend.setX(i, source.geometry.attributes.skinBend.getX(id))
  g.userData.collar = Array.from(seam)
}

// Use the standing body's surface at the throat. The muzzle keeps its own pigment and pore map.
function skinOf(actor: T.Object3D, head: T.Mesh, neck: T.Group, fur: T.MeshStandardMaterial) {
  const trunk = actor.getObjectByName('RamaBody')!
  const skin = trunk.children.find((n) => n instanceof T.Mesh && n.material.name === 'RamaSkin') as T.Mesh<
    T.BufferGeometry,
    T.MeshStandardMaterial
  >
  const body = skin.material
  const material = body.clone()
  // Share the neck response before the torso receives its own fur and the scene applies its lights.
  const colour = body.onBeforeCompile.bind(body)
  material.name = 'Skin'
  material.normalMap = fur.normalMap
  material.normalScale.setScalar(0.47)
  material.roughnessMap = fur.roughnessMap
  material.roughness = 1.07
  neck.updateMatrix()
  const toRest = head.parent!.matrix.clone().multiply(neck.matrix)
  material.customProgramCacheKey = () => 'hanuman-face'
  material.onBeforeCompile = (shader, renderer) => {
    colour(shader, renderer)
    shader.uniforms.toRest = { value: toRest }
    shader.uniforms.muzzlePigment = { value: fur.map }
    shader.fragmentShader =
      'uniform sampler2D muzzlePigment;\n' +
      shader.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `
        vec3 tawny=texture2D(muzzlePigment,vMapUv).rgb*vColor.rgb;
        float upper=smoothstep(-.157,-.095,skinCoord.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,tawny,upper);
        diffuseColor.rgb*=.69+.31*smoothstep(-.163,-.069,skinCoord.y);
        // The deep creases at the lips and nostrils admit little backlight.
        float exposed=smoothstep(.18,.74,vColor.r);
        scatter*=mix(1.,.31*exposed,upper);
        roughnessFactor=max(roughnessFactor,.76*upper*(1.-exposed));
        #include <lights_physical_fragment>
      `,
      )
  }
  return material
}

function settle(g: T.BufferGeometry) {
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    // The length coordinate on each lock lets it fall behind the shoulder in still air.
    const t = g.attributes.uv.getY(i)
    const x = p.getX(i) - 0.109 * t * t + 0.041 * Math.sin(Math.PI * t)
    const z = p.getZ(i) - 0.288 * t ** 1.56 - 0.0285 * (Math.sin(2.51 * t) + t ** 1.74)
    const wave = 0.01 * t * Math.sin(7 * t + 27 * x)
    const temple =
      T.MathUtils.smoothstep(Math.abs(x), 0.036, 0.081) *
      T.MathUtils.smoothstep(t, 0, 0.224) *
      (1 - T.MathUtils.smoothstep(t, 0.46, 0.814))
    const y = p.getY(i) - 0.204 * t + wave + 0.019 * t * t * Math.sin(71 * x + 2 * t)
    const sweep = x * (0.948 - 0.117 * t - 0.052 * temple) + wave
    const back = T.MathUtils.smoothstep(z, 0.003, 0.041)
    const nape = 0.019 * back * T.MathUtils.smoothstep(y, 0.082, 0.174)
    const shoulder =
      (0.127 - 0.67 * z) * T.MathUtils.smoothstep(t, 0.391, 0.691) - 0.061 * T.MathUtils.smoothstep(t, 0.733, 1)
    const depth = z + 0.119 * t ** 2 - 0.021 * Math.sin(2.71 * t) + 0.006 + 0.048 * temple + nape + shoulder
    const root =
      1 -
      T.MathUtils.smoothstep(y, 0.185, 0.21) *
        Math.max(
          0,
          1 -
            (0.067 + 0.006 * back + 0.023 * T.MathUtils.smoothstep(t, 0.004, 0.193)) / Math.hypot(sweep, depth + 0.027),
        )
    p.setXYZ(i, sweep * root, y, (depth + 0.027) * root - 0.027)
  }
  // Smooth along each strand, never across the volume of a lock.
  const uv = g.attributes.uv,
    index = g.index!
  const before = new Uint32Array(p.count),
    after = new Uint32Array(p.count)
  for (let i = 0; i < index.count; i++) {
    const j = index.getX(i),
      k = index.getX(i % 3 === 2 ? i - 2 : i + 1)
    if (uv.getX(j) !== uv.getX(k)) continue
    if (uv.getY(j) < uv.getY(k)) {
      after[j] = k
      before[k] = j
    } else {
      before[j] = k
      after[k] = j
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    const prev = p.array.slice()
    for (let i = 0; i < p.count; i++)
      if (uv.getY(i) > 0 && uv.getY(i) < 1)
        for (let j = 0; j < 3; j++)
          p.array[3 * i + j] = prev[3 * i + j] * 0.54 + 0.23 * (prev[3 * before[i] + j] + prev[3 * after[i] + j])
  }
  g.computeVertexNormals()
  g.computeTangents()
}

// Preserve the very same face, fur and crown that the player sees above the ocean.
// The flight pose has an eleven-degree upward tilt at the skull and a strong wind in the mane.
export async function envoy(scalp: T.Object3D, crowned = true) {
  const [{ scene }, iris, atlas] = await Promise.all([
    new GLTFLoader().loadAsync(original),
    eyeMap(),
    characterPigment(),
  ])
  let actor: T.Object3D = scalp
  while (actor.parent) actor = actor.parent
  const hidden = scalp.getObjectByName('Rama · face and neck') as T.Mesh
  let skin!: T.Mesh
  scene.updateMatrixWorld(true)
  const head = scene.getObjectByName('Head')!.getWorldPosition(vec())
  const neck = new T.Group()
  neck.name = 'Hanuman · messenger'
  neck.position.set(-0.0165, -0.149, 0.098)
  neck.scale.setScalar(0.976)
  const intoStanding = new T.Matrix4()
    .makeRotationX(-flightTilt)
    .multiply(new T.Matrix4().makeTranslation(-head.x, -head.y, -head.z))
  const hair = new T.Group()
  scene.traverse((n) => {
    if (!(n instanceof T.SkinnedMesh)) return
    if (!crowned && !['Skin', 'Mane'].includes(n.material.name)) return
    const src = n.geometry
    const indices = src.getAttribute('skinIndex'),
      weights = src.getAttribute('skinWeight'),
      source = src.index!
    const skull = n.skeleton.bones.map((b: T.Bone) => b.name === 'Head' || b.name === 'Mane')
    // The tips put all weight on the second joint. The exporter clears the unused first index.
    const attached = (i: number) => skull[weights.getX(i) > 0 ? indices.getX(i) : indices.getY(i)]
    const border = new Set<number>()
    const map = new Map<number, number>(),
      list: number[] = []
    for (let k = 0; k < source.count; k += 3) {
      const a = source.getX(k),
        b = source.getX(k + 1),
        c = source.getX(k + 2)
      if (!attached(a) || !attached(b) || !attached(c)) {
        if (n.material.name === 'Skin' && (attached(a) || attached(b) || attached(c))) {
          for (const i of [a, b, c]) if (attached(i)) border.add(i)
        }
        continue
      }
      for (const i of [a, b, c]) {
        if (!map.has(i)) map.set(i, map.size)
        list.push(map.get(i)!)
      }
    }
    if (!list.length) return
    const g = new T.BufferGeometry().setIndex(list)
    for (const key of ['position', 'normal', 'tangent', 'uv', 'color']) {
      const a = src.getAttribute(key)
      if (!a) continue
      const dst = new Float32Array(map.size * a.itemSize)
      for (const [from, to] of map.entries()) {
        for (let j = 0; j < a.itemSize; j++) dst[to * a.itemSize + j] = a.getComponent(from, j)
      }
      g.setAttribute(key, new T.BufferAttribute(dst, a.itemSize))
    }
    g.applyMatrix4(intoStanding)
    if (n.material.name === 'Skin') {
      collar(g, border, map, hidden, neck)
      expression(g)
    }
    const flowing = n.material.name === 'Mane'
    if (flowing) settle(g)
    const mat = n.material.name === 'Skin' ? skinOf(actor, hidden, neck, n.material) : shade(n.material)
    const mesh = new T.Mesh(g, mat)
    mesh.name = 'Hanuman · ' + n.material.name
    mesh.castShadow = mesh.receiveShadow = true
    if (mat.name === 'Skin') {
      skin = mesh
      pigment(mat, atlas)
      // These two textures belong to this guide. The scene cannot see them inside shader uniforms.
      const muzzle = n.material.map
      mat.addEventListener('dispose', () => {
        iris.dispose()
        muzzle?.dispose()
      })
    }
    if (flowing && !crowned) crest(neck, mat)
    if (flowing) hair.add(mesh)
    else neck.add(mesh)
  })
  for (const piece of scalp.children) piece.visible = false
  neck.add(hair)
  const balance = tail(scene, actor)
  cheekHair(neck, skin.geometry)
  const look = gaze(neck, iris, skin.morphTargetInfluences!)
  scalp.add(neck)
  return (time: number, talk: number, listener?: T.Vector3) => {
    hair.rotation.x = 0.019 * Math.sin(time * 2.243)
    hair.rotation.y = 0.038 * Math.sin(time * 1.314)
    look(time, talk, 0, listener)
    balance(time, talk)
  }
}
