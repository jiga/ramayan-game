import * as T from 'three'
import { caustics } from './caustics'
import { bounce } from './bounce'
import { Reflector } from 'three/addons/objects/Reflector.js'
import type { Film, Stone } from './slabs'
import { waterShader, swell, wakeUV, type Wake } from './ripples'
import { DECK, PI, PITCH, texture } from './materials'
import swellMap from './assets/swell.webp'

const extent = 32
const resolution = 768

// Project the actual coast onto the seabed once. Red stores depth. Green stores the distance to shore.
function bathymetry(land: T.Group) {
  const n = resolution,
    k = n / extent
  const height = new Float32Array(n * n).fill(-1.4)
  land.updateMatrixWorld(true)
  function raster(g: T.BufferGeometry, m: T.Matrix4) {
    const pos = g.getAttribute('position'),
      index = g.getIndex()
    const xyz = new Float32Array(pos.count * 3)
    const p = new T.Vector3()
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m)
      xyz[i * 3] = p.x * k + n / 2
      xyz[i * 3 + 1] = p.z * k + n / 2
      xyz[i * 3 + 2] = p.y
    }
    const count = index?.count ?? pos.count
    for (let t = 0; t < count; t += 3) {
      const a = (index ? index.getX(t) : t) * 3,
        b = (index ? index.getX(t + 1) : t + 1) * 3,
        c = (index ? index.getX(t + 2) : t + 2) * 3
      const ax = xyz[a],
        ay = xyz[a + 1],
        bx = xyz[b],
        by = xyz[b + 1],
        cx = xyz[c],
        cy = xyz[c + 1]
      const x0 = Math.max(Math.floor(Math.min(ax, bx, cx)), 0),
        x1 = Math.min(Math.ceil(Math.max(ax, bx, cx)), n)
      const y0 = Math.max(Math.floor(Math.min(ay, by, cy)), 0),
        y1 = Math.min(Math.ceil(Math.max(ay, by, cy)), n)
      if (x0 >= x1 || y0 >= y1) continue
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      if (Math.abs(area) < 1e-6) continue
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const dx = x + 0.5 - ax,
            dy = y + 0.5 - ay
          const u = (dx * (cy - ay) - dy * (cx - ax)) / area,
            v = (dy * (bx - ax) - dx * (by - ay)) / area
          if (u < 0 || v < 0 || u + v > 1) continue
          height[x + y * n] = Math.max(height[x + y * n], xyz[a + 2] * (1 - u - v) + xyz[b + 2] * u + xyz[c + 2] * v)
        }
    }
  }
  land.traverse((node) => {
    if (node instanceof T.InstancedMesh) {
      const world = new T.Matrix4()
      for (let i = 0; i < node.count; i++) {
        node.getMatrixAt(i, world)
        raster(node.geometry, world.premultiply(node.matrixWorld))
      }
    } else if (node instanceof T.Mesh) raster(node.geometry, node.matrixWorld)
  })
  const dist = height.map((y) => (y > -0.02 ? 0 : 1e3))
  for (const dir of [1, -1]) {
    for (let i = n + 1; i < n * n - n - 1; i++) {
      const j = dir === 1 ? i : n * n - 1 - i
      dist[j] = Math.min(
        dist[j],
        1 + dist[j - dir],
        1 + dist[j - dir * n],
        1.414 + dist[j - dir * (n - 1)],
        1.414 + dist[j - dir * (n + 1)],
      )
    }
  }
  const data = new Uint8Array(n * n * 2)
  for (let i = 0; i < height.length; i++) {
    data[2 * i] = T.MathUtils.clamp(-height[i] * 170, 0, 255)
    data[2 * i + 1] = Math.min(255, (dist[i] * 150) / k)
  }
  const field = new T.DataTexture(data, n, n, T.RGFormat)
  field.magFilter = field.minFilter = T.LinearFilter
  field.needsUpdate = true
  return field
}

