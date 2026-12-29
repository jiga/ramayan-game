import * as T from 'three'
import { banner } from './wind'
import { arrival } from './arrival'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { contactShadows, DECK, PI, seeded, TAU, v, type Materials } from './materials'

function pennant() {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 384
  const c = canvas.getContext('2d')!
  const random = seeded(392)
  const cloth = c.createLinearGradient(0, 0, 768, 384)
  cloth.addColorStop(0, '#ba2c0b')
  cloth.addColorStop(0.38, '#f2520d')
  cloth.addColorStop(0.67, '#da3109')
  cloth.addColorStop(1, '#99210b')
  c.fillStyle = cloth
  c.fillRect(0, 0, 768, 384)
  for (let i = 0; i < 18223; i++) {
    c.fillStyle = i % 2 ? 'rgba(32,4,0,.2)' : 'rgba(255,214,128,.085)'
    c.fillRect(random() * 768, random() * 384, random() * 4 + 0.3, 1)
  }
  c.strokeStyle = '#ffc147'
  c.fillStyle = '#f7af35'
  for (const j of [9, 19, 28]) {
    c.lineWidth = j === 19 ? 7 : 3
    c.strokeRect(j, j, 768 - 2 * j, 384 - 2 * j)
  }
  c.translate(238, 192)
  for (let i = 0; i < 24; i++) {
    c.beginPath()
    c.moveTo(-7, 58)
    c.bezierCurveTo(-18, 87, 2, 93, 0, i % 2 ? 133 : 104)
    c.bezierCurveTo(8, 103, 15, 79, 7, 58)
    c.closePath()
    c.fill()
    c.rotate(TAU / 24)
  }
  c.beginPath()
  c.arc(0, 0, 52, 0, TAU)
  c.fill()
  c.lineWidth = 5
  c.beginPath()
  c.arc(0, 0, 37, 0, TAU)
  c.stroke()
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function crownGeometry(detail = 32) {
  const profile = [
    [0.0, 0],
    [0.47, 0.01],
    [0.5, 0.09],
    [0.42, 0.147],
    [0.423, 0.21],
    [0.46, 0.24],
    [0.45, 0.29],
    [0.36, 0.37],
    [0.22, 0.42],
    [0.12, 0.49],
    [0.13, 0.53],
    [0.14, 0.556],
    [0.094, 0.61],
    [0.083, 0.65],
    [0.115, 0.7],
    [0.072, 0.758],
    [0.04, 0.79],
    [0, 0.95],
  ]
  const geo = new T.LatheGeometry(
    profile.filter((_, i) => detail > 20 || i % 3 === 0).map(([r, y]) => new T.Vector2(r, y)),
    detail,
  )
  const pos = geo.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const angle = Math.atan2(pos.getZ(i), pos.getX(i))
    const factor = 1 + 0.047 * Math.cos(angle * 16)
    pos.setXYZ(i, pos.getX(i) * factor, pos.getY(i), pos.getZ(i) * factor)
  }
  geo.computeVertexNormals()
  return geo
}

function pillarGeometry() {
  const profile = [
    [0.01, 0],
    [0.5, 0],
    [0.5, 0.067],
    [0.39, 0.087],
    [0.46, 0.11],
    [0.44, 0.17],
    [0.3, 0.21],
    [0.295, 0.6],
    [0.26, 0.8],
    [0.35, 0.815],
    [0.42, 0.86],
    [0.44, 0.9],
    [0.36, 0.93],
    [0.5, 0.98],
    [0.5, 1],
    [0.01, 1],
  ]
  return new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y - 0.5)),
    12,
  )
}

type Batch = { geo: T.BufferGeometry; material: T.Material; matrix: T.Matrix4[]; tint: T.Color[] }

