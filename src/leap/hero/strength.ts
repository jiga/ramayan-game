import * as T from 'three'
import fit from '../../rama/fit.json'

const s = T.MathUtils.smoothstep
const bell = (x: number, c: number, r: number) => Math.exp(-(((x - c) / r) ** 2))

// A single gold mesh contains the cuffs and the hem. Follow connectivity so each piece stays with its garment.
function hem(g: T.BufferGeometry) {
  const p = g.attributes.position
  const parent = Uint32Array.from({ length: p.count }, (_, i) => i)
  const anchor = (i: number) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  const triangles = g.index!.array
  for (let j = 0; j < triangles.length; j += 3) {
    const stem = anchor(triangles[j])
    parent[anchor(triangles[j + 1])] = parent[anchor(triangles[j + 2])] = stem
  }
  const connected = new Uint8Array(p.count)
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.618) connected[anchor(i)] = 1
  return (i: number) => connected[anchor(i)] === 1
}

// Apply one deformation to the body, ornaments and cloth in the rest frame of the prayer pose.
export function strength(root: T.Object3D) {
  const body = root.getObjectByName('RamaBody')!
  const collar = new Set<number>(body.userData.collar.map((pair: number[]) => pair[1]))
  const eye = new T.Vector3().fromArray(fit.eye)
  const turn = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -fit.turn - Math.PI / 2)
  const undo = turn.clone().invert()
  const point = new T.Vector3(),
    normal = new T.Vector3(),
    delta = new T.Vector3()
  const sh = new T.Vector3(-0.117, -0.276, 0.211),
    wr = new T.Vector3(0.177, -0.418, 0.055)
  const axis = wr.clone().sub(sh),
    d = axis.length()
  axis.normalize()
  const pole = new T.Vector3(-0.036, -0.932, 1)
  const along = (0.319 ** 2 - 0.296 ** 2 + d * d) / (2 * d)
  const elbow = sh
    .clone()
    .addScaledVector(axis, along)
    .addScaledVector(pole.addScaledVector(axis, -pole.dot(axis)).normalize(), Math.sqrt(0.319 ** 2 - along ** 2))
  const upper = elbow.clone().sub(sh),
    lower = wr.clone().sub(elbow)
  const arm = new T.Vector3()
  function sculpt(v: T.Vector3, drape: boolean) {
    const x = v.x,
      y = v.y,
      z = Math.abs(v.z),
      sign = v.z < 0 ? -1 : 1
    const u =
      arm
        .subVectors(v, sh)
        .setZ(z - sh.z)
        .dot(upper) /
      0.319 ** 2
    const t =
      arm
        .subVectors(v, elbow)
        .setZ(z - elbow.z)
        .dot(lower) /
      0.296 ** 2
    const region = s(y, -0.706, -0.596) * (1 - s(y, -0.309, -0.172)) * s(z, 0.136, 0.21)
    const pec = s(x, -0.123, -0.038) * bell(y, -0.322, 0.119)
    const back = 1 - s(x, -0.195, -0.107)
    const neck = s(y, -0.26, -0.133) * (1 - s(y, -0.152, -0.118))
    const rib = bell(y, -0.366, 0.192) * (1 - s(x, 0.065, 0.127)) * (1 - s(z, 0.169, 0.255))
    const lowerArm = arm.set(x, y, z).sub(elbow).addScaledVector(lower, -t)
    const radial = lowerArm.length()
    const forearm = (1 - s(radial, 0.061, 0.103)) * s(t, -0.015, 0.173) * (1 - s(t, 0.65, 0.94))
    const bulge = 0.237 * forearm * (0.45 + 0.55 * bell(t, 0.393, 0.24))
    let dx = arm.x * bulge,
      dy = arm.y * bulge,
      dz = arm.z * bulge
    arm.set(x, y, z).sub(sh).addScaledVector(upper, -u)
    const width = arm.length()
    // Resolve the oval of the deltoid, the inner biceps and the outer triceps around the humerus.
    const anterior = 0.846 * arm.x + 0.506 * arm.y - 0.175 * arm.z
    const lateral = 0.326 * arm.y + 0.945 * arm.z
    const side = s(lateral, -0.018, 0.049)
    const front = s(anterior, -0.014, 0.046)
    const active = s(z, 0.145, 0.218) * (1 - s(width, 0.092, 0.127))
    const line = bell(u, 0.384 - 0.57 * anterior, 0.061)
    const cap = bell(u, 0.153, 0.203) * side
    const biceps = bell(u, 0.538, 0.186) * front * bell(lateral, -0.001, 0.043)
    const triceps = bell(u, 0.599, 0.16) * (1 - front) * side
    const ridge = bell(u, 0.568, 0.199) * bell(anterior, 0.018, 0.011) * side
    const bicep =
      active * (0.205 * bell(u, 0.551, 0.33) + 0.089 * bell(u, 0.22, 0.28) + 0.12 * cap - 0.064 * line * side)
    const flex = active * (0.02 * biceps - 0.011 * triceps)
    const flank = active * (0.018 * cap - 0.0036 * line * side + 0.009 * triceps - 0.005 * ridge)
    dx += 0.846 * flex
    dy += 0.506 * flex + 0.326 * flank
    dz += -0.175 * flex + 0.945 * flank
    dx += bicep * arm.x
    dy += bicep * arm.y
    dz += bicep * arm.z
    // The pectoral fan meets the clavicle above the axilla. Keep a valley at the sternum.
    const chest = pec * bell(z, 0.091, 0.108) * (1 - s(x, 0.074, 0.126))
    const sternum = pec * bell(z, 0, 0.021)
    const deltoid = bell(z, 0.21, 0.096) * bell(y, -0.269, 0.089) * (1 - s(x, 0.03, 0.112))
    const tendon = s(x, -0.099, -0.029) * bell(z, 0.159 - 0.4 * (y + 0.276), 0.017) * bell(y, -0.289, 0.091)
    const trap = bell(y, -0.209, 0.064) * bell(z, 0.118, 0.087) * (1 - s(x, -0.079, 0.031))
    const hand = s(x, 0.063, 0.114) * (1 - s(z, 0.109, 0.17))
    const free = (1 - hand) * (1 - neck) * (1 - s(y, -0.222, -0.15) * (1 - s(z, 0.089, 0.161)))
    const bulk = bell(y, -0.352, 0.221) * (1 - s(y, -0.205, -0.133))
    dx +=
      0.032 * chest -
      0.008 * sternum -
      0.011 * tendon -
      0.026 * back * rib -
      0.012 * trap +
      0.025 * deltoid * Math.tanh((x + 0.113) * 18)
    dy += 0.037 * deltoid + 0.027 * trap - 0.006 * chest
    dz +=
      (0.115 * bulk + 0.03 * bell(y, -0.323, 0.132)) * z +
      0.009 * deltoid +
      0.011 * trap -
      0.035 * region * Math.max(0, t)
    // Delineate each head of the biceps and the wrist extensor without moving the bracelet.
    dx +=
      region *
      (0.013 * bell(u, 0.626, 0.216) * s(x, -0.112, -0.041) - 0.009 * bell(u, 0.53, 0.246) * (1 - s(x, -0.172, -0.12)))
    // Taper to the narrow bony elbow. The large forearm belly sits in front of it.
    const tip = s(z, 0.245, 0.331) * s(x, -0.065, 0.031)
    const end = bell(y, -0.533, 0.078)
    dz -= tip * end * (0.017 + 0.007 * s(-y, 0.533, 0.579))
    dy += tip * end * (0.013 * s(-y, 0.481, 0.57))
    dy -= 0.005 * bell(y, -0.567, 0.034) * bell(z, 0.239, 0.062)
    dx += 0.009 * forearm * bell(t, 0.311, 0.134) * s(x, 0.028, 0.101)
    const calf = bell(y, -1.418, 0.162) * s(y, -1.636, -1.526) * (1 - s(y, -1.236, -1.081))
    dx += 0.219 * calf * (x + 0.186)
    dz += 0.212 * calf * (z - 0.145)
    // The belt sits behind the breastbone. Leave room for the elbows and the two clasped hands.
    const trunk = drape ? 1 : (1 - s(x, 0.048, 0.109)) * (1 - s(z, 0.148, 0.214))
    const waist = trunk * bell(y, -0.719, 0.283) * s(-y, 0.394, 0.593)
    v.x -= 0.392 * waist * (x + 0.117)
    v.z -= 0.172 * waist * v.z
    v.y -= 0.021 * waist * s(x, -0.137, 0.087) * bell(z, 0, 0.141)
    v.x += dx * free
    v.y += dy * free
    v.z += dz * free * sign
  }
  // Store the anatomical coordinates before any movement. The coat follows the same three joints.
  for (const piece of body.children) {
    if (!(piece instanceof T.Mesh)) continue
    const g = piece.geometry as T.BufferGeometry
    const { position: p, normal: n } = g.attributes
    const skin = piece.material.name === 'RamaSkin'
    const drape = ['Kausheya', 'Ochre', 'DuskSilk', 'Brocade', 'ShoulderWrap', 'Cord'].includes(piece.material.name)
    const gold = ['Engraving', 'ChasedGold'].includes(piece.material.name) ? hem(g) : undefined
    // Packed normals have little precision. Retain the original smooth seams and add the measured change of slope.
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(p.count * 3), 3))
    g.computeVertexNormals()
    const before = g.attributes.normal.clone()
    const after = g.attributes.normal
    const shape = skin ? new T.BufferAttribute(new Float32Array(p.count * 4), 4) : null
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).sub(eye).applyQuaternion(turn)
      point.x -= 0.009
      point.y -= 0.021
      if (shape) {
        const neck = collar.has(i) ? 0 : 1 - s(point.y, -0.236, -0.168)
        const hand = s(point.x, 0.061, 0.125) * (1 - s(Math.abs(point.z), 0.107, 0.191))
        const boot = s(point.y, -1.597, -1.476)
        shape.setXYZW(i, point.z, point.y, -point.x, neck * (1 - hand) * boot)
      }
      if (point.y > -0.128 || (skin && collar.has(i))) continue
      sculpt(point, drape || !!gold?.(i))
      point.x += 0.009
      point.y += 0.021
      point.applyQuaternion(undo).add(eye)
      p.setXYZ(i, point.x, point.y, point.z)
    }
    if (shape) g.setAttribute('anatomy', shape)
    g.computeVertexNormals()
    for (let i = 0; i < n.count; i++) {
      normal.fromBufferAttribute(n, i).normalize()
      delta.fromBufferAttribute(after, i).sub(point.fromBufferAttribute(before, i))
      if (!skin || !collar.has(i)) normal.add(delta)
      if (normal.lengthSq() < 0.0001) normal.fromBufferAttribute(after, i)
      normal.normalize()
      after.setXYZ(i, normal.x, normal.y, normal.z)
    }
    g.computeBoundingSphere()
  }
}
