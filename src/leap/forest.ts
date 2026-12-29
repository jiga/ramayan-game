import * as T from 'three'

// Construct each frond along a bend. Individual pinnae fan out and droop under their weight.
export function coconut(seed: number) {
  const points: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const tau = Math.PI * 2
  const skin = new T.Color(0x62503c)
  const push = (p: T.Vector3, color: T.Color) => {
    points.push(p.x, p.y, p.z)
    colors.push(color.r, color.g, color.b)
    return points.length / 3 - 1
  }
  const quad = (a: number, b: number, c: number, d: number) => faces.push(a, b, c, c, d, a)
  const bend = 0.11 + random() * 0.21
  for (let j = 0; j < 34; j++) {
    const f = j / 33,
      x = bend * Math.sin(f * 1.61)
    const r = (0.018 - 0.007 * f + 0.015 * Math.exp(-f * 21)) * (j % 2 ? 1.12 : 1)
    for (let i = 0; i < 7; i++) {
      const a = (i * tau) / 7
      const idx = push(
        new T.Vector3(x + r * Math.cos(a), f, r * Math.sin(a)),
        skin.clone().multiplyScalar((0.65 + random() * 0.5) * (j % 2 ? 1.3 : 0.92)),
      )
      if (j) {
        const next = i === 6 ? idx - 6 : idx + 1
        quad(idx - 7, idx, next, next - 7)
      }
    }
  }
  const head = new T.Vector3(bend, 1, 0)
  for (let j = 0; j < 17; j++) {
    const angle = j * 2.4 + random() * 0.3
    const radial = new T.Vector3(Math.sin(angle), 0, Math.cos(angle))
    const side = new T.Vector3(-radial.z, 0, radial.x)
    const length = 0.38 + 0.18 * random()
    const lift = (0.94 - j * 0.064) * length
    const leaf = (t: number) =>
      head
        .clone()
        .addScaledVector(radial, t * length)
        .add(new T.Vector3(0, t * lift - t * t * length * 0.62, 0))
    const hue = new T.Color().setHSL(
      0.184 + random() * 0.054,
      0.44 + random() * 0.25,
      0.188 + random() * 0.093,
      T.SRGBColorSpace,
    )
    if (j > 13) hue.lerp(new T.Color(0x976632), 0.64)
    const count = 28
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const a = leaf(t),
        w = 0.003 * (1.4 - t)
      const twig = push(a.clone().addScaledVector(side, w), skin)
      push(a.clone().addScaledVector(side, -w), skin)
      if (i) quad(twig - 2, twig - 1, twig + 1, twig)
    }
    for (let i = 2; i <= count; i++)
      for (const s of [-1, 1]) {
        const t = (i - 0.5) / count,
          point = leaf(t)
        const span = (0.068 + 0.022 * random()) * Math.pow(Math.sin(t * Math.PI), 0.57)
        const tip = point
          .clone()
          .addScaledVector(side, s * span)
          .addScaledVector(radial, 0.035 + 0.066 * t)
        tip.y -= span * (0.37 + random() * 0.56 + t)
        const mid = point.clone().lerp(tip, 0.48)
        mid.y += span * 0.24
        const color = hue.clone().multiplyScalar(0.71 + random() * 0.44)
        const a = push(leaf(t - 0.016), color)
        const b = push(leaf(t + 0.016), color)
        const c = push(mid.clone().addScaledVector(radial, 0.009), color)
        const d = push(mid.clone().addScaledVector(radial, -0.009), color)
        quad(a, b, c, d)
        faces.push(d, c, push(tip, color))
      }
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geom.setIndex(faces)
  geom.computeVertexNormals()
  const material = new T.MeshStandardMaterial({ roughness: 0.76, vertexColors: true, side: T.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
    totalEmissiveRadiance+=vColor.rgb*vec3(.28,.31,.08);
  `,
    )
  }
  return new T.Mesh(geom, material)
}

// The canopy is made of curved sprays of leaves. Light catches the tips while
// the dark interior stays in shade, even if the sun is behind the camera.
export function broadleaf(map: T.Texture) {
  const geo = new T.BufferGeometry()
  const vertices = [],
    indices = [],
    colors = [],
    uv = []
  for (let i = 0; i < 19; i++) {
    const a = i * 2.399963
    const y = i / 18
    const radius = 0.34 * Math.sqrt(1 - y * y)
    const k = vertices.length / 3
    for (let v = 0; v <= 2; v++)
      for (let u = 0; u <= 2; u++) {
        const s = (u - 1) * 0.27
        const h = (v - 1) * 0.27
        const r = radius - Math.abs(s) * 0.3 - h * y + 0.06 * Math.sin(i)
        const t = 0.23 + 0.77 * y + 0.42 * h
        vertices.push(
          Math.cos(a) * r + Math.sin(a) * s,
          0.34 + 0.4 * y + h * (1 - 0.6 * y) - Math.abs(s) * 0.37,
          Math.sin(a) * r - Math.cos(a) * s,
        )
        colors.push(t * 0.87, t * 0.86, t * 0.7)
        uv.push(u / 2, v / 2)
        if (v && u) {
          const j = k + v * 3 + u
          indices.push(j - 4, j - 3, j, j - 4, j, j - 1)
        }
      }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const material = new T.MeshStandardMaterial({
    map,
    alphaTest: 0.47,
    alphaToCoverage: true,
    side: T.DoubleSide,
    vertexColors: true,
    emissiveMap: map,
    emissive: new T.Color(0.14, 0.16, 0.065),
    roughness: 0.85,
  })
  return new T.Mesh(geo, material)
}
