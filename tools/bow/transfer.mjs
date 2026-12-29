// Verify the light and shadow as the second arrow forms while the first one is still airborne.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await browser.newPage()
  await p.routeWebSocket(/.*/, () => {})
  await p.goto('http://127.0.0.1:5363/?test')
  const report = await p.evaluate(async () => {
    const [
      T,
      { createArcher },
      { haloMap },
      { loadSurfaces },
      { createArrow, chargeArrow, createWeapon, arrowLight },
      { sootField },
      { costumeLight },
      { nockTime, reloadTime, arrowLength },
    ] = await Promise.all([
      import('/node_modules/three/build/three.module.js'),
      import('/src/rama/archer.ts'),
      import('/src/bow/art.ts'),
      import('/src/bow/surfaces.ts'),
      import('/src/bow/weapon.ts'),
      import('/src/bow/fire.ts'),
      import('/src/rama/reflection.ts'),
      import('/src/bow/physics.ts'),
    ])
    const [model, assets] = await Promise.all([createArcher(sootField()), loadSurfaces()])
    const root = new T.Scene(),
      halo = haloMap()
    root.userData.bounce = { value: 1 }
    const bow = createWeapon(root, halo, assets, model)
    const loaded = root.getObjectByName('Divine arrow')
    const other = createArrow(assets)
    const charge = chargeArrow(other, halo, arrowLight())
    root.add(other)
    charge(0, 1, 1)
    const update = costumeLight(root, model.root)
    const shader = (material, key) => {
      const copy = { ...T.ShaderLib[key], uniforms: {} }
      material.onBeforeCompile(copy, {})
      return copy
    }
    const skin = shader(model.root.getObjectByName('Rama · face and neck').material, 'standard')
    const parts = loaded.children.filter((node) => node.morphTargetInfluences)
    for (const part of parts) {
      const main = shader(part.material, 'standard')
      const depth = shader(part.customDepthMaterial, 'depth')
      if (main.uniforms.formed !== depth.uniforms.formed || main.uniforms.formed !== loaded.userData.radiant.formed)
        throw Error('The shadow has a different shaft length')
      for (const s of [main, depth])
        if (!s.fragmentShader.includes('if(along>formed)discard')) throw Error('Missing cutoff')
    }
    const colors = () => skin.uniforms.sunlight.value.flatMap((light) => light.toArray())
    const heading = new T.Vector3(0.04, 0.095, -1).normalize()
    bow.align(0, 0, heading, 1)
    bow.fire(1)
    let error = 0,
      moving = 0,
      seen = 0,
      previous,
      modeChange = 0,
      min = Infinity,
      max = 0
    for (let i = 1; i <= Math.ceil(120 * reloadTime); i++) {
      const t = i / 120
      bow.align(1 / 120, t, heading, 0)
      if (t < nockTime) continue
      other.position.copy(heading).multiplyScalar(t * 87)
      other.visible = false
      update()
      const base = colors()
      other.visible = true
      update()
      const current = colors()
      error = Math.max(error, ...base.map((v, k) => Math.abs(current[k] - v)))
      const segment = loaded.userData.radiant.formed.value
      if (segment > 0 && segment < arrowLength) seen++
      if (previous) moving = Math.max(moving, ...current.map((n, k) => Math.abs(n - previous[k])))
      previous = current
      min = Math.min(min, segment)
      max = Math.max(max, segment)
      const active = loaded.userData.radiant.power
      const saved = active.value
      active.value = 0
      update()
      const dark = colors()
      modeChange = Math.max(modeChange, ...dark.map((v, k) => Math.abs(current[k] - v)))
      active.value = saved
    }
    model.dispose()
    return { meshes: parts.length, formationSamples: seen, min, max, error, moving, modeChange }
  })
  console.log(report)
  assert(report.meshes >= 3 && report.formationSamples >= 18 && report.min < 0.02 && report.max > 0.85)
  assert.equal(report.error, 0, 'A distant arrow altered light from the new shaft')
  assert(report.moving > 0 && report.modeChange > 0.001, 'The cloth should receive light from the moving shaft')
} finally {
  await browser.close()
}
