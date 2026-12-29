import * as T from 'three'
import { random } from './art'
import { arrowLength } from './physics'

// Fine threads of light run over the metal and shed hot fragments into the wind.
// The whole effect lives in shaft coordinates and follows the arrow on release.
export function astra(arrow: T.Object3D) {
  const clock = { value: 0 },
    heat = { value: 0 }
  const uniforms = { clock, heat, tip: { value: arrowLength } }
  const fire = {
    uniforms,
    blending: T.AdditiveBlending,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    forceSinglePass: true,
  }
  const count = 15
  const strip = new T.PlaneGeometry(1, 1, 1, 116)
  const lines = new T.InstancedMesh(
    strip,
    new T.ShaderMaterial({
      ...fire,
      vertexShader: `
      uniform float clock,heat,tip;
      varying float ribbon;
      varying float flame;
      void main(){
        float n=float(gl_InstanceID);
        float along=uv.y;
        float speed=clock*(4.+.21*n);
        float path=along*22.-speed;
        float coil=2.39996*n+path*(.38+.17*cos(n));
        float tremor=sin(1.71*path+n)+.53*sin(5.6*path-n)+.25*cos(13.2*path+n*.53);
        float head=smoothstep(.827,.94,along);
        float taper=1.-smoothstep(.860,.975,along);
        float reach=(.002+.0069*along+.013*head)*heat;
        float radius=(.0032+.005*head+reach*(.61+.39*tremor))*taper;
        vec3 local=vec3(radius*cos(coil),mix(.169,tip,along),radius*sin(coil));
        // Heat streams off the three edges of the broadhead into the wake.
        float blade=step(8.5,n);
        float behind=(1.-along)*.118;
        float ridge=smoothstep(.0,.044,behind)*(1.-smoothstep(.055,.118,behind));
        float tail=smoothstep(.029,.114,behind);
        float wing=(.012+.008*heat+.0038*tremor*tail)*ridge+.008*tail;
        float angle=.884+2.094395*floor((n-9.)*.5)+.127*tremor*tail+.162*mod(n,2.);
        local=mix(local,vec3(wing*cos(angle),tip-behind,wing*sin(angle)),blade);
        vec4 mv=modelViewMatrix*vec4(local,1.);
        vec3 axis=normalize(mat3(modelViewMatrix)*vec3(0.,1.,0.));
        vec3 across=normalize(cross(axis,mv.xyz));
        float side=uv.x*2.-1.;
        float width=mix(.00054+.0003*along+.00057*head,.0014*ridge+.0003,blade);
        mv.xyz+=across*(side*width)*(.86+.33*tremor);
        float spark=.45+.43*sin(n+along*57.-speed)+.22*sin(path*5.+n);
        flame=heat*(.21+1.36*along+1.21*head)*spark*smoothstep(.01,.39,along);
        flame=mix(flame,heat*(1.-tail)*(.48+.79*ridge)*(.78+.29*spark),blade);
        ribbon=side;
        gl_Position=projectionMatrix*mv;
      }`,
      fragmentShader: `
      varying float ribbon;
      varying float flame;
      void main() {
        float core=clamp(1.-abs(ribbon),0.,1.);
        vec3 tint=mix(vec3(4.71,.821,.014),vec3(11.8,4.37,.31),core*core);
        gl_FragColor=vec4(tint*max(0.,flame)*core,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
    count,
  )
  const seed = random(6249)
  const fragments = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      ...fire,
      vertexShader: `
      uniform float clock,heat,tip;
      varying vec2 spark;
      varying float power;
      void main(){
        vec4 p=instanceMatrix[3];
        float age=fract(clock*(1.22+p.z*2.14)+p.x);
        float a=p.z*82.47;
        float distance=age*(.016+.136*p.y*p.y);
        float h=mix(.34,tip-.037,pow(p.y,.33));
        vec3 local=vec3(cos(a)*distance,h-age*age*(.16+p.x*.36),sin(a)*distance);
        float fade=sin(age*3.14159);
        vec3 shape=vec3(position.x*(.0004+.0022*p.x),position.y*(.002+p.z*.021),0.);
        vec4 mv=modelViewMatrix*vec4(local,1.);
        vec3 axis=normalize(mat3(modelViewMatrix)*vec3(0.,1.,0.));
        mv.xyz+=(normalize(cross(axis,mv.xyz))*shape.x+shape.y*axis)*fade;
        gl_Position=projectionMatrix*mv;
        power=heat*fade*(.19+1.36*p.z);
        spark=uv*2.-1.;
      }`,
      fragmentShader: `
      varying vec2 spark;
      varying float power;
      void main(){
        gl_FragColor=vec4(vec3(6.,1.96,.16)*max(power,0.)*max(0.,1.-dot(spark,spark)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
    153,
  )
  const matrix = new T.Matrix4()
  for (let i = 0; i < fragments.count; i++) fragments.setMatrixAt(i, matrix.makeTranslation(seed(), seed(), seed()))
  arrow.add(lines, fragments)
  lines.frustumCulled = fragments.frustumCulled = false
  return (time: number, charge: number) => {
    clock.value = time
    heat.value = charge * charge
    lines.visible = fragments.visible = heat.value > 0.004
  }
}
