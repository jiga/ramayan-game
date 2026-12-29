import * as T from 'three'
import { vertexNormals } from '../bow/shape'
import { PI } from './materials'

// The pole fixes the left edge. Horizontal, vertical and diagonal threads constrain stretch.
export function banner(geometry: T.PlaneGeometry, size: number, phase: number, x: number, z: number) {
  const pos = geometry.getAttribute('position')
  const cols = geometry.parameters.widthSegments + 1,
    rows = geometry.parameters.heightSegments + 1
  // Keep the solver in double precision. Only the visible surface uses 32-bit positions.
  const points = new Float64Array(3 * pos.count)
  const along = Float64Array.from({ length: cols }, (_, i) => i / (cols - 1))
  const lift = new Float64Array(cols)
  for (let i = 0; i < pos.count; i++) {
    const u = along[i % cols]
    const w = Math.floor(i / cols) / (rows - 1)
    points[i * 3] = size * u * 0.66 * (1 - 0.24 * u * Math.sin(w * PI))
    points[i * 3 + 1] = -size * w * 0.31
    points[i * 3 + 2] = size * 0.017 * u * Math.sin(11 * u + phase)
  }
  const previous = points.slice()
  const links: { a: number; b: number; length: number; pinned: boolean }[] = []
  const drift = new T.Vector3()
  for (let i = 0; i < pos.count; i++) {
    if (!(i % cols)) continue
    const j = Math.floor(i / cols)
    const join = (other: number) => {
      const a = 3 * other,
        b = 3 * i
      const length = drift
        .set(points[b] - points[a], points[b + 1] - points[a + 1], points[b + 2] - points[a + 2])
        .length()
      links.push({ a, b, length, pinned: other % cols === 0 })
    }
    join(i - 1)
    if (j) {
      join(i - cols)
      join(i - cols - 1)
    }
    if (j < rows - 1) join(i + cols - 1)
  }
  let tick = 0
  function update(time: number, dt: number) {
    const damping = Math.exp(-2.94 * dt)
    const force =
      1 + 0.32 * Math.sin(1.21 * time + x * 0.35 + z * 0.26) + 0.19 * Math.sin(2.4 * time + x * 0.47 - z * 0.71)
    const step = dt * dt * size
    for (let col = 1; col < cols; col++) lift[col] = Math.sin(3.9 * along[col] - time * 2.29 + 0.31 * phase)
    for (let row = 0; row < rows; row++) {
      const w = row / (rows - 1)
      for (let col = 1; col < cols; col++) {
        const i = 3 * (row * cols + col),
          u = along[col]
        const pressure = Math.sin(6.67 * u - 4.72 * time + phase + w * 0.831)
        const ripple = Math.sin(18 * u - 8.3 * time + phase + 1.26 * w)
        const px = points[i],
          py = points[i + 1],
          pz = points[i + 2]
        points[i] += (px - previous[i]) * damping
        points[i + 1] += (py - previous[i + 1]) * damping
        points[i + 2] += (pz - previous[i + 2]) * damping
        previous[i] = px
        previous[i + 1] = py
        previous[i + 2] = pz
        points[i] += step * (6.1 * force + 0.74 * pressure)
        points[i + 1] += step * (-1.18 + 1.68 * lift[col] + u * 0.92 * pressure)
        points[i + 2] += step * (force * (6.65 * pressure + 2.27 * ripple) - 1.03 * points[i + 2])
      }
    }
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < links.length; i++) {
        const { a, b, length, pinned } = links[i]
        const dx = points[b] - points[a],
          dy = points[b + 1] - points[a + 1],
          dz = points[b + 2] - points[a + 2]
        const correction = 1 - length / Math.max(1e-6, Math.sqrt(dx * dx + dy * dy + dz * dz))
        const portion = pinned ? correction : 0.483 * correction
        if (!pinned) {
          points[a] += dx * portion
          points[a + 1] += dy * portion
          points[a + 2] += dz * portion
        }
        points[b] -= dx * portion
        points[b + 1] -= dy * portion
        points[b + 2] -= dz * portion
      }
    }
    if (tick++ % 2) return
    pos.array.set(points)
    pos.needsUpdate = true
    vertexNormals(geometry)
  }
  for (let i = -22; i < 0; i++) update(i / 120, 1 / 120)
  return update
}

export type Plant = 'palm' | 'frond' | 'brush'

// Move the trunk and its canopy together. Leaf tips also respond to small turbulent eddies.
export function bendPlant(material: T.Material, kind: Plant, time: { value: number }) {
  material.customProgramCacheKey = () => material.type + '-' + kind
  material.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = time
    shader.vertexShader =
      'uniform float seconds;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 anchor=(instanceMatrix*vec4(${kind === 'frond' ? '-.146,-.955,-.006' : '0.,0.,0.'},1.)).xyz;
      float phase=dot(anchor.xz,vec2(.35,.26));
      float gust=1.+.32*sin(1.21*seconds+phase)+.19*sin(2.4*seconds+dot(anchor.xz,vec2(.47,-.71)));
      float sway=.027*sin(seconds*1.62+phase)+.014*sin(seconds*2.56+phase*.73+.31);
      float weight=${kind === 'frond' ? '1.' : kind === 'palm' ? 'pow(clamp((position.y+.045),0.,1.),2.)' : 'smoothstep(.0,.86,position.y)'};
      vec3 localWind=normalize(vec3(-.83,0.,.55)*mat3(instanceMatrix));
      transformed+=localWind*weight*(sway+.022)*gust;
      ${
        kind === 'frond'
          ? `
      float u=length(position.xz);
      float wave=seconds*3.99+phase+position.z*7.+position.x*6.;
      transformed.y+=u*(.061*gust*sin(wave)+.022*sin(2.3*wave));
      transformed.xz+=u*localWind.xz*.073*gust*sin(wave*.78);`
          : kind === 'brush'
            ? `
      transformed.y+=weight*.029*sin(3.8*seconds+phase+position.z*4.);
      transformed.x+=weight*.029*sin(5.8*seconds+position.x*7.-phase);`
            : ''
      }
    `,
      )
  }
}
