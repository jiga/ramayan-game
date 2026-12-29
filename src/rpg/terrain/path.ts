import * as T from 'three'
import type { pools } from './water'
import { texture } from '../../setu/materials'
import { surface } from '../../epic/trail/land'
import moss from '../../setu/assets/aerial_grass_rock-color.webp'
import { columns, rough, rows, south, spacing, stride, west, type Field } from './ground'
import { groundOcclusion, type occlusion } from './occlusion'

const urls = import.meta.glob<string>('./maps/*.webp', { eager: true, import: 'default' })

export async function stoneMaps(name: 'soil' | 'stone' | 'bark') {
  const [map, normalMap, orm] = await Promise.all(
    ['', '-normal', '-orm'].map((t) => texture(urls['./maps/' + name + t + '.webp'], t === '')),
  )
  return new T.MeshStandardMaterial({ map, normalMap, aoMap: orm, roughnessMap: orm, vertexColors: true })
}

// The two materials meet in broken edges. Mix the normal and roughness at the same edge as the colour.
type Film = Awaited<ReturnType<typeof pools>>['wet']
type Shadows = ReturnType<typeof occlusion>['uniforms']
async function coating(field: Field, film: Film, shadows: Shadows) {
  const { region, water } = field
  const sand = region === 'shore',
    rust = region === 'lanka' || region === 'kishkindha',
    garden = region === 'sarayu' || region === 'ayodhya'
  const [soil, stone, grass] = await Promise.all([
    sand ? surface('coast_sand_02') : stoneMaps('soil'),
    garden || region === 'lanka' ? surface('old_sandstone_02') : stoneMaps('stone'),
    texture(moss, true),
  ])
  const wet =
    region === 'hermitage'
      ? 0.63
      : region === 'dandaka'
        ? 0.91
        : region === 'ayodhya'
          ? 0.72
          : region === 'lanka'
            ? 0.29
            : 0.12
  const dirt = new T.Color().fromArray(
    sand ? ([1.52, 1.47, 1.14] as const) : rust ? ([1.54, 0.94, 0.54] as const) : ([1.27, 1.18, 0.94] as const),
  )
  const leaves = new T.Color(garden ? 0x9fcc81 : rust ? 0xe39352 : 0x86bd72)
  const slab = new T.Color(region === 'lanka' ? 0xb19286 : region === 'ayodhya' ? 0xdab899 : 0xb9bab3)
  soil.name = 'Stone and earth'
  soil.customProgramCacheKey = () => 'forest-floor'
  soil.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      ...shadows,
      mulch: { value: grass },
      slabColor: { value: stone.map },
      slabNormal: { value: stone.normalMap },
      slabOrm: { value: stone.roughnessMap },
      puddleView: film.projection,
      puddleMap: film.picture,
      puddle: film.strength,
      planeHeight: film.plane,
      rainTime: film.clock,
      moisture: { value: wet },
      tide: { value: water },
      leaves: { value: leaves },
      soil: { value: dirt },
      stone: { value: slab },
    })
    shader.vertexShader =
      'attribute vec4 roadside; attribute float sunlight; varying vec4 terrain; varying float canopy;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      canopy=sunlight;
      terrain=roadside;`,
      )
    shader.fragmentShader =
      groundOcclusion +
      `
      varying vec4 terrain;
      varying float canopy;
      uniform sampler2D mulch,slabColor,slabNormal,slabOrm;
      uniform float moisture,tide,puddle,planeHeight,rainTime;
      uniform sampler2D puddleMap;
      uniform mat4 puddleView;
      uniform vec3 leaves,soil,stone;
      ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec2 floorUv = vMapUv;
        vec2 stoneUv = floorUv * 0.696;
        vec3 grass=texture2D(mulch,floorUv*.515).rgb;
        vec3 base=texture2D(map,floorUv).rgb;
        vec3 bed=texture2D(slabColor,stoneUv).rgb;
        vec2 roughnessAO=texture2D(roughnessMap,vRoughnessMapUv).gr;
        vec2 paving=texture2D(slabOrm,stoneUv).gr;
        float chips = smoothstep(.17,.87,terrain.r+.39*(paving.y-.69)+.29*(roughnessAO.x-.53));
        float grassCover = smoothstep(.061,1.,terrain.g+grass.g*.43);
        float wash = 1.-smoothstep(tide-.084,tide+.366,terrain.b);
        vec2 finish=mix(roughnessAO,paving,chips);
        float wet=clamp(wash+moisture*smoothstep(.25,.72,terrain.a+.41*(1.-finish.y))*(1.-grassCover*.71),0.,1.);
        vec3 algae=mix(grass*leaves*2.04,grass,0.24);
        vec3 layer=mix(base*soil,algae,grassCover*.913);
        diffuseColor.rgb*=mix(layer,bed*stone,chips)*(.63+.37*finish.y)*(1.-wet*.42);
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        float roughnessFactor=mix(max(.37,finish.x),.19+.145*finish.x,wet);
        roughnessFactor=mix(roughnessFactor,.92,grassCover*(1.-wash));
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 mapN=mix(texture2D(normalMap,vNormalMapUv).rgb,texture2D(slabNormal,stoneUv).rgb,chips)*2.-1.;
        mapN.xy*=1.116-.38*wet;
        normal=normalize(tbn*mapN);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        if(puddle>.0){
          float depth=length(vViewPosition);
          float matte=1.-smoothstep(.063,.296,abs(planeHeight-terrain.b));
          float rain=wet*matte*(1.-smoothstep(8.,17.,depth));
          if(rain>.014){
            vec3 world=vec3(groundPoint.x,planeHeight,groundPoint.z);
            vec4 reflected=puddleView*vec4(world,1.);
            vec2 inset=reflected.xy/reflected.w;
            float edge=smoothstep(.0,.044,min(min(inset.x,1.-inset.x),min(inset.y,1.-inset.y)));
            vec2 swell=texture2D(normalMap,floorUv*1.52+vec2(.073,.044)*rainTime).xy-.5;
            vec2 st=inset+mapN.xy*.041+swell*.019;
            vec3 echo=texture2D(puddleMap,clamp(st,.004,.996)).rgb;
            float shine=.16+.65*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);
            outgoingLight=mix(outgoingLight,echo,rain*edge*shine);
          }
        }
        #include <opaque_fragment>
      `,
        )
        .replace(
          '#include <aomap_fragment>',
          `
        vec3 groundPoint=vec3(floorUv.x/.477,terrain.b,-floorUv.y/.477);
        float sky=skyAccess(groundPoint);
        float direct=mix(1.,.115+.885*canopy,smoothstep(14.,27.,length(vViewPosition)));
        direct*=mix(1.,sky,.58);
        reflectedLight.directDiffuse*=direct;
        reflectedLight.directSpecular*=direct;
        reflectedLight.indirectDiffuse*=sky*(.42+.58*finish.y);
        reflectedLight.indirectSpecular*=sky*(.58+.42*finish.y);
      `,
        )
  }
  soil.addEventListener('dispose', () => {
    grass.dispose()
    stone.map?.dispose()
    stone.normalMap?.dispose()
    stone.roughnessMap?.dispose()
    stone.dispose()
  })
  return soil
}

export async function groundMesh(
  scene: T.Scene,
  field: Field,
  shade: Float32Array,
  sunlight: Float32Array,
  film: Film,
  shadows: Shadows,
) {
  const mat = await coating(field, film, shadows)
  const canopy = new T.BufferAttribute(sunlight, 1)
  const { height, cover, paved, steep } = field
  const total = height.length
  const positions = new T.BufferAttribute(new Float32Array(total * 3), 3)
  const normals = new T.BufferAttribute(new Float32Array(total * 3), 3)
  const colors = new T.BufferAttribute(new Float32Array(total * 3), 3)
  const uvs = new T.BufferAttribute(new Float32Array(total * 2), 2)
  const edge = new T.BufferAttribute(new Float32Array(total * 4), 4)
  const n = new T.Vector3()
  for (let i = 0; i < total; i++) {
    const x = west + (i % stride) * spacing,
      z = south + Math.floor(i / stride) * spacing
    positions.setXYZ(i, x, height[i], z)
    n.set(
      (height[i - 1] ?? height[i]) - (height[i + 1] ?? height[i]),
      2 * spacing,
      (height[i - stride] ?? height[i]) - (height[i + stride] ?? height[i]),
    ).normalize()
    normals.setXYZ(i, n.x, n.y, n.z)
    const grain = rough(x * 0.96, z * 0.96, 1.672)
    const variation = rough(x * 0.063, z * 0.085, 4.2)
    const crack = rough(x * 0.22, z * 0.28, 9.7)
    const brightness = (0.926 + grain * 0.16 + variation * 0.37 + crack * 0.224) * shade[i]
    colors.setXYZ(i, brightness * (1 - variation * 0.137), brightness, brightness * (1 + grain * 0.18))
    uvs.setXY(i, x * 0.477, -z * 0.477)
    edge.setXYZW(
      i,
      paved[i],
      cover[i] * (1 - Math.min(1, steep[i] * 0.69)),
      height[i],
      0.28 + crack * 0.51 + variation * 0.29 + grain * 0.273,
    )
  }
  // Share vertices at the tile edges. Only the indices and bounds change from tile to tile.
  const tile = 64
  for (let row = 0; row < rows; row += tile)
    for (let col = 0; col < columns; col += tile) {
      const indices = new Uint32Array(tile * tile * 6)
      let k = 0,
        min = Infinity,
        max = -Infinity
      for (let j = row; j < row + tile; j++)
        for (let i = col; i < col + tile; i++) {
          const a = i + j * stride
          min = Math.min(min, height[a], height[a + stride], height[a + 1], height[a + stride + 1])
          max = Math.max(max, height[a], height[a + stride], height[a + 1], height[a + stride + 1])
          indices[k++] = a
          indices[k++] = a + stride
          indices[k++] = a + 1
          indices[k++] = a + 1
          indices[k++] = a + stride
          indices[k++] = a + 1 + stride
        }
      const geometry = new T.BufferGeometry()
      const x = west + col * spacing,
        z = south + row * spacing
      geometry.setIndex(new T.BufferAttribute(indices, 1))
      geometry.setAttribute('position', positions)
      geometry.setAttribute('uv', uvs)
      geometry.setAttribute('normal', normals)
      geometry.setAttribute('color', colors)
      geometry.setAttribute('roadside', edge)
      geometry.setAttribute('sunlight', canopy)
      geometry.boundingBox = new T.Box3(
        new T.Vector3(x, min, z),
        new T.Vector3(x + tile * spacing, max, z + tile * spacing),
      )
      geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new T.Sphere())
      const patch = new T.Mesh(geometry, mat)
      patch.name = 'Terrain'
      patch.receiveShadow = true
      scene.add(patch)
    }
}
