import * as T from 'three'
import { columns, rows, step } from './sheet'

export const seamSize = 32
const renderRows = 2 * rows - 1
const total = seamSize * renderRows
const point = () => new T.Vector3()

// The weave stays on the same sample grid as the fabric moves.
function sample(size: number, stride: number, t: number) {
  const k = Math.floor(t),
    u = t - k,
    u2 = u * u,
    u3 = u2 * u
  return {
    a: Math.max(0, k - 1) * stride,
    b: k * stride,
    c: Math.min(size - 1, k + 1) * stride,
    d: Math.min(size - 1, k + 2) * stride,
    wa: 0.5 * (-u + 2 * u2 - u3),
    wb: 1 - 0.5 * (5 * u2 - 3 * u3),
    wc: 0.5 * (u + 4 * u2 - 3 * u3),
    wd: 0.5 * (-u2 + u3),
  }
}
const along = Array.from({ length: renderRows }, (_, r) => sample(rows, columns, r * 0.5))
const across = Array.from({ length: seamSize }, (_, c) => sample(columns, 1, (c * (columns - 1)) / (seamSize - 1)))
function interpolate(out: T.Vector3, values: T.Vector3[], offset: number, s: ReturnType<typeof sample>) {
  out.copy(values[offset + s.a]).multiplyScalar(s.wa)
  out.addScaledVector(values[offset + s.b], s.wb)
  out.addScaledVector(values[offset + s.c], s.wc)
  out.addScaledVector(values[offset + s.d], s.wd)
}

/** The fitted sash and the free end use the same woven leaves. */
function embroidery(root: T.Group, base: T.MeshStandardMaterial) {
  let yarn = base
  root.traverse((node) => {
    if (node instanceof T.Mesh && node.material.name === 'Brocade') yarn = node.material
  })
  return new T.MeshPhysicalMaterial({
    name: 'ZariSilk',
    side: T.DoubleSide,
    map: yarn.map,
    normalMap: yarn.normalMap,
    normalScale: yarn.normalScale,
    metalness: 1,
    metalnessMap: yarn.metalnessMap,
    roughness: 1,
    roughnessMap: yarn.roughnessMap,
    sheen: 0.3,
    sheenColor: 0xffae43,
    sheenRoughness: 0.56,
  })
}

