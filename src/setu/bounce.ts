import * as T from 'three'
import { waterShader } from './ripples'

// Capture the moving surfaces from above. Average their diffuse and emitted light over a wider area with height.
// Use the scene's own materials, waves, shadows and moving gold inlay.
export function bounce(
  scene: T.Scene,
  water: T.Mesh,
  land: T.Group,
  waves: { seconds: T.IUniform<number>; wakeMap: T.IUniform<T.Texture> },
) {
  const layer = 6
  const top = new T.OrthographicCamera(-7, 7, 3.5, -3.5, 0.05, 4)
  top.layers.set(layer)
  top.position.y = 2.3
  top.up.set(0, 0, -1)
  top.lookAt(0, 0, 0)
  const field = new T.WebGLRenderTarget(512, 256, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const source: T.IUniform<T.Texture | null> = { value: null }
  const amount = { value: 1 }
  scene.userData.bounce = amount
  const visited = new Set<T.MeshStandardMaterial>()
  function receive(m: T.MeshStandardMaterial, shore = false) {
    if (visited.has(m)) return
    visited.add(m)
    const previous = m.onBeforeCompile.bind(m)
    const key = m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + (shore ? '-shore' : '-crossing')
    m.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer)
      shader.uniforms.floorLight = source
      shader.uniforms.bounceStrength = amount
      shader.vertexShader =
        `
        uniform sampler2D floorLight;
        uniform float bounceStrength;
        varying vec3 returnedLight;
        vec3 gatherFloor(vec3 point,vec3 normal) {
          vec2 uv=point.xz/vec2(14.,-7.)+.5;
          float inside=1.-smoothstep(.37,.50,max(abs(uv.x-.5),abs(uv.y-.5)));
          float height=max(.10,point.y-.13);
          vec2 slope=normal.xz/vec2(14.,-7.);
          // The light from below falls off as the receiving surface turns upward.
          float projected=clamp(.5-.5*normal.y,0.,1.);
          float level=clamp(log2(height*512./14.)+.64,1.,7.);
          vec3 near=textureLod(floorLight,uv+slope*(.22+.73*height),level).rgb;
          vec3 far=textureLod(floorLight,uv+slope*(.38+1.6*height),level+1.32).rgb;
          return 3.14159265 * projected * mix(near,far,.34)*inside;
        }\n` +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        vec4 vertexAt=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          vertexAt=instanceMatrix*vertexAt;
        #endif
        returnedLight=vec3(0.);
        if(!isOrthographic&&bounceStrength>0.) {
          vec3 N=inverseTransformDirection(transformedNormal,viewMatrix);
          returnedLight=bounceStrength*gatherFloor((modelMatrix*vertexAt).xyz,N);
        }
        #include <project_vertex>`,
        )
      shader.fragmentShader =
        'varying vec3 returnedLight;\n' +
        shader.fragmentShader
          .replace(
            '#include <lights_fragment_end>',
            `
         irradiance+=returnedLight;
         #include <lights_fragment_end>
       `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
         if(isOrthographic) outgoingLight=totalDiffuse+totalEmissiveRadiance;
         #include <opaque_fragment>
       `,
          )
      if (shore) {
        shader.uniforms.seconds = waves.seconds
        shader.uniforms.wakeMap = waves.wakeMap
        shader.vertexShader =
          waterShader +
          'varying float tideHeight;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            `
        vec3 pointAt=(modelMatrix*vertexAt).xyz;
        tideHeight=pointAt.y;
        if(abs(tideHeight)<.52) tideHeight-=waterAt(pointAt.xz).z;
        #include <project_vertex>
        `,
          )
        shader.fragmentShader =
          'varying float tideHeight;\n' +
          shader.fragmentShader.replace(
            '#include <roughnessmap_fragment>',
            `
          #include <roughnessmap_fragment>
          float film=1.-smoothstep(.021,.193,tideHeight+.113*(roughnessFactor-.73));
          roughnessFactor=mix(roughnessFactor,.167,film);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.59,.66),film);
        `,
          )
      }
    }
  }
  land.traverse((node) => {
    if (node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial) receive(node.material, true)
  })
  scene.traverse((node) => {
    if (node instanceof T.Light) node.layers.enable(layer)
    if (!(node instanceof T.Mesh) || !(node.material instanceof T.MeshStandardMaterial)) return
    if (node.material.userData.ground) node.layers.enable(layer)
    if (node.material.userData.ground || node instanceof T.SkinnedMesh) receive(node.material)
  })
  water.layers.enable(layer)
  water.renderOrder = -100
  return {
    top,
    draw(renderer: T.WebGLRenderer) {
      source.value = null
      if (amount.value === 0) return
      renderer.setRenderTarget(field)
      renderer.render(scene, top)
      source.value = field.texture
    },
    dispose: () => field.dispose(),
  }
}
