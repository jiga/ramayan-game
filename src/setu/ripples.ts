import * as T from 'three'
import { seeded, TAU, v } from './materials'

// The four long waves drive both the visible sea and the buoyancy samples.
const waves = [
  [0.037, 1.1, 2.8, 1.87, 0],
  [0.021, -3.7, 1.53, 2.3, 0],
  [0.012, 0.83, 6.24, 2.91, Math.PI / 2],
  [0.026, -0.817, 1.41, 1.63, 0.93],
]

export function swell(x: number, z: number, t: number) {
  let h = 0
  for (const w of waves) h += w[0] * Math.sin(x * w[1] + z * w[2] - t * w[3] + w[4])
  return h
}

const W = 160,
  H = 112,
  dx = 0.075,
  c = 2.82
export const wakeUV = `vec2(${(W * dx).toFixed(1)},${(H * dx).toFixed(1)})`

// Height and both slopes share the wave phases. The wet stone and the moving surface read the same wake.
export const waterShader = `
  uniform sampler2D wakeMap;
  uniform float seconds;
  vec3 swellAt(vec2 p) {
    vec3 field=vec3(0.);
    ${waves
      .map(
        ([a, x, z, s, phase]) => `
    {
      vec2 k=vec2(${x},${z});
      float phase=dot(k,p)-seconds*${s}+${phase.toFixed(7)};
      field+=${a}*vec3(-k*cos(phase),sin(phase));
    }`,
      )
      .join('')}
    return field;
  }
  vec3 waterAt(vec2 p) {
    vec3 wake=texture2D(wakeMap,p/${wakeUV}+.5).gbr-128./255.;
    return swellAt(p)+wake*vec3(vec2(${(255 / (2 * dx * 580)).toFixed(6)}),255./730.);
  }
`

