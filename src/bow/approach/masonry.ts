import * as T from 'three'
import { random, tau } from '../art'
import { bridgeLip, deckHeight, seaLevel } from '../physics'
import type { Surfaces } from '../surfaces'

type Point = [number, number]
export const halfWidth = 2.85
const seam = 0.005
const distant = 15.6
export const bowl = { x: 2.6, z: -3.5, height: 0.64 }
export const lampSites = [
  [bowl.z, 1],
  [8.4, 0.59],
  [18.6, 0.58],
] as const
export const sealZ = bridgeLip + 1.8

// Cut the neighbour's half of the stone away at their perpendicular bisector.
function fit(outline: Point[], [x, z]: Point, [a, b]: Point) {
  const u = a - x,
    v = b - z
  const k = (u * (x + a) + v * (z + b)) * 0.5
  const result: Point[] = []
  let [px, pz] = outline[outline.length - 1]
  let before = px * u + pz * v - k
  for (const corner of outline) {
    const [qx, qz] = corner
    const after = qx * u + qz * v - k
    if (before * after < 0) {
      const t = before / (before - after)
      result.push([px + (qx - px) * t, pz + (qz - pz) * t])
    }
    if (after <= 0) result.push(corner)
    px = qx
    pz = qz
    before = after
  }
  return result
}

function rectangle(left: number, right: number, start: number, end: number): Point[] {
  return [
    [left, end],
    [right, end],
    [right, start],
    [left, start],
  ]
}

// Cut individual corners and chip each bevel. Unroll the texture along the vertical faces.
function masonry(seed: number) {
  const rng = random(seed)
  const positions: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  function block(points: Point[], top: number, depth: number, tint: T.Color, wear: number) {
    const cx = points.reduce((t, p) => t + p[0], 0) / points.length
    const cz = points.reduce((t, p) => t + p[1], 0) / points.length
    const angle = rng() * tau,
      scale = 0.49 + 0.21 * rng()
    const c = Math.cos(angle) * scale,
      s = Math.sin(angle) * scale
    const u = rng(),
      v = rng()
    function vertex(x: number, y: number, z: number, shade: number) {
      positions.push(x, y, z)
      uv.push(u + (x - cx) * c + (z - cz) * s + (top - y) * 0.43, v + (x - cx) * s - (z - cz) * c + (top - y) * 0.54)
      colors.push(tint.r * shade, tint.g * shade, tint.b * shade)
    }
    const base = positions.length / 3
    vertex(cx, top, cz, 1)
    const count = 2 * points.length
    for (let i = 0; i < count; i++) {
      const j = i >> 1
      const [x, z] = points[j]
      const [nx, nz] = points[(j + (i % 2 ? 1 : -1) + points.length) % points.length]
      const cut = Math.min(0.29, (wear * (0.64 + 4 * rng())) / Math.max(0.001, Math.hypot(nx - x, nz - z)))
      const dx = x + (nx - x) * cut - cx,
        dz = z + (nz - z) * cut - cz
      const step = 1 / Math.max(0.08, Math.hypot(dx, dz))
      const chip = wear * (0.64 + 0.84 * rng())
      const gutter = seam * (0.4 + rng())
      const shaft = base + 1 + i * 3,
        next = base + 1 + ((i + 1) % count) * 3
      const place = (inset: number, dy: number, shade: number) => {
        const r = 1 - (inset + gutter) * step
        vertex(cx + dx * r, top - dy, cz + dz * r, shade)
      }
      place(chip, 0, 0.91 + 0.09 * rng())
      place(chip * 0.25, 0.36 * chip, 1.03)
      place(0, chip, 0.68)
      faces.push(base, shaft, next)
      for (let k = 0; k < 2; k++) faces.push(shaft + k, shaft + k + 1, next + k + 1, shaft + k, next + k + 1, next + k)
    }
    for (let i = 0; i < count; i++) {
      const left = 3 * (base + 3 + 3 * i),
        right = 3 * (base + 3 + 3 * ((i + 1) % count))
      const span = Math.hypot(positions[left] - positions[right], positions[left + 2] - positions[right + 2])
      const first = positions.length / 3
      for (const a of [left, right]) {
        const x = positions[a],
          y = positions[a + 1],
          z = positions[a + 2]
        positions.push(x, y, z, x + 0.025 * (cx - x), top - depth, z + 0.025 * (cz - z))
        const t = u + (a === left ? 0 : span * scale)
        uv.push(t, v + (y - top) * scale, t, v - depth * scale)
        colors.push(tint.r * 0.69, tint.g * 0.69, tint.b * 0.69, tint.r * 0.44, tint.g * 0.44, tint.b * 0.44)
      }
      faces.push(first, first + 1, first + 3, first, first + 3, first + 2)
    }
  }
  function mesh(material: T.Material, name: string) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setIndex(faces)
    geometry.computeVertexNormals()
    const result = new T.Mesh(geometry, material)
    result.name = name
    result.castShadow = result.receiveShadow = true
    return result
  }
  return { block, mesh }
}

