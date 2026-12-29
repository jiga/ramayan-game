import * as T from 'three'
import { clamp, glow, random, tau, vec } from './art'
import { arc } from './arc'
import { deckHeight, bridgeLip, type Impact } from './physics'
import { halfWidth } from './approach/masonry'
import type { WaterField } from './hydro'

// Ray-march hot gas inside each expanding blast. Dense soot survives the luminous front.
function blast(field: T.Data3DTexture) {
  const uniforms = { age: { value: 2 }, field: { value: field }, hot: { value: new T.Color() }, steam: { value: 0 } }
  const shader = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 localP, eye;
      void main(){
        localP=position;
        eye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform highp sampler3D field;
      uniform float age, steam;
      uniform vec3 hot;
      varying vec3 localP,eye;
      float density(vec3 p){
        return textureLod(field,p,0.).r*.53+textureLod(field,p.yzx*2.1,0.).r*.29+textureLod(field,p.zyx*5.3,0.).r*.18;
      }
      void main(){
        vec3 dir=normalize(localP-eye);
        float t=max(0.,-dot(localP,dir));
        if(distance(localP+dir*t,vec3(0.))>1.)discard;
        float jitter=fract(dot(gl_FragCoord.xy,vec2(.06483,.68125)));
        vec3 col=vec3(0.);
        float through=1.;
        float fade=1.-smoothstep(.36,1.37,age);
        float heat=pow(max(0.,1.-age*1.9),3.);
        for(int i=0;i<23;i++){
          vec3 p=localP+dir*(t-1.+(float(i)+jitter)*.08695);
          float r=length(p);
          if(r>1.)continue;
          float noise=density(.051*p-vec3(-.024, .062,.001)*age)+.45*density(p*.16+age*.035);
          float fill=smoothstep(.005,.49,noise-r*.81-.197);
          if(fill<=0.)continue;
          float energy=heat*(1.4-r)*max(.0,.57+noise-r);
          vec3 soot=vec3(.015,.012,.009)*(noise+.54);
          vec3 smoke=mix(soot,vec3(.73,.69,.615)*(.56+noise*.4),steam);
          vec3 light=smoke+hot*energy*(1.2-.86*steam);
          float amount=fill*.31*fade;
          col+=light*through*amount;
          through*=1.-amount;
          if(through<.024)break;
        }
        if(through>.992)discard;
        gl_FragColor=vec4(col/(1.-through),1.-through);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new T.Mesh(new T.BoxGeometry(2, 2, 2), shader)
  mesh.renderOrder = 2
  return { mesh, uniforms }
}

// The hot fracture edges fade first. The stone remains lit by the sky, flame and nearby impacts.
function rubble(field: T.Data3DTexture) {
  const chip = new T.IcosahedronGeometry(1, 2)
  const p = chip.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const edge = 1 + 0.194 * Math.sin(4 * x + 2 * z) * Math.cos(6 * y - 3 * x) + 0.121 * Math.sin(13 * z + 8 * y)
    p.setXYZ(i, edge * x, edge * Math.min(0.66, y), edge * z)
  }
  chip.computeVertexNormals()
  const material = new T.MeshStandardMaterial({ color: 0x584135, roughness: 0.84 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rockGrain = { value: field }
    shader.vertexShader =
      'varying vec3 chipPoint; varying float heat;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        chipPoint=position+instanceColor.g;
        heat=instanceColor.r;
      `,
      )
    shader.fragmentShader =
      'uniform highp sampler3D rockGrain; varying vec3 chipPoint; varying float heat;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        float fracture=texture(rockGrain,chipPoint*.087).r;
        float fine=texture(rockGrain,chipPoint*.43).r;
        diffuseColor.rgb*=.3+.68*fracture+.78*fine;
        float edge=1.-smoothstep(.015,.139,abs(fracture+.16*fine-.54));
        totalEmissiveRadiance+=vec3(3.6,.56,.048)*heat*(.036+edge*edge)*(.45+.84*fine);
      `,
      )
  }
  const stones = new T.InstancedMesh(chip, material, 128)
  stones.setColorAt(0, new T.Color(0))
  stones.receiveShadow = true
  return stones
}

export function impacts(scene: T.Scene, halo: T.Texture, field: T.Data3DTexture, water: WaterField) {
  const rnd = random(8701)
  const jets = Array.from({ length: 6 }, () => {
    const cloud = blast(field)
    const flash = glow(halo, 0xffbd5e, 1)
    flash.renderOrder = 4
    scene.add(cloud.mesh, flash)
    return { cloud, flash, age: 5, power: 0, origin: vec(), current: vec() }
  })
  let jet = 0,
    count = 0,
    bolts = 0
  const arcs = Array.from({ length: 4 }, () => arc(scene))
  const burst = new T.PointLight(0xff7c2a, 0, 22)
  const spark = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
    }),
    780,
  )
  const fragments = rubble(field)
  const temperature = new T.Color()
  spark.frustumCulled = fragments.frustumCulled = false
  fragments.castShadow = true
  spark.renderOrder = 5
  spark.setColorAt(0, new T.Color(1, 1, 1))
  scene.add(spark, fragments, burst)
  const parts = Array.from({ length: 708 }, () => ({
    position: vec(),
    speed: vec(),
    size: 0.0,
    life: 0.0,
    t: 1,
    solid: false,
    hot: false,
    pattern: 0,
    spin: 0,
    turn: 0,
    drop: false,
    color: new T.Color(),
  }))
  const dummy = new T.Object3D()
  const up = vec(0, 1),
    direction = vec()
  function upload(mesh: T.InstancedMesh, size: number) {
    mesh.count = size
    mesh.visible = size > 0
    if (!mesh.visible) return
    for (const attribute of [mesh.instanceMatrix, mesh.instanceColor]) {
      if (!attribute) continue
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, size * attribute.itemSize)
      attribute.needsUpdate = true
    }
  }
  let lastLight = 0,
    lamplight = 0
  return {
    emit(event: Impact, time: number) {
      if (event.kind === 'distant') return
      const p = event.point
      const isWater = event.kind === 'water'
      const burning = event.kind === 'strike' || event.kind === 'chain' || event.kind === 'shield'
      const charged = event.kind === 'chain' || (event.kind === 'strike' && event.shot.charge >= 0.985)
      const size = burning ? (event.kind === 'shield' ? 1.02 : 1.44) : isWater ? 0.47 : 0.21
      const color = charged ? new T.Color(0.17, 0.87, 1.52) : new T.Color(2.2, 0.65, 0.093)
      if (event.kind === 'chain') arcs[bolts++ % arcs.length].fire(event.source, p, event.target.id)
      if (isWater) water.splash(p.x, p.z, time, 1.1)
      const b = jets[jet++ % jets.length]
      b.origin.copy(p)
      b.current.set(-1.42, 2.21, 0)
      if (burning) b.current.addScaledVector(event.target.velocity, 0.052)
      b.age = 0
      b.power = size
      b.cloud.uniforms.hot.value.copy(color).multiplyScalar(isWater ? 0.11 : 3.39)
      b.cloud.uniforms.steam.value = isWater ? 1 : 0
      b.flash.position.copy(p)
      b.flash.material.color.copy(color).multiplyScalar(isWater ? 0.123 : 0.48)
      burst.position.copy(p)
      burst.color.copy(color)
      lastLight = time
      lamplight = isWater ? 2 : 220 * size
      for (let j = 0; j < (burning ? 172 : 89); j++) {
        const frag = parts[count++ % parts.length]
        const azimuth = rnd() * tau
        const u = isWater ? 0.16 + rnd() * 0.81 : rnd() * 2 - 1
        const lateral = Math.sqrt(1 - u * u),
          speed = (5 + rnd() * 17) * Math.sqrt(size)
        frag.speed.set(Math.cos(azimuth) * lateral, u, Math.sin(azimuth) * lateral).multiplyScalar(speed)
        if (burning) frag.speed.addScaledVector(event.target.velocity, 0.103)
        frag.position.copy(p)
        frag.solid = !isWater && j % 7 === 0
        frag.drop = isWater
        frag.hot = burning
        frag.spin = 6 + Math.abs(u) * 12
        frag.pattern = azimuth
        frag.turn = azimuth
        frag.life = frag.solid ? 1.74 + rnd() * 1.55 : 0.38 + 0.74 * rnd()
        frag.size = (frag.solid ? 0.02 + 0.099 * rnd() ** 1.48 : 0.004 + 0.013 * rnd()) * size
        if (frag.solid) frag.speed.multiplyScalar(0.59)
        frag.t = 0
        frag.color.copy(isWater ? new T.Color(0.83, 0.86, 0.93) : j % 3 === 0 ? color : new T.Color(1.5, 0.57, 0.175))
        frag.color.multiplyScalar(isWater ? 0.83 : 1.62 + rnd() * 3.1)
      }
    },
    update(dt: number, time: number) {
      let chips = 0,
        bright = 0
      burst.intensity = lamplight * Math.exp(-10 * (time - lastLight))
      for (const arc of arcs) arc.update(dt)
      for (const b of jets) {
        b.age += dt
        const t = b.age
        b.cloud.mesh.visible = t < 1.39
        b.flash.visible = t < 0.38
        if (t >= 1.39) continue
        b.cloud.mesh.position.copy(b.origin).addScaledVector(b.current, t)
        b.cloud.mesh.scale.setScalar(b.power * (0.4 + 3.4 * Math.sqrt(t)))
        b.cloud.uniforms.age.value = t
        b.flash.scale.setScalar(b.power * (2.4 + 16 * t))
        b.flash.material.opacity = 0.69 * clamp(1 - t / 0.38) ** 2
      }
      for (const frag of parts) {
        if (frag.t >= frag.life) continue
        frag.t += dt
        frag.speed.multiplyScalar(Math.exp(-dt * (frag.solid ? 0.17 : 1.27)))
        frag.speed.y -= 9.81 * dt
        const previousY = frag.position.y
        frag.position.addScaledVector(frag.speed, dt)
        // Keep the falling chips above the deck and let them roll off either side.
        if (frag.solid) {
          const { x, y, z } = frag.position
          const surface = deckHeight + 0.55 * frag.size
          if (previousY >= surface - 0.001 && y < surface && z >= bridgeLip && Math.abs(x) < halfWidth) {
            frag.position.y = surface
            frag.speed.y = frag.speed.y < -0.66 ? -frag.speed.y * 0.34 : 0
            const friction = frag.speed.y > 0 ? 0.72 : Math.exp(-dt * 9)
            frag.speed.x *= friction
            frag.speed.z *= friction
            frag.spin *= friction
          }
          frag.turn += dt * frag.spin
        }
        if (
          frag.speed.y < 0 &&
          frag.position.y < -4.45 &&
          frag.position.y <= water.height(frag.position.x, frag.position.z, time)
        ) {
          if (frag.solid && frag.size > 0.112) water.splash(frag.position.x, frag.position.z, time, 0.57)
          frag.t = frag.life
          continue
        }
        const k = frag.size * clamp((1 - frag.t / frag.life) * 2)
        dummy.position.copy(frag.position)
        if (frag.solid && chips < fragments.instanceMatrix.count) {
          dummy.rotation.set(0.59 * frag.turn + frag.size, frag.turn, 0.72 * frag.turn)
          const heat = frag.hot ? Math.exp(-2.1 * frag.t) : 0
          fragments.setColorAt(chips, temperature.setRGB(heat, frag.pattern, 0))
          dummy.scale.set(k, k * 0.65, k * 1.32)
          dummy.updateMatrix()
          fragments.setMatrixAt(chips++, dummy.matrix)
        } else {
          dummy.quaternion.setFromUnitVectors(up, direction.copy(frag.speed).normalize())
          dummy.scale.set(k, k + frag.speed.length() * 0.0047 * clamp((1 - frag.t / frag.life) * 2), k)
          dummy.updateMatrix()
          spark.setMatrixAt(bright, dummy.matrix)
          spark.setColorAt(bright++, frag.color)
        }
      }
      upload(fragments, chips)
      upload(spark, bright)
    },
  }
}
