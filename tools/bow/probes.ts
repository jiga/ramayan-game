import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { createGame } from '../../src/bow'
import coastLight from '../../src/landscape/coast.hdr?url'

// Capture the static lighting with the same renderer, scene and probe positions as the live game.
export async function probes() {
  const canvas = document.createElement('canvas')
  const renderer = new T.WebGLRenderer({ canvas })
  renderer.setDrawingBufferSize(1200, 800, 1)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const env = await new HDRLoader().loadAsync(coastLight)
  env.mapping = T.EquirectangularReflectionMapping
  const gl = renderer.getContext()
  const baker = new T.PMREMGenerator(renderer)
  function encode(frame: T.WebGLRenderTarget) {
    renderer.setRenderTarget(frame)
    const { width, height } = frame
    const pixels = new Float32Array(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, pixels)
    const error = gl.getError()
    if (error) throw Error('Reflection read failed ' + error)
    renderer.setRenderTarget(null)
    const data = new Uint16Array(width * height * 4 + 2)
    data[0] = width
    data[1] = height
    let lit = 0
    for (let i = 0; i < pixels.length; i++) {
      if (!Number.isFinite(pixels[i])) throw Error('Non-finite light')
      if (i % 4 !== 3 && pixels[i] > 0.001) lit++
      data[i + 2] = T.DataUtils.toHalfFloat(pixels[i])
    }
    if (lit < width * height) throw Error('Empty environment ' + lit)
    console.log(width, height, lit, frame.texture.colorSpace, frame.texture.minFilter, frame.texture.mapping)
    const bytes = new Uint8Array(data.buffer)
    let result = ''
    for (let i = 0; i < bytes.length; i += 32768) result += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(result)
  }
  const coast = encode(baker.fromEquirectangular(env))
  const game = await createGame({ canvas, hud() {}, flash() {}, sound() {}, finish() {}, touch: false }, true)
  game.resize(1200, 800)
  const { scene } = game
  scene.environment = env
  scene.onBeforeRender = () => {}
  scene.getObjectByName('Rama')!.visible = false
  scene.userData.bounce.value = 1
  const city = encode(baker.fromScene(scene, 0, 0.055, 365, { size: 256, position: new T.Vector3(0, -0.21, -0.4) }))
  return { city, coast }
}
