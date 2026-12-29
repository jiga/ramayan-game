import * as T from 'three'
import type { FortSurfaces } from '../surfaces'

// Read the same basalt at two scales. Rain leaves streaks on the towers. Spray darkens the lower courses.
export function masonry(material: T.MeshStandardMaterial, s: FortSurfaces) {
  const stone = material.clone()
  stone.onBeforeCompile = (shader) => {
    shader.uniforms.lankaGrain = { value: s.basalt.map }
    shader.vertexShader =
      'varying vec3 wallPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec4 wall=vec4(position,1.);
      #ifdef USE_INSTANCING
        wall=instanceMatrix*wall;
      #endif
      wallPoint=(modelMatrix*wall).xyz;
    `,
      )
    shader.fragmentShader =
      'varying vec3 wallPoint; uniform sampler2D lankaGrain;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 st=vec2(wallPoint.x+.71*wallPoint.z,wallPoint.y);
      float wash=texture2D(lankaGrain,st*vec2(.071,.031)).r;
      float speck=texture2D(lankaGrain,st*vec2(.25,.27)).r;
      float salt=1.-smoothstep(-4.7,-2.57,st.y-.9*wash);
      float streak=smoothstep(.03,.19,wash);
      vec3 tint=mix(vec3(.73,.79,.89),vec3(1.2,1.15,1.08),streak);
      tint*=.87+.36*smoothstep(.021,.24,speck);
      diffuseColor.rgb*=mix(tint,vec3(.37,.49,.55),salt);
    `,
      )
  }
  return stone
}
