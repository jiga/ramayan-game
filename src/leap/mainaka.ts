import * as T from 'three'
import { mountainAt } from './flight'
import { relief } from './relief'
type Rock = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>

// Fractures in the wet rock expose gold, especially near the summit.
function mineral(original: T.MeshStandardMaterial) {
  const mat = original.clone()
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float fraction;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      fraction=position.y;
    `,
      )
    shader.fragmentShader =
      'varying float fraction;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      #include <map_fragment>
      float fissure=texture2D(map,vMapUv*.53).r;
      float fissure2=texture2D(map,vMapUv*1.38+.15).g;
      float ore=smoothstep(.145,.38,fissure*1.8+.64*fissure2)*smoothstep(.21,.89,fraction);
      float gold=clamp(ore*1.6,0.,.96);
      diffuseColor.rgb*=vec3(1.24,1.11,.97);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.3,.49,.035)*(.48+fissure2),gold);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.58*roughnessFactor,.3,gold);
    `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
      #include <metalnessmap_fragment>
      metalnessFactor=.75*gold;
    `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=vec3(.27,.105,.004)*gold;
    `,
        )
  }
  return mat
}

export async function mainaka(scene: T.Scene, stacks: Rock[], crag: Rock, boulders: Rock[], leaves: Rock) {
  const mountain = new T.Group()
  mountain.position.z = -mountainAt
  const ore = stacks.map((m) => new T.Mesh(m.geometry, mineral(m.material)))
  const escarpment = new T.Mesh(crag.geometry, mineral(crag.material))
  function place(model: Rock, x: number, y: number, z: number, r: number, h: number, yaw: number) {
    const m = new T.Mesh(model.geometry, model.material)
    m.position.set(x, y, z)
    m.scale.set(r, h, r * 0.86)
    m.rotation.y = yaw
    m.castShadow = m.receiveShadow = true
    if (model !== leaves) m.layers.enable(3)
    mountain.add(m)
  }
  // The upper ridge rises just behind the sun wheel. Large rock buttresses
  // reach the water before the narrow faces on the summit break the surface.
  place(ore[0], -0.4, -2, 0, 22, 13.6, 0.47)
  place(ore[1], -2.5, 2, 0, 10, 12.8, 1.78)
  place(ore[2], 4.1, -1, 2, 11, 11.8, 2.73)
  for (let i = 0; i < 19; i++) {
    const a = i * 2.39996,
      x = Math.cos(a),
      z = Math.sin(a)
    const h = 5.5 + Math.cos(i * 7.43) ** 2 * 6.8
    place(ore[i % 3], x * 7.1, -1.5, z * 6.5, 8.6, h, a)
    place(escarpment, x * 8, -1.2, z * 7.2, 6, h * 0.8, 1.35 - a)
    place(boulders[i % 7], x * 11.4, -1, z * 10.2, 5.4, 1.46 + h * 0.28, a)
    place(leaves, x * 7.1, h - 2.4, z * 6.5, 3.1, 2.37, a)
  }
  scene.add(mountain)
  const shape = relief()
  await shape.bake(mountain)
  mountain.position.y = -19
  return {
    height: (x: number, d: number, f: number) => shape.sample(x, d) - 19 * (1 - f),
    update: (rise: number) => {
      mountain.position.y = -19 * (1 - rise)
      mountain.visible = rise > 0.115
    },
  }
}