export async function ocean(
  scene: T.Scene,
  land: T.Group,
  light: T.Vector3,
  mobile: boolean,
  wake: Wake,
  sand: T.Texture,
  film: Film,
) {
  const wave = await texture(swellMap)
  wave.anisotropy = 1
  const depth = bathymetry(land)
  const plane = new T.PlaneGeometry(2, 2, mobile ? 208 : 272, mobile ? 208 : 272)
  const positions = plane.getAttribute('position')
  const distribute = (f: number) => f * 8.95 + 10 * f ** 3 + 158 * f ** 21
  for (let i = 0; i < positions.count; i++)
    positions.setXY(i, distribute(positions.getX(i)), distribute(positions.getY(i)))
  const sea = new Reflector(plane, {
    textureWidth: mobile ? 536 : 1000,
    textureHeight: mobile ? 968 : 640,
    multisample: 0,
    clipBias: 0.0001,
  })
  const target = sea.getRenderTarget()
  target.texture.generateMipmaps = true
  target.texture.minFilter = T.LinearMipmapLinearFilter
  target.depthTexture = new T.DepthTexture(target.width, target.height)
  const inverseView = new T.Matrix4()
  const mirror = sea.material as T.ShaderMaterial
  film.surfaceProject.value = mirror.uniforms.textureMatrix.value
  const t = { value: 0 }
  const grid = new T.DataTexture(new Uint8Array(15), 5, 3, T.RedFormat)
  grid.unpackAlignment = 1
  grid.needsUpdate = true
  sea.rotation.x = -PI / 2
  sea.receiveShadow = true
  const material = new T.MeshStandardMaterial({ roughness: 0.19, metalness: 0 })
  sea.material = material
  const lighting = {
    wave: { value: wave },
    seabed: { value: sand },
    mirrorDepth: { value: target.depthTexture },
    mirrorInverse: { value: inverseView },
    wakeMap: { value: wake.texture },
    coast: { value: depth },
    tiles: { value: grid },
    sun: { value: light.clone().normalize() },
    seconds: t,
    reflected: mirror.uniforms.tDiffuse,
    reflectMatrix: mirror.uniforms.textureMatrix,
  }
  const focus = caustics(lighting, extent)
  const indirect = bounce(scene, sea, land, lighting)
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lighting, { causticMap: { value: focus.map } })
    shader.vertexShader =
      `
      ${waterShader}
      uniform mat4 reflectMatrix;
      varying vec3 surface;
      varying vec4 vReflect;
      varying vec2 swellSlope;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec2 p = vec2(position.x,-position.y);
      float amp=1.-smoothstep(9.5,22.,length(p))*.82;
      vec3 field=amp*waterAt(p);
      transformed.z=field.z;
      swellSlope=field.xy;
      surface=(modelMatrix*vec4(transformed,1.)).xyz;
      vReflect=reflectMatrix*vec4(position,1.);
    `,
      )
    shader.fragmentShader =
      `
      uniform sampler2D wakeMap;
      uniform float seconds;
      uniform sampler2D wave, seabed, mirrorDepth, causticMap;
      uniform mat4 reflectMatrix, mirrorInverse;
      uniform sampler2D reflected;
      uniform sampler2D coast;
      uniform sampler2D tiles;
      uniform vec3 sun;
      varying vec3 surface;
      varying vec4 vReflect;
      varying vec2 swellSlope;
      float block(vec2 p,vec2 ij){
        vec2 uv=(ij+vec2(2.5,1.5))/vec2(5.,3.);
        if(any(greaterThan(abs(uv-.5),vec2(.5))))return 50.;
        float elevation=texture2D(tiles,uv).r;
        return length(p-ij*${PITCH})-.702+(1.-elevation)*1.53;
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec2 p=surface.xz;
        float t=seconds;
        vec3 a=texture2D(wave,p*.113+vec2(.017,-.028)*t).rgb;
        vec3 b=texture2D(wave,p.yx*.249+vec2(-.046,.023)*t+.58).rgb;
        vec3 c=texture2D(wave,p*.585+vec2(.024,-.076)*t+b.xy*.046).rgb;
        vec3 d=texture2D(wave,p.yx*1.37+vec2(-.09,.038)*t).rgb;
        vec2 capillary=(a.xy-.5)*.231+(b.yx-.5)*.156+(c.xy-.5)*.112+(d.yx-.5)*.114;
        vec2 slope=swellSlope+capillary;
        vec3 viewDir=isOrthographic?vec3(0.,1.,0.):normalize(cameraPosition-surface);
        float horizon=smoothstep(5.,23.,length(cameraPosition.xz-surface.xz))*(1.-smoothstep(.26,.68,viewDir.y));
        slope*=1.-.52*horizon;
        vec4 wake=texture2D(wakeMap,p/${wakeUV}+.5);

        vec3 face=normalize(vec3(slope.x,1.,slope.y));
        vec2 uv=p/${extent}.+.5;
        vec2 contact=texture2D(coast,uv).rg;
        float offshore=smoothstep(4.3,15.,length(p));
        contact=mix(contact,vec2(1.),smoothstep(.42,.5,max(abs(uv.x-.5),abs(uv.y-.5))));
        vec2 ij=floor(p/${PITCH});
        float tileDist=min(min(block(p,ij),block(p,ij+vec2(1,0))),min(block(p,ij+vec2(0,1)),block(p,ij+1.)));
        float dst=min(tileDist,contact.g*1.68);
        float wash=max(.0,dst+.138*(a.z-.5)+.072*(c.z-.5)+.043*(d.z-.5)-surface.y*.71);
        float breakers=smoothstep(.52,.98,b.z*.43+c.z*.63+d.z*.27);
        float breaker=smoothstep(.15,.92,.6*d.z+.4*b.z+.22*c.z);
        float runup=.024+.145*smoothstep(-.025,.073,surface.y)*breaker;
        float lace=(1.-smoothstep(.009,.086+runup,wash))*(.11+.71*breaker+.45*breakers);
        float tide=(1.-smoothstep(.01,.108,abs(wash-.055-runup)))*breakers*.71*breaker;
        float crest=smoothstep(.063,.141,surface.y)*smoothstep(.69,.99,c.z+.36*d.z)*breakers;
        float wakeFoam=smoothstep(.068,.82,wake.a+breakers*.144)*(.26+1.23*breaker)*(1.-smoothstep(1.2,1.82,dst));
        float foam=clamp(lace+tide+crest*.51+wakeFoam,0.,1.);
        // Two samples along the refracted ray locate the sandy bottom.
        vec3 ray=refract(-viewDir,face,1./1.333);
        vec2 slopeBelow=ray.xz/max(.35,-ray.y);
        float waterDepth=1.5*contact.r+surface.y;
        vec2 bottom=p+slopeBelow*waterDepth;
        float h=1.5*texture2D(coast,bottom/${extent}.+.5).r;
        waterDepth=max(.012,mix(h,4.8,offshore)+surface.y);
        bottom=p+slopeBelow*waterDepth;
        vec3 sand=texture2D(seabed,bottom*.29).rgb;
        vec2 bedUV=bottom/vec2(16.,9.6)+.5;
        float inside=1.-smoothstep(.361,.495,max(abs(bedUV.x-.5),abs(bedUV.y-.5)));
        float caustic=mix(1.,texture2D(causticMap,bedUV).r*8.,.8*inside);
        vec3 through=refract(-sun,normalize(vec3(swellSlope.x,1.,swellSlope.y)),1./1.333);
        float travel=waterDepth*(1./max(.35,-ray.y)+1./max(.39,-through.y));
        vec3 clarity=exp(-vec3(1.07,.373,.298)*travel);
        vec3 body=mix(vec3(.002,.081,.111),vec3(.003,.044,.064),offshore);
        vec3 floorLight=vec3(.051,.153,.141)+sand*vec3(.83,1.16,1.19);
        vec3 water=mix(body,floorLight*(.38+.671*min(5.,caustic)),clarity);
        water*=.49+.51*smoothstep(.025,.44,dst);
        diffuseColor.rgb=mix(water,vec3(.73,.846,.815),foam);
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        float roughnessFactor=mix(.136+.061*d.z,.74,foam);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        normal=normalize(mat3(viewMatrix)*face);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        if(!isOrthographic) {
          // Project the wave reflection at the distance of the first mirror hit.
          vec2 base=vReflect.xy/vReflect.w;
          float depth=texture2D(mirrorDepth,base).x;
          vec4 object=mirrorInverse*vec4(2.*vec3(base,depth)-1.,1.);
          float distanceToHit=clamp(length(object.xyz/max(1.e-6,object.w)-surface),.12,7.);
          vec3 direction=reflect(-viewDir,face);
          vec3 hit=surface+distanceToHit*direction;
          // A downward ray meets another crest before it can see below the horizon.
          hit.y=max(hit.y,.008);
          vec4 mirrored=reflectMatrix*vec4(hit.x,-hit.z,hit.y,1.);
          vec2 reflectionUV=mirrored.xy/max(.01,mirrored.w);
          vec2 fade=smoothstep(.0,.055,min(reflectionUV,1.-reflectionUV));
          vec2 spread=fwidth(reflectionUV)*vec2(textureSize(reflected,0));
          float blur=clamp(log2(max(1.,length(spread)))*.77,.71,4.61);
          vec3 reflection=mix(textureLod(reflected,base,2.).rgb,textureLod(reflected,reflectionUV,blur).rgb,fade.x*fade.y);
          reflection=mix(vec3(.067,.155,.178),reflection,smoothstep(-.19,.047,direction.y));
          float fresnel=.0204+.9796*pow(1.-clamp(dot(viewDir,face),0.,1.),5.);
          float shine=max(dot(direction,sun),0.);
          float sunlit=smoothstep(.001,.031,length(reflectedLight.directDiffuse));
          float sparkle=(pow(shine,2170.)*16.+pow(shine,171.)*.47)*sunlit;
          vec3 scatter=totalDiffuse+vec3(.001,.011,.011)*(1.-foam);
          scatter+=vec3(.041,.032,.019)*max(.0,1.-face.y)*3.;
          outgoingLight=mix(scatter,reflection,(.026+.901*fresnel)*(1.-foam));
          outgoingLight+=vec3(1.,.719,.441)*sparkle*(1.-foam);
          float towardSun=pow(max(0.,dot(-viewDir,sun)),7.);
          vec3 haze=vec3(.111,.196,.211)+vec3(.293,.164,.051)*towardSun;
          outgoingLight=mix(outgoingLight,haze,.46*horizon);
        } else outgoingLight=totalDiffuse;
        #include <opaque_fragment>
      `,
        )
  }
  const renderMirror = sea.onBeforeRender
  sea.onBeforeRender = (...args) => {
    const [renderer, , camera] = args
    if (camera === indirect.top) return
    film.surfaceImage.value = null
    film.surfaceVisible.value = false
    const current = renderer.getRenderTarget()
    const shadows = renderer.shadowMap.autoUpdate
    try {
      renderer.shadowMap.autoUpdate = false
      focus.draw(renderer)
      indirect.draw(renderer)
    } finally {
      renderer.setRenderTarget(current)
      renderer.shadowMap.autoUpdate = shadows
    }
    renderMirror.call(sea, ...args)
    film.surfaceImage.value = target.texture
    film.surfaceVisible.value = true
    inverseView.multiplyMatrices(sea.camera.projectionMatrix, sea.camera.matrixWorldInverse).invert()
  }
  return {
    sea,
    update(time: number, stones: Stone[]) {
      t.value = time
      for (const { index: i, x, z, tile } of stones) {
        const clearance = tile.position.y + DECK - swell(x, z, time) - wake.sample(x, z)
        const value = tile.visible ? Math.round(255 * T.MathUtils.smoothstep(clearance, -0.09, 0.07)) : 0
        if (grid.image.data[i] !== value) {
          grid.image.data[i] = value
          grid.needsUpdate = true
        }
      }
    },
    dispose() {
      focus.dispose()
      indirect.dispose()
      grid.dispose()
      wake.texture.dispose()
      depth.dispose()
      wave.dispose()
      mirror.dispose()
      sea.dispose()
    },
  }
}
