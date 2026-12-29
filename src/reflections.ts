import {
  CubeUVReflectionMapping,
  DataTexture,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  RGBAFormat,
} from 'three'

export async function unpack(file: Response) {
  if (!file.ok) throw Error('A light map could not load.')
  if (file.body && typeof DecompressionStream === 'function') {
    const stream = file.body.pipeThrough(new DecompressionStream('gzip'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }
  const { gunzipSync } = await import('three/addons/libs/fflate.module.js')
  return gunzipSync(new Uint8Array(await file.arrayBuffer()))
}

// Restore the original half-float light samples. The file stores each channel as differences between adjacent pixels.
export async function reflection(url: string) {
  const data = await unpack(await fetch(url))
  const size = new DataView(data.buffer, data.byteOffset, 4)
  const width = size.getUint16(0, true)
  const height = size.getUint16(2, true)
  const n = width * height
  if (!n || data.length !== n * 8 + 4) throw Error('The reflection map is incomplete.')
  const pixels = new Uint16Array(4 * n)
  for (let channel = 0; channel < 4; channel++) {
    const start = 4 + n * channel
    let previous = 0
    for (let i = 0; i < n; i++) {
      previous = (previous + (data[start + i] | (data[start + i + 4 * n] << 8))) & 65535
      pixels[4 * i + channel] = previous
    }
  }
  const map = new DataTexture(pixels, width, height, RGBAFormat, HalfFloatType)
  map.mapping = CubeUVReflectionMapping
  map.magFilter = map.minFilter = LinearFilter
  map.colorSpace = LinearSRGBColorSpace
  map.needsUpdate = true
  return map
}