// A damped shallow wave carries displacement across the board. The last twelve cells absorb its return.
export function ripples(scene: T.Scene) {
  const height = new Float32Array(W * H),
    velocity = new Float32Array(W * H),
    foam = new Float32Array(W * H)
  const drag = new Float32Array(W * H)
  const rgba = new Uint8ClampedArray(4 * W * H)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      const edge = Math.max(0, 12 - Math.min(x, y, W - x - 1, H - y - 1))
      drag[i] = 1.45 + edge * edge * 0.24
      rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = 128
    }
  const texture = new T.DataTexture(new Uint8Array(rgba.buffer), W, H)
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  const random = seeded(713)
  const droplets = new T.InstancedMesh(
    new T.SphereGeometry(1, 5, 4),
    new T.MeshStandardMaterial({
      color: 0xc1e8e9,
      roughness: 0.18,
      emissive: 0x6d9293,
      emissiveIntensity: 1.18,
    }),
    448,
  )
  const particles = Array.from({ length: droplets.count }, () => ({
    position: v(0, 0, 0),
    speed: v(0, 0, 0),
    r: 0,
  }))
  const transform = new T.Object3D()
  let next = 0
  let active = false,
    dirty = false
  droplets.count = 0
  droplets.frustumCulled = false
  scene.add(droplets)
  function sample(x: number, z: number) {
    const a = x / dx + W / 2 - 0.5,
      b = z / dx + H / 2 - 0.5
    if (a < 1 || a >= W - 1 || b < 1 || b >= H - 1) return 0
    const u = a % 1,
      w = b % 1,
      i = Math.floor(a) + W * Math.floor(b)
    return (height[i] * (1 - u) + height[i + 1] * u) * (1 - w) + (height[i + W] * (1 - u) + height[i + W + 1] * u) * w
  }
  function push(x: number, z: number, speed: number, froth: number) {
    const a = x / dx + W / 2 - 0.5,
      b = z / dx + H / 2 - 0.5
    const ix = Math.round(a),
      iy = Math.round(b)
    if (ix < 3 || ix >= W - 3 || iy < 3 || iy >= H - 3) return
    active = true
    for (let j = iy - 2; j <= iy + 2; j++)
      for (let k = ix - 2; k <= ix + 2; k++) {
        const weight = Math.max(0, 1 - ((a - k) ** 2 + (b - j) ** 2) * 0.19)
        const i = j * W + k
        velocity[i] += speed * weight * weight
        foam[i] = Math.min(1, foam[i] + froth * weight)
      }
  }
  function spray(x: number, z: number, energy: number, t: number, spin: number) {
    active = true
    const count = Math.round(107 * energy)
    for (let i = 0; i < count; i++) {
      const phi = (TAU * (i + random() * 0.8)) / count
      const u = Math.cos(phi),
        w = Math.sin(phi)
      const p = particles[next++ % particles.length]
      const r = 0.739 + random() * 0.062
      const px = x + u * r,
        pz = z + w * r
      p.position.set(px, swell(px, pz, t) + sample(px, pz) + 0.033, pz)
      const drift = energy * (0.23 + random() * 0.97),
        swirl = spin * 0.092
      p.speed.set(u * drift - w * swirl, (0.66 + random() * 2.39) * Math.sqrt(energy), w * drift + u * swirl)
      p.r = (0.0076 + 0.019 * random()) * Math.sqrt(energy)
    }
  }
  function displace(x: number, z: number, energy: number, t: number, spin = 0) {
    for (let i = 0; i < 40; i++) {
      const phi = (TAU * (i + 0.5)) / 40
      const u = Math.cos(phi),
        w = Math.sin(phi)
      push(x + u * 0.73, z + w * 0.73, energy * 0.984, 0.51 * energy)
      push(x + u * 0.55, z + w * 0.55, -energy * 0.62, 0)
    }
    if (energy > 0.18) spray(x, z, energy, t, spin)
  }
  let live = 0
  function update(dt: number, t: number) {
    // The initial wake is still. The background swell moves independently.
    if (!dt || !active) return
    dirty = true
    const factor = (c * c * dt) / (dx * dx)
    for (let row = 1; row < H - 1; row++)
      for (let i = row * W + 1; i < (row + 1) * W - 1; i++) {
        const lap = height[i - 1] + height[i + 1] + height[i - W] + height[i + W] - 4 * height[i]
        velocity[i] = (velocity[i] + factor * lap) / (1 + dt * drag[i])
      }
    const decay = Math.exp(-dt * 2.3)
    for (let i = W + 1; i < height.length - W - 1; i++) {
      height[i] = Math.max(-0.163, Math.min(0.163, height[i] + velocity[i] * dt))
      foam[i] = Math.min(1, foam[i] * decay + Math.max(0, Math.abs(velocity[i]) - 0.25) * dt * 2.1)
      // A falling droplet adds foam to the next step.
      rgba[4 * i + 3] = foam[i] * 255
    }
    let count = 0
    for (const p of particles) {
      if (!p.r) continue
      p.speed.y -= 5.55 * dt
      p.position.addScaledVector(p.speed, dt)
      const { x, y, z } = p.position
      if (p.speed.y < 0 && y < swell(x, z, t) + sample(x, z)) {
        push(x, z, 0.052, 0.052)
        p.r = 0
        continue
      }
      transform.position.copy(p.position)
      transform.scale.set(p.r, p.r * (1 + 0.48 * Math.abs(p.speed.y)), p.r)
      transform.updateMatrix()
      droplets.setMatrixAt(count++, transform.matrix)
    }
    live = droplets.count = count
    if (count) droplets.instanceMatrix.needsUpdate = true
  }
  function display() {
    if (!dirty) return
    dirty = false
    for (let i = W + 1; i < height.length - W - 1; i++) {
      const j = 4 * i
      rgba[j] = 128 + height[i] * 730
      rgba[j + 1] = 128 + (height[i - 1] - height[i + 1]) * 580
      rgba[j + 2] = 128 + (height[i - W] - height[i + W]) * 580
    }
    texture.needsUpdate = true
  }
  return {
    sample,
    displace,
    push,
    texture,
    update,
    display,
    state() {
      let peak = 0
      for (const h of height) peak = Math.max(peak, Math.abs(h))
      return { peak: +peak.toFixed(4), droplets: live }
    },
  }
}

export type Wake = ReturnType<typeof ripples>
