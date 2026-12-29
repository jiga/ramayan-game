import * as T from 'three'
import { broadleaf, coconut } from '../leap/forest'
import { random, tau } from './art'
import type { Surfaces } from './surfaces'

type Site = [number, number, number, number, number, number, number]
function gather(source: T.Object3D) {
  const meshes: T.Mesh[] = []
  source.traverse((o) => {
    if (o instanceof T.Mesh) meshes.push(o)
  })
  return meshes
}

function place(scene: T.Scene, model: T.Mesh, sites: Site[], shadow = true) {
  const mesh = new T.InstancedMesh(model.geometry, model.material, sites.length)
  const transform = new T.Object3D()
  for (const [j, [x, y, z, w, h, d, rot]] of sites.entries()) {
    transform.position.set(x, y, z)
    transform.scale.set(w, h, d)
    transform.rotation.y = rot
    transform.updateMatrix()
    mesh.setMatrixAt(j, transform.matrix)
  }
  mesh.castShadow = mesh.receiveShadow = shadow
  if (shadow) mesh.layers.enable(4)
  scene.add(mesh)
}

export function coast(scene: T.Scene, s: Surfaces) {
  const randomize = random(837)
  place(scene, gather(s.wall)[0], [
    [0, -5.67, -112, 1.42, 1.04, 2, 0],
    [-76, -5.71, -167, 0.87, 1.36, 2, 0.26],
    [104, -5.7, -176, 1.36, 1.28, 2.3, -0.12],
  ])
  const spurs: Site[] = [
    [-40, -5.62, -113, 3.4, 2.52, 5, 0.26],
    [38, -6, -117, 4, 2.52, 6, -0.1],
    [-101, -6, -146, 7, 5, 5, -0.45],
    [116, -7, -143, 6.5, 4.72, 6, 0.49],
    [-51, -6.1, -69, 4.78, 2.77, 4.46, 0.15],
    [52, -6, -78, 3.74, 2.17, 4.37, -0.23],
    [30, -6, -37, 1.88, 1.9, 3.07, 0.32],
    [-25, -6, -36, 1.67, 1.95, 2.23, 0.81],
  ]
  const palms: Site[] = [],
    green: Site[] = [],
    rock: Site[] = []
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 30; j++) {
      const x = sign * (20 + randomize() * 46),
        z = -107 + randomize() * 12
      const r = 1.8 + randomize() * 3.4
      green.push([x, 1 + randomize() * 1.2, z, r, r * 1.03, r, randomize() * tau])
    }
    for (let j = 0; j < 25; j++) {
      const x = sign * (3 + randomize() * 54)
      const size = 2.32 + randomize() * 2.5
      rock.push([
        x,
        -5.87,
        -88 - Math.abs(x) * 0.28 + randomize() * 4,
        size,
        size * 0.72,
        size * 0.93,
        randomize() * tau,
      ])
    }
    for (let j = 0; j < 9; j++) {
      const radius = 1.3 + randomize() * 1.88
      const x = sign * (14 + randomize() * 13.32)
      rock.push([x, -5.44, -23 - randomize() * 15, radius, radius, radius, randomize() * tau])
    }
    for (let j = 0; j < 5; j++) {
      const x = sign * (26 + randomize() * 2.8),
        z = -39 - randomize() * 1.7
      const h = 4.3 + randomize() * 5.8
      palms.push([x, -1.21, z, h, h, h, randomize() * tau])
    }
  }
  for (const [x, y, z, w, h] of spurs) {
    for (let i = 0; i < 27; i++) {
      const r = 0.49 * h + randomize() * 1.17 * h
      green.push([
        x + (randomize() - 0.5) * w * 5.2,
        y + h * (1.82 + randomize() * 0.74),
        z - 0.53 * w,
        r,
        r * 0.83,
        r,
        randomize() * tau,
      ])
    }
    if (Math.abs(z) < 53) continue
    for (let i = 0; i < 3; i++) {
      const r = (1.81 + randomize() * 1.77) * h
      palms.push([x + (randomize() - 0.5) * w * 4, y + h * 2.36, z - w, r, r, r, randomize() * tau])
    }
  }
  place(scene, gather(s.headland)[0], spurs)
  place(scene, gather(s.ledge)[0], [
    [-8, -5.22, -88, 1.07, 0.96, 0.731, -0.27],
    [19, -5.4, -46, 0.56, 0.91, 0.62, -0.16],
    [-28, -5.14, -35, 0.55, 1, 0.59, -1.45],
  ])
  gather(s.boulders).forEach((model, i, all) =>
    place(
      scene,
      model,
      rock.filter((_, j) => j % all.length === i),
    ),
  )
  const canopy = broadleaf(s.leaves),
    palmsModel = coconut(7334)
  const clock = { value: 0 }
  for (const { material } of [canopy, palmsModel]) {
    const hook = material.onBeforeCompile,
      key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => key + 'tradeWind'
    material.onBeforeCompile = (shader, renderer) => {
      hook.call(material, shader, renderer)
      shader.uniforms.windPhase = clock
      shader.vertexShader =
        'uniform float windPhase;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        vec3 root=instanceMatrix[3].xyz;
        float phase=root.x*.214+root.z*.23+1.68*windPhase;
        float gust=sin(phase)+.37*cos(2.18*phase);
        float bend=pow(clamp(position.y,0.,1.14),2.62);
        transformed.x-=.022*bend*(.62+gust);
        transformed.z+=.016*bend*cos(phase+position.x);
        transformed.y+=.011*bend*sin(3.4*phase+position.z*14.);
      `,
        )
    }
  }
  place(scene, canopy, green, false)
  place(scene, palmsModel, palms, false)
  for (const [i, plant] of gather(s.brush).entries()) {
    const sites: Site[] = []
    for (const side of [-1, 1])
      for (let k = 0; k < 7; k++) {
        const r = 0.8 + randomize() * 2.12
        sites.push([side * (21 + randomize() * 7), -3 + i * 0.34, -36 - randomize() * 3.2, r, r, r, randomize() * tau])
      }
    place(scene, plant, sites, false)
  }
  return (time: number) => {
    clock.value = time
  }
}
