import * as T from 'three'
import { PITCH } from './materials'
import { waterShader } from './ripples'

// Spread the sunlight over the actual seabed. Where two refracted patches meet, add their light.
export function caustics(uniforms: Record<string, T.IUniform>, extent: number) {
  const target = new T.WebGLRenderTarget(640, 384, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const mesh = new T.PlaneGeometry(20, 13, 248, 164)
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `
      ${waterShader}
      uniform sampler2D wave,coast,tiles;
      uniform vec3 sun;
      varying vec2 origin;
      varying float flux;
      void main(){
        vec2 p=position.xy;
        vec3 field=waterAt(p);
        vec2 a=textureLod(wave,p*.113+vec2(.017,-.028)*seconds,2.3).xy-.5;
        vec2 b=textureLod(wave,p.yx*.249+vec2(-.046,.023)*seconds+.58,3.9).yx-.5;
        vec2 slope=field.xy+.16*a+.064*b;
        vec3 normal=normalize(vec3(slope.x,1.,slope.y));
        vec3 ray=refract(-sun,normal,1./1.333);
        vec2 delta=ray.xz/max(.35,-ray.y);
        vec2 q=p;
        for (int i=0;i<2;i++) {
          float depth=texture2D(coast,q/${extent}.+.5).r*1.5;
          q=p+(depth+field.z)*delta;
        }
        vec2 slab=floor(p/${PITCH}+.5);
        vec2 uv=(slab+vec2(2.5,1.5))/vec2(5.,3.);
        float visible=1.;
        if(all(lessThan(abs(uv-.5),vec2(.5))))
          visible-=texture2D(tiles,uv).r*(1.-smoothstep(.63,.74,length(p-slab*${PITCH})));
        origin=p;
        flux=max(0.,dot(sun,normal)/sun.y)*visible;
        gl_Position=vec4(q/vec2(8.,4.8),0.,1.);
      }`,
    fragmentShader: `
      varying vec2 origin;
      varying float flux;
      void main(){
        vec2 dx=dFdx(origin),dy=dFdy(origin);
        float area=abs(dx.x*dy.y-dx.y*dy.x);
        // The receiver covers 40 pixels per metre along each axis.
        float energy=area*1600.*flux;
        gl_FragColor=vec4(min(energy*.125,1.),0.,0.,1.);
      }`,
  })
  material.forceSinglePass = true
  const net = new T.Mesh(mesh, material)
  net.frustumCulled = false
  const camera = new T.OrthographicCamera()
  return {
    map: target.texture,
    draw(renderer: T.WebGLRenderer) {
      renderer.setRenderTarget(target)
      renderer.render(net, camera)
    },
    dispose() {
      target.dispose()
      material.dispose()
      mesh.dispose()
    },
  }
}