export function citadel(scene: T.Scene, asset: Materials, walkers: T.Vector3[]) {
  const rnd = seeded(888)
  const cube = new RoundedBoxGeometry(1, 1, 1, 1, 0.021)
  const cornice = new T.BoxGeometry()
  const gold = new T.MeshStandardMaterial({
    ...asset.sandstone,
    map: null,
    aoMap: null,
    color: 0xffc660,
    metalness: 0.79,
    roughness: 0.57,
    normalScale: new T.Vector2(0.27, 0.27),
  })
  const stone = new T.MeshStandardMaterial({ ...asset.sandstone, roughness: 0.86, color: 0xffebd8 })
  const granite = new T.MeshStandardMaterial({ ...asset.basalt, roughness: 0.8, color: 0xdde1e6 })
  const relief = new T.MeshStandardMaterial({
    map: asset.frieze,
    bumpMap: asset.frieze,
    bumpScale: 0.032,
    roughness: 0.79,
    color: 0xeabd86,
  })
  // Vary the cut of each block. Keep the four material maps aligned in the new coordinates.
  stone.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
      #include <uv_vertex>
      vec3 origin=instanceMatrix[3].xyz;
      vec2 shift=fract(origin.xy*vec2(2.17,6.24)+origin.z*vec2(.79,2.76));
      vec2 scale=clamp(vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz))*.76,.38,1.82);
      vMapUv=vMapUv*scale+shift;
      vNormalMapUv=vMapUv;
      vAoMapUv=vMapUv;
      vRoughnessMapUv=vMapUv;
    `,
    )
  }
  stone.userData.ground = true
  contactShadows(stone, walkers)
  const red = new T.MeshStandardMaterial({
    map: pennant(),
    side: T.DoubleSide,
    roughness: 0.86,
    emissive: 0x501000,
    emissiveIntensity: 0.25,
  })
  const batches: Batch[] = []
  const batch = (geo: T.BufferGeometry, material: T.Material): Batch => {
    const set: Batch = { geo, material, matrix: [], tint: [] }
    batches.push(set)
    return set
  }
  const stonework = batch(cube, stone),
    base = batch(cube, granite),
    facade = batch(cornice, relief),
    gilt = batch(cornice, gold)
  const pillar = batch(pillarGeometry(), stone),
    crest = batch(crownGeometry(), gold),
    fillet = batch(cornice, stone)
  const smallCrest = batch(crownGeometry(10), gold)
  const pole = batch(new T.CylinderGeometry(0.27, 0.5, 1, 10), gold)
  const roof = batch(new T.CylinderGeometry(0.309, 0.71, 1, 4, 1, false, PI / 4), gold)
  const flags: ReturnType<typeof banner>[] = []
  const place = (
    set: Batch,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    shade = 1,
  ) => {
    set.matrix.push(
      new T.Matrix4().compose(v(x, y, z), new T.Quaternion().setFromAxisAngle(v(0, 1, 0), angle), v(w, h, d)),
    )
    set.tint.push(new T.Color().setScalar(shade * (0.8 + rnd() * 0.295)))
  }
  function flag(x: number, y: number, z: number, h: number, swivel: number) {
    place(pole, x, y + h / 2, z, h * 0.018, h, h * 0.018)
    place(crest, x, y + h, z, h * 0.055, h * 0.12, h * 0.055)
    const mesh = new T.Mesh(new T.PlaneGeometry(1, 1, 30, 7), red)
    mesh.position.set(x, y + h * 0.972, z)
    mesh.rotation.y = swivel
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    scene.add(mesh)
    flags.push(banner(mesh.geometry, h, rnd() * TAU, x, z))
  }
  function gopuram(x: number, y: number, z: number, s: number, tiers: number) {
    function unit(set: Batch, h: number, w: number, t: number, d: number, offset = 0, dz = 0, shade = 1) {
      place(set, x + offset * s, y + h * s, z + dz * s, w * s, t * s, d * s, 0, shade)
    }
    unit(base, 0.07, 1.86, 0.14, 2.59)
    unit(base, 0.56, 0.116, 0.94, 1.34, 0.34)
    for (const side of [-1, 1]) {
      unit(facade, 0.558, 0.04, 0.89, 0.446, 0.266, 0.223 * side, 0.85)
      unit(gilt, 0.56, 0.05, 0.9, 0.019, 0.242, 0.424 * side)
      for (let k = 0; k < 5; k++) unit(gilt, 0.29 + k * 0.137, 0.035, 0.02, 0.032, 0.241, 0.066 * side)
    }
    for (const sign of [-1, 1]) {
      unit(stonework, 0.524, 1.57, 0.82, 0.776, 0, sign * 0.805, 0.86)
      unit(facade, 0.53, 1.61, 0.682, 0.64, 0, sign * 0.806)
      for (const i of [-1, 1]) {
        unit(pillar, 0.58, 0.145, 1.035, 0.145, -0.91, sign * (0.775 + i * 0.348))
        unit(gilt, 0.904, 0.161, 0.056, 0.166, -0.91, sign * (0.775 + i * 0.348))
        unit(fillet, 0.212, 0.176, 0.023, 0.194, -0.91, sign * (0.775 + i * 0.348))
      }
      unit(fillet, 0.927, 1.76, 0.135, 1.05, 0, sign * 0.694)
      unit(gilt, 1.01, 1.87, 0.036, 1.22, 0, sign * 0.601)
    }
    unit(base, 1.107, 1.805, 0.147, 2.42)
    unit(gilt, 1.195, 1.936, 0.047, 2.57)
    let floor = 1.2
    for (let i = 0; i < tiers; i++) {
      const t = 1 - (i * 0.68) / tiers,
        w = 1.839 * t,
        d = 2.485 * t
      const height = 0.19 + 0.116 * t
      unit(stonework, floor + height * 0.43, w * 0.894, height * 0.85, d * 0.897, 0, 0, 0.58)
      unit(facade, floor + height * 0.43, w * 0.931, height * 0.75, d * 0.919, 0, 0, 0.754)
      for (const face of [-1, 1]) {
        const count = Math.ceil(d * 2.3)
        for (let j = -count; j <= count; j++) {
          const dz = (j * d * 0.456) / count
          unit(fillet, floor + 0.4 * height, 0.104, 0.84 * height, 0.064, w * 0.465 * face, dz)
          if (j % 2 === 0) unit(smallCrest, floor + 0.764 * height, 0.104, 0.125, 0.097, w * 0.491 * face, dz)
        }
        for (let j = -3; j <= 3; j++)
          unit(fillet, floor + 0.406 * height, 0.064, 0.762 * height, 0.094, j * w * 0.144, d * 0.464 * face)
      }
      unit(fillet, floor + 0.811 * height, w, height * 0.134, d)
      unit(gilt, floor + 0.913 * height, w * 1.042, height * 0.079, d * 1.052)
      unit(roof, floor + 0.976 * height, w, height * 0.162, d)
      floor += height
    }
    unit(base, floor + 0.07, 0.641, 0.13, 0.979)
    unit(crest, floor + 0.095, 0.795, 0.94, 0.9)
    for (const sign of [-1, 1]) unit(crest, floor + 0.093, 0.235, 0.49, 0.284, 0, 0.485 * sign)
    if (s > 0.92) flag(x, y + (floor + 0.97) * s, z, 0.765 * s, -0.76)
  }
  // A basalt landing and the steps to the cliff gate.
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const x = sign * (4.022 + j * 0.31)
      place(base, x, DECK - 0.29, 0, 0.31, 0.562, 1.52, 0, 1.4)
      place(stonework, x, DECK - 0.082, 0, 0.302, 0.147, 1.462, 0, 0.93)
      for (const edge of [-1, 1]) {
        place(gilt, x, DECK - 0.004, edge * 0.27, 0.3, 0.015, 0.021)
        place(base, x, DECK - 0.006, edge * 0.74, 0.314, 0.14, 0.098)
      }
    }
    for (const edge of [-1, 1]) {
      place(base, sign * 4.021, DECK + 0.064, edge * 0.72, 0.2, 0.229, 0.218)
      place(gilt, sign * 4.021, DECK + 0.184, edge * 0.72, 0.218, 0.033, 0.229)
      place(crest, sign * 4.021, DECK + 0.196, edge * 0.72, 0.187, 0.302, 0.187)
    }
  }
  flag(-4.748, DECK, -0.71, 1.57, 2.09)
  flag(4.748, DECK, -0.673, 1.31, 1.94)
  flag(4.748, DECK, 0.673, 1.31, -2.45)
  for (let j = 0; j < 21; j++) {
    const x = 4.97 + 0.079 * j,
      y = DECK + 0.07 * (j + 1)
    place(stonework, x, y - 0.102, 0, 0.096, 0.192, 1.313, 0, 1.12)
    for (const side of [-1, 1]) {
      place(base, x, y - 0.23, 0.722 * side, 0.091, 0.801, 0.143)
      place(gilt, x, y + 0.17, 0.722 * side, 0.093, 0.047, 0.162)
      if (j % 5 === 0) place(smallCrest, x, y + 0.2, 0.722 * side, 0.14, 0.228, 0.14)
    }
  }
  const court = DECK + 1.47
  place(stonework, 9.029, court * 0.5 - 0.3, 0, 5.11, court + 0.58, 9.14)
  place(facade, 9.02, court - 0.241, 0, 5.17, 0.286, 9.17)
  for (const line of [-1, 1]) {
    place(gilt, 9.02, court - 0.36 + line * 0.26, 0, 5.245, 0.034, 9.26)
    for (let i = 0; i < 8; i++) {
      const z = line * (1.27 + i * 0.443)
      place(pillar, 6.415, court - 0.721, z, 0.219, 1.584, 0.235, 0, 1.16)
      place(stonework, 6.567, court + 0.077, z, 0.471, 0.184, 0.447)
      place(smallCrest, 6.538, court + 0.165, z, 0.181, 0.229, 0.181)
    }
    gopuram(7.22, court, line * 3.475, 0.57, 3)
    gopuram(9.72, court + 0.07, line * 2.305, 0.71, 4)
    flag(6.729, court, line * 1.831, 1.311, -1.911)
  }
  gopuram(7.303, court, 0, 0.98, 6)
  gopuram(10.518, court, 0, 0.78, 4)

  for (const { geo, material, matrix, tint } of batches) {
    const mesh = new T.InstancedMesh(geo, material, matrix.length)
    matrix.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, tint[i])
    })
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
  }

  const ceremony = arrival(scene, asset, gold)
  return (time: number, dt: number, arrivalTime: number) => {
    ceremony(time, arrivalTime)
    for (const update of flags) update(time, dt)
  }
}
