// Record the actual game transforms and expressions. The distance test uses all triangles in both surfaces.
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
let poses
try {
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:5363/?test')
  poses = await page.evaluate(async () => {
    const { createGame } = await import('/src/bow.ts')
    const noop = () => {}
    const game = await createGame({
      canvas: document.createElement('canvas'),
      hud: noop,
      sound: noop,
      flash: noop,
      finish: noop,
      touch: false,
    })
    game.resize(1220, 760)
    const hook = game.scene.getObjectByName('Rama • hands').children[1]
    const head = game.scene.getObjectByName('Rama · face and neck')
    const tick = () => game.update(1 / 120)
    for (let i = 0; i < 49; i++) tick()
    game.key('Space', true)
    for (let i = 0; i < 98; i++) tick()
    const start = game.state().time
    const frames = []
    while (frames.length < 450) {
      game.scene.updateMatrixWorld(true)
      const t = game.state().time - start
      const matrix = head.matrixWorld.clone().invert().multiply(hook.matrixWorld)
      const vertices = [0, 500, 2327, 4279, 7391, 8712, 11234].map((i) =>
        hook.getVertexPosition(i, head.position.clone()).applyMatrix4(matrix).toArray(),
      )
      frames.push({
        t,
        matrix: matrix.toArray(),
        hand: hook.morphTargetInfluences.slice(),
        face: head.morphTargetInfluences.slice(),
        vertices,
      })
      if (t > 0.425) break
      if (frames.length === 1) game.key('Space', false)
      tick()
    }
    game.dispose()
    return frames
  })
} finally {
  await browser.close()
}

const result = spawnSync(
  'uv',
  ['run', '--python', '3.12', '--with', 'python-fcl==0.7.0.11', 'tools/rama/head/check_anchor.py'],
  {
    input: JSON.stringify(poses),
    stdio: ['pipe', 'inherit', 'inherit'],
  },
)
if (result.error) throw result.error
process.exitCode = result.status ?? 1
