import * as T from 'three'

export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const tau = 2 * Math.PI
export const clamp = (x: number) => T.MathUtils.clamp(x, 0, 1)
export function random(seed: number) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

export function haloMap() {
  return paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [at, opacity] of [
      [0, 1],
      [0.08, 0.88],
      [0.22, 0.47],
      [0.47, 0.15],
      [1, 0],
    ]) {
      g.addColorStop(at, 'rgba(255,255,255,' + opacity + ')')
    }
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}

export function glow(map: T.Texture, color: T.ColorRepresentation, size: number) {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map,
      color,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  sprite.scale.setScalar(size)
  return sprite
}
