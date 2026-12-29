// Capture the playable archery scene with the side camera held through the shot.
import * as T from 'three'
import { createGame } from '../../src/bow'
import { cameraPipeline } from '../../src/camera'
import { prepareMaps } from '../../src/maps'
import { prepareShadows } from '../../src/shadows'
import { bindPose } from '../../src/pose'
import { filteredShadows } from '../../src/filtered-shadows'
import { reflection } from '../../src/reflections'
import coast from '../../src/landscape/coast.gzip?url'

export async function take({ width, height, ratio, lead, loose, redraw }: Record<string, number>) {
  const canvas = document.createElement('canvas')
  document.body.append(canvas)
  canvas.style.cssText = 'width:' + width + 'px;height:' + height + 'px'
  const renderer = new T.WebGLRenderer({ canvas, alpha: false, antialias: false, preserveDrawingBuffer: true })
  renderer.setDrawingBufferSize(width, height, ratio)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  prepareMaps(renderer)
  const silent = () => {}
  const [game, env] = await Promise.all([
    createGame({ canvas, touch: true, finish: silent, hud: silent, flash: silent, sound: silent }),
    reflection(coast),
  ])
  const { scene, camera } = game
  scene.environment = env
  bindPose(scene)
  prepareShadows(scene)
  filteredShadows(scene, renderer)
  const present = cameraPipeline(renderer)
  await present.prepare(scene, camera, () => false)
  game.resize(width, height)
  const step = () => game.update(1 / 120)
  for (let i = 0; i < lead * 2; i++) step()
  const lens = camera.clone()
  const { portrait, aperture, focalDistance } = scene.userData
  const oldView = camera.clone()
  type Sight = { aim: { x: number; y: number }; bow: { direction: number[] }; framing: string }
  const read = () => game.state() as Sight
  const aim = { ...read().aim }
  const bearing = read().bow.direction
  const aspect = width / height
  let frame = 0
  return (paint = true, format = 'image/jpeg') => {
    if (frame === loose) {
      game.key('Space', true)
      game.key('Space', false)
    }
    if (frame === redraw) game.pointer('down', aim.x, aim.y)
    // Steer with the normal aim input. The bow, shoulders and draw hand still use the gameplay solver.
    if (frame >= redraw + 10 && frame < redraw + 180) {
      const current = read().bow.direction
      aim.x += (0.18 * (bearing[0] - current[0])) / aspect
      aim.y -= 0.18 * (bearing[1] - current[1])
      game.pointer('move', aim.x, aim.y)
      if (read().framing !== 'side') game.key('KeyC', true)
    }
    if (frame) {
      step()
      step()
    }
    frame++
    const state = game.state()
    if (!paint) return { state }
    oldView.copy(camera)
    camera.copy(lens)
    Object.assign(scene.userData, { portrait, aperture, focalDistance })
    game.beforeRender?.()
    present(scene, camera, 1 / 60)
    game.afterRender?.()
    camera.copy(oldView)
    return { state, pixels: format === 'raw' ? undefined : canvas.toDataURL(format, 0.975).split(',')[1] }
  }
}