function paving(parent: T.Group, material: T.Material) {
  const seed = random(71503)
  // One broad stone under each stance. The level faces share the collision plane.
  const centers: Point[] = [
    [-0.13, 0.11],
    [1.83, -5.49],
    [-2.05, -5.68],
    [0, sealZ],
  ]
  const broad = centers.length
  for (let z = bridgeLip + 0.29; z < distant; z += 0.64)
    for (let x = -halfWidth + 0.36; x < halfWidth; x += 0.73) {
      const a = x + (seed() - 0.5) * 0.4,
        b = z + (seed() - 0.5) * 0.36
      if (centers.every(([px, pz], i) => Math.hypot(px - a, pz - b) > (i < broad ? 1.08 : 0.33))) centers.push([a, b])
    }
  const stone = masonry(9102)
  for (const p of centers) {
    let cell = rectangle(-halfWidth, halfWidth, bridgeLip, distant)
    for (const q of centers) {
      if (p === q || Math.abs(p[0] - q[0]) > 2.4 || Math.abs(p[1] - q[1]) > 2.4) continue
      cell = fit(cell, p, q)
    }
    const hue = new T.Color(0x9eb3ca).lerp(new T.Color(0xdec3a6), seed() * 0.73)
    stone.block(cell, deckHeight, 0.222, hue.multiplyScalar(0.65 + 0.52 * seed()), 0.012 + 0.008 * seed())
  }
  parent.add(stone.mesh(material, 'Setu · paving'))
}

function wall(parent: T.Group, material: T.Material) {
  const seed = random(5178),
    rocks = masonry(99783)
  const color = () => new T.Color(0x93a4ab).lerp(new T.Color(0xccab86), seed()).multiplyScalar(0.68 + 0.39 * seed())
  // Stagger the courses so the sea cannot see through the joints.
  for (const side of [-1, 1]) {
    let start = bridgeLip
    for (const [z, scale] of [...lampSites, [26, 0]]) {
      const edge = z - 0.23 * scale
      while (start < edge) {
        let end = start + 0.55 + seed() * 0.79
        if (edge - end < 0.38) end = edge
        const a = halfWidth - 0.28 - seed() * 0.13
        const b = halfWidth + 0.01 + seed() * 0.042
        const h = 0.056 + 0.115 * seed()
        rocks.block(
          rectangle(side === 1 ? a : -b, side === 1 ? b : -a, start, end),
          deckHeight + h,
          h + 0.13,
          color(),
          0.025,
        )
        start = end
      }
      start = z + 0.23 * scale
    }
    let top = deckHeight - 0.214
    for (let tier = 0; tier < 5; tier++) {
      const height = 0.54 + tier * 0.11
      for (let z = bridgeLip; z < 47; ) {
        const end = z + (0.92 + seed() * 1.49) * (1 + T.MathUtils.smoothstep(z, 12, 27) * 1.9)
        const a = halfWidth - 0.45
        const b = halfWidth + tier * 0.17 + seed() * 0.22
        rocks.block(
          rectangle(side === 1 ? a : -b, side === 1 ? b : -a, z, end),
          top,
          height,
          color(),
          0.048 + tier * 0.011,
        )
        z = end
      }
      top -= height - 0.012
    }
  }
  for (let tier = 0; tier < 5; tier++) {
    let x = -halfWidth
    while (x < halfWidth - 0.001) {
      let edge = x + 1.01 + seed() * 1.17
      if (edge > halfWidth - 0.5) edge = halfWidth
      rocks.block(
        rectangle(x, edge, bridgeLip - 0.035 - 0.072 * tier - seed() * 0.052, bridgeLip + 0.76),
        deckHeight - 0.214 - tier * 0.73,
        0.74,
        color(),
        0.058,
      )
      x = edge
    }
  }
  const seaWall = rocks.mesh(material, 'Setu · sea wall')
  seaWall.layers.enable(4)
  parent.add(seaWall)

  // The stone bed extends below the lowest trough, then recedes into the haze.
  for (const [start, end, drop, shade] of [
    [bridgeLip, distant, 0.052, 0.042],
    [distant, 174, 0, 0.38],
  ]) {
    const base = new T.BoxGeometry(halfWidth * 2 - 0.06, 4.2, end - start)
    const uv = base.getAttribute('uv')
    const p = base.getAttribute('position')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.65 * (p.getX(i) + p.getY(i)), 0.65 * (p.getZ(i) - p.getY(i)))
    base.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(uv.count * 3).fill(shade), 3))
    const bed = new T.Mesh(base, material)
    bed.position.set(0, deckHeight - 2.1 - drop, (start + end) / 2)
    bed.castShadow = bed.receiveShadow = true
    bed.layers.enable(4)
    parent.add(bed)
  }
}