/** The embroidery shares every moving vertex with the fabric along its edge. */
export function weave(root: T.Group, wrap: T.SkinnedMesh) {
  const base = wrap.material as T.MeshStandardMaterial
  const silk = new T.MeshPhysicalMaterial({
    name: 'SaffronSilk',
    side: T.DoubleSide,
    map: base.map,
    color: 0xfffad4,
    vertexColors: true,
    metalness: 1,
    metalnessMap: base.metalnessMap,
    roughnessMap: base.roughnessMap,
    normalMap: base.normalMap,
    normalScale: new T.Vector2(1.44, 1.76),
    sheen: 0.3,
    sheenColor: 0xffa04b,
    sheenRoughness: 0.67,
  })
  silk.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      // The upward folds catch warm light. The lower folds face the sea.
      vec3 face = inverseTransformDirection(normal,viewMatrix);
      float lift=smoothstep(-.68,.62,face.y);
      outgoingLight*=mix(vec3(.41,.41,.31),vec3(2.728,3.82,1.19),lift);
      // The silk transmits light across the crest of each fold.
      float fringe=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
      outgoingLight+=diffuseColor.rgb*vec3(.225,.206,.075)*(.46+fringe+lift);
      #if NUM_DIR_LIGHTS > 0
        float transmitted=pow(max(dot(-normal,directionalLights[0].direction),0.),1.86);
        outgoingLight+=transmitted*diffuseColor.rgb*directionalLights[0].color*vec3(.86,.66,.145);
      #endif
      #include <opaque_fragment>
    `,
    )
  }
  base.normalScale.set(1.37, 1.52)
  base.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 outward=inverseTransformDirection(normal,viewMatrix);
      float gloss=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
      outgoingLight*=vec3(.959,1.059,.69);
      outgoingLight+=diffuseColor.rgb*vec3(.085,.072,.009)*(.42+2.*gloss+max(0.,outward.y));
      #if NUM_DIR_LIGHTS > 0
        // The back fold clears the shoulder. The body blocks light through the silk across the chest.
        float freeFold=smoothstep(2.29,2.86,vMapUv.x);
        for (int k=0; k<NUM_DIR_LIGHTS; ++k) {
          float through=pow(max(dot(-normal,directionalLights[k].direction),0.),1.65);
          outgoingLight+=freeFold*through*diffuseColor.rgb*directionalLights[k].color*vec3(.57,.47,.18);
        }
      #endif
      #include <opaque_fragment>
    `,
    )
  }
  const thread = embroidery(root, base)
  const positions = new T.BufferAttribute(new Float32Array(total * 3), 3).setUsage(T.DynamicDrawUsage)
  const uv = new T.BufferAttribute(new Float32Array(total * 2), 2)
  const brocadeUV = new T.BufferAttribute(new Float32Array(total * 2), 2)
  const colors = new T.BufferAttribute(new Float32Array(total * 3), 3)
  const normals = new T.BufferAttribute(new Float32Array(total * 3), 3).setUsage(T.DynamicDrawUsage)
  const field: number[] = [],
    gold: number[] = []
  const u0 = wrap.geometry.getAttribute('uv')
  const start = u0.count - seamSize
  const baseColor = wrap.geometry.getAttribute('color')
  for (let i = 0; i < total; i++) {
    const r = (i / seamSize) | 0,
      c = i % seamSize
    const t = r / (renderRows - 1)
    uv.setXY(i, u0.getX(start + c) + t * 3.46, c / (seamSize - 1))
    if (c >= 6 && c <= 25 && r >= renderRows - 3) brocadeUV.setXY(i, (4 * (c - 6)) / 19, (r - renderRows + 3) / 2)
    else brocadeUV.setXY(i, 23 + t * 15.5, (c - (c < 16 ? 1 : 22)) / (c < 16 ? 2 : 8))
    const shade = T.MathUtils.lerp(
      baseColor.getX(start + c),
      0.79 * (1 - 0.77 * (1 - T.MathUtils.smoothstep(t, 0.11, 0.45))),
      T.MathUtils.smoothstep(t, 0, 0.12),
    )
    colors.setXYZ(i, shade, shade, shade)
    if (!c || !r) continue
    const band = (c > 1 && c <= 3) || (c > 22 && c <= 30) || (r >= renderRows - 2 && c > 6 && c <= 25)
    const idx = [i - seamSize - 1, i, i - 1, i - seamSize - 1, i - seamSize, i]
    const triangles = band ? gold : field
    triangles.push(...idx)
  }
  const fabric = new T.BufferGeometry()
    .setAttribute('position', positions)
    .setAttribute('uv', uv)
    .setAttribute('color', colors)
  const border = new T.BufferGeometry().setAttribute('position', positions).setAttribute('uv', brocadeUV)
  fabric.setAttribute('normal', normals)
  border.setAttribute('normal', normals)
  fabric.setIndex(field)
  border.setIndex(gold)
  const cloth = new T.Mesh(fabric, silk),
    bands = new T.Mesh(border, thread)
  for (const piece of [cloth, bands]) {
    piece.name = piece.material.name
    piece.frustumCulled = false
    piece.castShadow = piece.receiveShadow = true
    root.add(piece)
  }

  const grid = Array.from({ length: renderRows * columns }, point)
  const p = point(),
    a = point(),
    b = point()
  const join = 9
  const ends = Array.from({ length: seamSize }, point)
  const slopes = Array.from({ length: seamSize }, point)
  const support = join + 3
  const weft = Array.from({ length: (support + 1) * columns }, point)
  const warp = Array.from({ length: rows * columns }, point)
  const softness = Array.from({ length: support + 1 }, (_, i) => 1 - T.MathUtils.smoothstep(i, 5.5, support))
  return function display(nodes: T.Vector3[], seam: T.Vector3[], tangent: T.Vector3[], inverse: T.Matrix4) {
    // A sharp change of direction at the gathered seam can turn a cubic patch inside out.
    // Smooth across and along the pleats before interpolation. Keep the attachment points exact.
    for (let i = 0; i < weft.length; i++) {
      const c = i % columns
      const weight = softness[Math.floor(i / columns)]
      if (!c || c === columns - 1) {
        weft[i].lerpVectors(nodes[i], nodes[i + (c ? -1 : 1)], 0.189 * weight)
      } else {
        a.lerpVectors(nodes[i - 1], nodes[i + 1], 0.5)
        weft[i].lerpVectors(nodes[i], a, 0.42 * weight)
      }
    }
    for (let i = 0; i < nodes.length; i++) {
      const r = Math.floor(i / columns)
      if (!r || r >= support) warp[i].copy(nodes[i])
      else {
        a.lerpVectors(weft[i - columns], weft[i + columns], 0.5)
        warp[i].lerpVectors(weft[i], a, 0.73 * softness[r])
      }
    }
    for (let r = 0; r < renderRows; r++)
      for (let c = 0; c < columns; c++) {
        if (r % 2) interpolate(grid[r * columns + c], warp, c, along[r])
        else grid[r * columns + c].copy(warp[(r / 2) * columns + c])
      }
    // Match both tangents where the gathered edge opens into the free cloth.
    for (let c = 0; c < seamSize; c++) {
      interpolate(ends[c], grid, join * columns, across[c])
      interpolate(a, grid, (join + 1) * columns, across[c])
      interpolate(b, grid, (join - 1) * columns, across[c])
      slopes[c].subVectors(a, b).normalize()
    }
    for (let r = 0; r < renderRows; r++)
      for (let c = 0; c < seamSize; c++) {
        const index = r * seamSize + c
        if (r < join) {
          const x = r / join,
            y = 1 - x
          const length = Math.min(seam[c].distanceTo(ends[c]), step * join * 0.5)
          p.copy(seam[c]).multiplyScalar(y * y * (1 + 2 * x))
          p.addScaledVector(ends[c], x * x * (1 + 2 * y))
          p.addScaledVector(tangent[c], length * x * y * y)
          p.addScaledVector(slopes[c], -length * x * x * y)
        } else interpolate(p, grid, r * columns, across[c])
        p.applyMatrix4(inverse)
        positions.setXYZ(index, p.x, p.y, p.z)
      }
    positions.needsUpdate = true
    const data = positions.array
    for (let i = 0; i < total; i++) {
      const l = i % seamSize === 0 ? i : i - 1,
        h = i % seamSize === seamSize - 1 ? i : i + 1
      const u = i < seamSize ? i : i - seamSize,
        d = i + seamSize >= total ? i : i + seamSize
      a.set(data[h * 3] - data[l * 3], data[h * 3 + 1] - data[l * 3 + 1], data[h * 3 + 2] - data[l * 3 + 2])
      b.set(data[d * 3] - data[u * 3], data[d * 3 + 1] - data[u * 3 + 1], data[d * 3 + 2] - data[u * 3 + 2])
      p.crossVectors(a, b).normalize()
      normals.setXYZ(i, p.x, p.y, p.z)
    }
    normals.needsUpdate = true
  }
}
