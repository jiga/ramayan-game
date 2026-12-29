// Start the Vite server, then run these commands from the repository root.
// node tools/bow/daylight/export.mjs output/scene.bin
// c++ -std=c++17 -O3 -pthread tools/bow/daylight/trace.cpp -o output/trace
// output/trace output/scene.bin src/bow/daylight.bin
// Rebuild after a change to static geometry, surface colours or the sun.
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
import { FloatType } from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

// Fit the open sky to the same coast HDR as the renderer. The sun has its own shadow ray.
function sky() {
  const file = readFileSync('src/landscape/coast.hdr')
  const { width, height, data } = new HDRLoader().setDataType(FloatType).parse(file.buffer)
  const sum = [0, 0, 0]
  let weight = 0
  for (let y = 0; y < height / 2; y++) {
    const w = Math.sin((Math.PI * (y + 0.5)) / height)
    for (let x = 0; x < width; x++) {
      const offset = 4 * (y * width + x)
      for (let k = 0; k < 3; k++) sum[k] += w * Math.min(2, data[offset + k])
      weight += w
    }
  }
  return sum.map((x) => (x / weight) * Math.PI)
}

if (!process.argv[2]) throw new Error('Specify the output path for the scene geometry.')
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  await page.routeWebSocket(/.*/, () => {})
  await page.goto(new URL('/?test', process.env.BASE || 'http://127.0.0.1:5363').href)
  const result = await page.evaluate(async (sky) => {
    const [T, { loadSurfaces }, { buildWorld }, { sootField }, { grid, response, solids }, { seaLevel }] =
      await Promise.all([
        import('/node_modules/three/build/three.core.js'),
        import('/src/bow/surfaces.ts'),
        import('/src/bow/world.ts'),
        import('/src/bow/fire.ts'),
        import('/src/bow/daylight.ts'),
        import('/src/bow/physics.ts'),
      ])
    const scene = new T.Scene()
    buildWorld(scene, await loadSurfaces(), sootField())
    scene.updateMatrixWorld(true)
    const meshes = solids(scene)
    const direct = scene.children.find((o) => o.isDirectionalLight)
    const ambient = scene.children.find((o) => o.isHemisphereLight)
    const sun = direct.position.clone().sub(direct.target.position).normalize()
    const sunColor = direct.color.clone().multiplyScalar(direct.intensity * response.sun)
    const skyColor = new T.Color(...sky).multiplyScalar(scene.environmentIntensity)
    skyColor.add(ambient.color.clone().multiplyScalar(ambient.intensity)).multiplyScalar(response.sky)
    const first = [
      ...sun.toArray(),
      ...sunColor.toArray(),
      ...skyColor.toArray(),
      seaLevel,
      ...grid.origin,
      grid.pitch,
      ...grid.size,
    ]
    const count = (m) => (m.isInstancedMesh ? m.count : 1)
    const vertexCount = meshes.reduce((n, m) => n + count(m) * m.geometry.attributes.position.count, 0)
    const indexCount = meshes.reduce(
      (n, m) => n + count(m) * (m.geometry.index?.count ?? m.geometry.attributes.position.count),
      0,
    )
    first.push(vertexCount, indexCount)
    const stride = 9
    const bytes = new ArrayBuffer(4 * (first.length + stride * vertexCount + indexCount))
    const header = new Float32Array(bytes, 0, first.length)
    header.set(first)
    const vertices = new Float32Array(bytes, header.byteLength, stride * vertexCount)
    const indices = new Uint32Array(bytes, header.byteLength + vertices.byteLength)
    const colors = new Map()
    // A filtered albedo per material avoids aliasing high-frequency grain along indirect paths.
    function average(map) {
      if (!map) return new T.Color(1, 1, 1)
      if (colors.has(map)) return colors.get(map)
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 128
      const ctx = canvas.getContext('2d')
      ctx.drawImage(map.image, 0, 0, 128, 128)
      const { data } = ctx.getImageData(0, 0, 128, 128)
      const sum = new T.Color(0, 0, 0)
      const c = new T.Color()
      for (let i = 0; i < data.length; i += 4)
        sum.add(c.setRGB(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, map.colorSpace))
      sum.multiplyScalar(4 / data.length)
      colors.set(map, sum)
      return sum
    }
    const point = new T.Vector3(),
      tint = new T.Color()
    const transform = new T.Matrix4(),
      normalMatrix = new T.Matrix3()
    let cursor = 0,
      element = 0,
      receivers = 0
    for (const mesh of meshes) {
      const { material, geometry } = mesh
      const { position, normal, color } = geometry.attributes
      const base = material.color.clone().multiply(average(material.map))
      // Negative colour marks emissive windows. Metals absorb the diffuse part of the light.
      if (material.isMeshBasicMaterial) base.multiplyScalar(-1)
      for (let copy = 0; copy < count(mesh); copy++) {
        transform.identity()
        if (mesh.isInstancedMesh) mesh.getMatrixAt(copy, transform)
        transform.premultiply(mesh.matrixWorld)
        normalMatrix.getNormalMatrix(transform)
        for (let j = 0; j < (geometry.index?.count ?? position.count); j++)
          indices[element++] = cursor + (geometry.index?.getX(j) ?? j)
        for (let j = 0; j < position.count; j++, cursor++) {
          const i = stride * cursor
          point.fromBufferAttribute(position, j).applyMatrix4(transform).toArray(vertices, i)
          if (material.isMeshStandardMaterial) {
            point
              .fromBufferAttribute(normal, j)
              .applyNormalMatrix(normalMatrix)
              .toArray(vertices, i + 3)
            receivers++
          }
          if (material.vertexColors && color) tint.fromBufferAttribute(color, j).multiply(base)
          else tint.copy(base)
          if (material.isMeshStandardMaterial) {
            const k = material.metalness
            for (const channel of ['r', 'g', 'b']) {
              const c = tint[channel]
              tint[channel] = Math.min(0.9, ((1 - k) * c ** response.colorPower + k * c) * (1 - k))
            }
          }
          tint.toArray(vertices, i + 6)
        }
      }
    }
    window.geometryBytes = new Uint8Array(bytes)
    return { vertexCount, indexCount, receivers, meshes: meshes.length, bytes: bytes.byteLength, first }
  }, sky())
  const chunks = []
  for (let from = 0; from < result.bytes; from += 1024 * 1024) {
    const chunk = await page.evaluate((from) => {
      const data = window.geometryBytes.subarray(from, from + 1024 * 1024)
      return data.toBase64()
    }, from)
    chunks.push(Buffer.from(chunk, 'base64'))
  }
  writeFileSync(process.argv[2], Buffer.concat(chunks))
  console.log(result)
} finally {
  await browser.close()
}
