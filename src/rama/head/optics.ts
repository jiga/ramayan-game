import * as T from 'three'

// The iris is below the cornea. Its pigment follows the eye, while reflections follow the light.
export function eyes(map: T.Texture, neutral: boolean) {
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const glass = new T.MeshPhysicalMaterial({
    color: 0xfff5ed,
    roughness: 0.38,
    clearcoat: 0.22,
    clearcoatRoughness: 0.105,
    ior: 1.376,
    specularIntensity: 0.18,
  })
  glass.customProgramCacheKey = () => (neutral ? 'eye-journey' : 'eye-draw')
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.irisPigment = { value: map }
    const optics = 'varying vec3 globe,eyeView,cornea;\n'
    shader.vertexShader =
      optics +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      globe=normalize(position);
      eyeView=normalize((cameraPosition-(modelMatrix*vec4(position,1.)).xyz)*mat3(modelMatrix));
      cornea=normalMatrix*normalize(globe*vec3(1.56,1.56,1.));
    `,
      )
    shader.fragmentShader =
      optics +
      'uniform sampler2D irisPigment;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec3 d=normalize(globe);
        vec3 cap=normalize(d*vec3(1.56,1.56,1.));
        vec3 through=refract(-normalize(eyeView),cap,1./1.376);
        vec2 disc=d.xy+through.xy*clamp((-.852-d.z)/max(.21,through.z),0.,.21);
        float radial=length(disc);
        float footprint=clamp(fwidth(radial),.015,.13);
        float window=1.-smoothstep(.44-footprint,.451+footprint,radial);
        float shade=(1.-.59*smoothstep(-.11,.32,d.y))*(1.-.54*smoothstep(.52,.94,length(vec2(d.x,d.y*1.86))));
        vec3 brown=texture2D(irisPigment,.5+disc*1.085).rgb*vec3(1.49,2.21,2.45);
        float limbus=smoothstep(.34,.439,radial);
        float pupil=1.-smoothstep(.113,.159,radial);
        float caustic=smoothstep(-.02,-.02+.36,-disc.y)*(1.-limbus)*(1.-pupil);
        brown=mix(brown*(1.-.59*limbus),vec3(.0024,.0018,.0014),pupil);
        brown+=caustic*(.37*brown+vec3(.012,.005,.0015));
        // The tear film covers a warm, translucent sclera. Small vessels fade with distance.
        vec3 white=mix(vec3(.41,.386,.346),vec3(.32,.136,.104),smoothstep(.49,.91,radial));
        float vessels=sin(46.*d.y+6.*sin(4.*d.x)+1.6*sin(17.*d.x+12.*d.y));
        white.gb*=1.-.147*smoothstep(.74,1.,vessels)*smoothstep(.53,.85,radial)*(1.-smoothstep(.014,.057,footprint));
        diffuseColor.rgb=mix(white,brown,window)*shade;
      `,
        )
        .replace(
          '#include <clearcoat_normal_fragment_maps>',
          `
        #include <clearcoat_normal_fragment_maps>
        clearcoatNormal=normalize(mix(normal,normalize(cornea),1.-smoothstep(.33,.569,radial)));
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // Integrate each small reflection over the pixel so it does not flash during a turn.
        vec3 eyeNormal=normalize(cornea);
        vec3 eyeRay=normalize(vViewPosition);
        float spread=max(dot(dFdx(eyeNormal),dFdx(eyeNormal)),dot(dFdy(eyeNormal),dFdy(eyeNormal)));
        float sharpness=1./(.00137+.175*spread);
        vec3 wet=vec3(0.);
        #if NUM_DIR_LIGHTS > 0
          for(int i=0;i<NUM_DIR_LIGHTS;i++){
            vec3 incoming=directionalLights[i].direction;
            vec3 H=normalize(eyeRay+incoming);
            float facing=clamp(dot(eyeNormal,H),0.,1.);
            float reflection=pow(facing,sharpness)*sharpness*.00088+.023*pow(facing,39.);
            wet+=directionalLights[i].color*reflection*smoothstep(.08,.48,dot(eyeNormal,incoming));
          }
        #endif
        float film=(1.-smoothstep(.357,.591,radial))*smoothstep(.15,.47,shade);
        outgoingLight+=wet*film;
        #include <opaque_fragment>
      `,
        )
  }
  return glass
}