// Rocks at the waterline break the swell. They also enter the shore mask for foam.
function breakwater(parent: T.Group, s: Surfaces) {
  const seed = random(502)
  const scans: T.Mesh[] = []
  s.boulders.traverse((node) => {
    if (node instanceof T.Mesh) scans.push(node)
  })
  const marker = new T.Object3D()
  for (const [row, sample] of [scans[1], scans[2], scans[5]].entries()) {
    const rocks = new T.InstancedMesh(sample.geometry, sample.material, 10)
    rocks.name = 'Setu · boulders'
    for (let i = 0; i < rocks.count; i++) {
      const side = i % 2 ? 1 : -1
      const size = 1.18 + seed() * 1.35
      if (i < 2) marker.position.set(side * (0.65 + row * 1.14), seaLevel - 0.47, bridgeLip - seed() * 0.7)
      else {
        const along = 3 * (Math.floor(i / 2) - 1) + row
        marker.position.set(
          side * (3.29 + seed() * 0.91),
          seaLevel - 0.47 + seed() * 0.43,
          bridgeLip + 0.37 + along * 1.52 + Math.max(0, along - 5) ** 2 * 0.49 + seed() * 0.44,
        )
      }
      marker.scale.set(size, size * (0.75 + seed() * 0.45), size * 1.4)
      marker.rotation.set(0.21 * (seed() - 0.5), tau * seed(), 0.42 * (seed() - 0.5))
      marker.updateMatrix()
      rocks.setMatrixAt(i, marker.matrix)
    }
    rocks.layers.enable(4)
    rocks.castShadow = rocks.receiveShadow = true
    parent.add(rocks)
  }
}

export function causeway(parent: T.Group, s: Surfaces, clock: { value: number }) {
  const stone = s.basalt.clone()
  stone.normalScale.setScalar(0.69)
  stone.roughness = 0.92
  stone.fog = false
  stone.onBeforeCompile = (shader) => {
    shader.uniforms.lampTime = clock
    shader.uniforms.bowlPoint = { value: new T.Vector2(bowl.x, bowl.z) }
    shader.vertexShader =
      'varying vec3 stonePoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      stonePoint=(modelMatrix*vec4(position,1.)).xyz;
    `,
      )
    shader.fragmentShader =
      `
      uniform float lampTime;
      uniform vec2 bowlPoint;
      varying vec3 stonePoint;
      // The feet stay planted. Model the short light falloff under each heel and forefoot.
      float sole(vec2 p,vec2 axis){
        p-=axis*clamp(dot(p,axis),-.087,.093);
        float r=length(p);
        return .16+.59*smoothstep(.012,.085,r)+.25*smoothstep(.035,.23,r);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      float edge=smoothstep(1.29,2.85,abs(stonePoint.x));
      float low=1.-smoothstep(-4.25,-2.7,stonePoint.y);
      float tide=smoothstep(.02,.16,texture2D(map,stonePoint.xz*.17).r);
      float damp=.035+.195*tide+.143*edge+.44*low;
      roughnessFactor=mix(max(.81,roughnessFactor),.38,damp);
      diffuseColor.rgb*=1.-.32*damp;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec2 xz=stonePoint.xz;
      float feet=sole(xz-vec2(-.183,-.217),vec2(.89,-.46))*sole(xz-vec2(-.056,.444),vec2(.9,.44));
      vec2 toe=vec2(-.286,-.958);
      feet*=sole(xz-vec2(2.078,-5.528),toe)*sole(xz-vec2(1.547,-5.597),toe);
      toe.x=-toe.x;
      feet*=sole(xz-vec2(-1.848,-5.593),toe)*sole(xz-vec2(-2.220,-5.898),toe);
      vec2 delta=vec2(abs(xz.x),xz.y)-bowlPoint;
      float pool=1./(.25+dot(delta,delta));
      float flicker=1.+.11*sin(lampTime*10.+xz.x)+.06*sin(23.*lampTime);
      outgoingLight+=diffuseColor.rgb*vec3(.69,.26,.065)*pool*flicker;
      outgoingLight*=feet*mix(vec3(.86,.91,1.),vec3(.17,.27,.45),smoothstep(-1.45,2.9,xz.y));
      float haze=1.-exp(-.017*max(0.,xz.y-4.));
      outgoingLight=mix(outgoingLight,vec3(.046,.084,.154),haze);
      #include <opaque_fragment>
    `,
        )
  }
  paving(parent, stone)
  wall(parent, stone)
  breakwater(parent, s)
}
