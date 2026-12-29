import * as T from 'three'

// Integrate cloud density in local space. A second sample faces the sun and lights the windward edge.
export function stormCloud(density: T.Data3DTexture, seed: number) {
  const clock = { value: seed }
  const surface = new T.ShaderMaterial({
    uniforms: { density: { value: density }, clock },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 p;
      varying vec3 eye;
      void main(){
        p=position;
        eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform highp sampler3D density;
      uniform float clock;
      varying vec3 p;
      varying vec3 eye;
      float weather(vec3 q) {
        vec3 a=vec3(4.3,1.57,2.75)*q+vec3(.057*clock,.069,.207);
        return .57*textureLod(density,a/64.,0.).r
          +.29*textureLod(density,a*2.4/64.,0.).r+.14*textureLod(density,a*5.2/64.,0.).r;
      }
      void main(){
        vec3 d=normalize(p-eye);
        vec3 farSide=mix(vec3(-1.),vec3(1.),step(vec3(0.),d));
        vec3 delta=(farSide-p)/d;
        float stepLength=min(delta.x,min(delta.y,delta.z))/16.;
        vec3 at=p+d*stepLength*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float opacity=0.;
        vec3 lit=vec3(0.);
        for(int i=0;i<16;i++){
          float h=weather(at);
          float rim=dot(at,at);
          float dust=smoothstep(.14,.43,.81*h+.431-.749*rim)*(1.-smoothstep(.71,1.,rim));
          if(dust>.012){
            float sun=weather(at+vec3(.016,.16,-.043));
            float irradiance=clamp(.24+at.y*.48+1.69*(h-sun)+.29*rim,.03,1.);
            vec3 color=mix(vec3(.048,.066,.108),vec3(1.,.891,.719),irradiance);
            float a=(1.-opacity)*(1.-exp(-dust*stepLength*5.));
            opacity+=a;
            lit+=color*a;
          }
          if(opacity>.989)break;
          at+=d*stepLength;
        }
        gl_FragColor=vec4(lit/max(.001,opacity),opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const root = new T.Mesh(new T.BoxGeometry(2, 2, 2), surface)
  return {
    root,
    update(t: number) {
      clock.value = t + seed
    },
  }
}
