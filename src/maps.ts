import { ImageLoader, Texture, type WebGLRenderer } from 'three'

let phone: Promise<typeof import('./phone-maps') | undefined> | undefined
export function prepareMaps(renderer: WebGLRenderer) {
  if (
    (import.meta.env.MODE === 'pages' || import.meta.env.DEV) &&
    matchMedia('(pointer: coarse)').matches &&
    renderer.extensions.has('WEBGL_compressed_texture_astc')
  ) {
    phone ??= import('./phone-maps').catch(() => undefined)
  }
}

// Decode the original file away from the draw call. ImageBitmap ignores the WebGL flip flag.
async function pixels(url: string, flip: boolean) {
  if (phone && flip) {
    const ready = await (await phone)?.deviceMap(url)
    if (ready) return ready
  }
  if (typeof createImageBitmap === 'function') {
    const response = await fetch(url)
    if (!response.ok) throw Error('Could not load a surface map.')
    const blob = await response.blob()
    try {
      return new Texture(
        await createImageBitmap(blob, {
          imageOrientation: flip ? 'flipY' : 'from-image',
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none',
        }),
      )
    } catch {
      // A browser can support the image format only through an image element.
    }
  }
  const map = new Texture(await new ImageLoader().loadAsync(url))
  map.flipY = flip
  return map
}

// Keep one unmodified template per file only while the scene loads.
// Each material sets its own sampler. Three shares the pixels when these samplers match.
const sources = new Map<string, Promise<Texture>>()
export function releaseMaps() {
  sources.clear()
}

export async function imageMap(url: string, flip = true): Promise<Texture> {
  const key = flip ? url : 'upright:' + url
  let request = sources.get(key)
  if (!request) {
    request = pixels(url, flip)
    sources.set(key, request)
  }
  return (await request).clone()
}
