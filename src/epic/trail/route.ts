import * as T from 'three'
import type { Game, Host } from '../../game'
import { glow, haloMap, vec } from '../../bow/art'
import { noise } from '../../setu/materials'

export const trailHelp = {
  exile:
    'Guide Sumantra’s chariot past seven carts. Hold and drag or steer with Left and Right. Leave room for both horses.',
  horse: 'Tap or press Space to start. Jump as the horse reaches each gold line. Clear the eight fallen branches.',
  chitrakuta:
    'Tap a dry stone above the current. The gold rim marks safe footing. Use Left or Right and Space on a keyboard.',
  bharata: 'Follow the bare footprints at each fork. Tap the correct track or use Left or Right and Space.',
  panchavati: 'Drag each bundle to the lit joint of the hut. You can also tap it or choose with Left, Right and Space.',
  deer: 'Stay close to the golden deer. Hold and steer across the trail to follow its tracks, or run with the arrow keys.',
  trail: 'Follow the trail of flowers Sita dropped. Tap the flowers at each fork or use Left or Right and Space.',
  shabari: 'Catch ripe red fruit in your basket. Avoid green fruit. Drag the basket or use the arrow keys.',
  pampa: 'Jump to a stone when its lotus opens. Tap the stone or use Left or Right and Space.',
  search: 'Watch the crystals flash. Repeat their order by touch or use Left, Right and Space.',
  sampati: 'Climb to the vulture. Hold to run and steer around falling rocks, or use the arrow keys. Release to wait.',
  lanka:
    'Cross when the light moves aside. Hold to walk, then release to wait. Steer with a drag or use the arrow keys.',
  ashoka: 'Find Sita in the grove. Follow the flowers between pools of light. Hold and steer or use the arrow keys.',
  nikumbhila:
    'Reach the fire before the rite ends. Hold and steer past the beams or use the arrow keys. Release to wait.',
}
export type TrailId = keyof typeof trailHelp
export const distance: Record<TrailId, number> = {
  exile: 108,
  horse: 116,
  chitrakuta: 28,
  bharata: 44,
  panchavati: 12,
  deer: 109,
  trail: 52,
  shabari: 12,
  pampa: 32,
  search: 29,
  sampati: 68,
  lanka: 42,
  ashoka: 49,
  nikumbhila: 55,
}
export const mix = T.MathUtils.lerp
export const clamp = T.MathUtils.clamp
export const ease = (k: number) => T.MathUtils.smoothstep(k, 0, 1)
export const damp = T.MathUtils.damp
export const night = (id: TrailId) => id === 'lanka' || id === 'nikumbhila' || id === 'ashoka' || id === 'search'
export const shore = (id: TrailId) => id === 'chitrakuta' || id === 'pampa'
export type Act = Pick<Game, 'key' | 'pointer' | 'update' | 'state'> & { resize?: () => void }

export class Route {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(54, 1, 0.045, 266)
  readonly halo = haloMap()
  readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  readonly animations: ((time: number, dt: number) => void)[] = []
  readonly teardown: (() => void)[] = []
  readonly id: TrailId
  readonly end: number
  readonly host: Host
  readonly keys = new Set<string>()
  pixelsHigh = 1
  aspect = 1
  time = 0
  active = 0
  started = false
  done = false
  private endTime = 0
  private result?: [boolean, string, string]
  constructor(host: Host, id: TrailId) {
    this.host = host
    this.id = id
    this.end = distance[id]
    this.scene.userData.aperture = 0.36
    this.scene.userData.focalDistance = 5
  }
  // s is distance along the trail. Every prop and the camera use the same centreline.
  centre(s: number) {
    switch (this.id) {
      case 'horse':
        return 0.76 * Math.sin(0.18 * s)
      case 'deer':
        return 1.17 * Math.sin(0.127 * s) + 0.38 * Math.sin(0.247 * s)
      case 'sampati':
        return 0.82 * Math.sin(0.189 * s)
      case 'bharata':
      case 'trail':
        return 1.2 * Math.sin(0.163 * s)
      case 'pampa':
      case 'ashoka':
        return 0.86 * Math.sin(0.18 * s)
      default:
        return 0
    }
  }
  height(x: number, s: number) {
    const id = this.id
    if (id === 'lanka') return 0
    if (id === 'exile') {
      const shore = 1 - ease((Math.abs(s - this.end - 11.4) - 4.2) * 0.72)
      const road = 0.019 * Math.sin(0.32 * s) + 0.008 * noise(x * 0.77, s * 0.47)
      return mix(0.042, road, ease((s - 54) / 2)) - 0.87 * shore
    }
    if (shore(id)) {
      const bank = Math.max(Math.abs(x) - (id === 'chitrakuta' ? 6.7 : 8.4), 0.36 - s, s - this.end + 1)
      return -0.79 + ease((bank + 1.3) / 2.25) * 1.21 + ease(bank * 0.4) * (0.4 + 0.93 * noise(x * 0.38, s * 0.18))
    }
    if (id === 'sampati') {
      const y = 0.186 * s + 0.11 * Math.sin(0.37 * s) + 0.089 * noise(x * 0.75, s * 0.46)
      return mix(y, -5, ease((x - 3.14) * 0.55))
    }
    if (id === 'search' && s > this.end + 6) return -4 * ease((s - this.end - 6) * 0.33)
    const ridge = ease((Math.abs(x) - 2.54) / 4)
    const rise =
      id === 'search' || id === 'panchavati' || id === 'shabari'
        ? 0
        : 0.125 * Math.sin(s * 0.29) + 0.072 * Math.sin(s * 0.63)
    if (id === 'panchavati' && s > 7.1) return -0.45 * ease((s - 7.1) * 0.62)
    return (
      rise +
      0.063 * noise(x * 0.81, s * 0.69) +
      0.096 * noise(x * 0.25, s * 0.345) +
      ridge * (0.48 + 1.37 * noise(x * 0.24, s * 0.18))
    )
  }
  surface = (x: number, z: number) => this.height(x - this.centre(-z), -z)
  point(x: number, s: number, y = 0) {
    return vec(this.centre(s) + x, this.height(x, s) + y, -s)
  }
  screen(at: T.Vector3) {
    const p = at.clone().project(this.camera)
    return { x: 0.5 + p.x * 0.5, y: 0.5 - p.y * 0.5 }
  }
  look(from: T.Vector3, to: T.Vector3, fov = 54, halfWidth = 0.53) {
    const camera = this.camera
    const angle = Math.max(fov, (Math.atan(halfWidth / this.aspect) * 360) / Math.PI)
    if (camera.fov !== angle) {
      camera.fov = angle
      camera.updateProjectionMatrix()
    }
    camera.position.copy(from)
    camera.lookAt(to)
    camera.updateMatrixWorld()
  }
  spark(color: number, size: number) {
    return glow(this.halo, color, size)
  }
  finish(won: boolean, title: string, note: string, delay = 0.88) {
    if (this.done) return
    this.done = true
    this.result = [won, title, note]
    this.endTime = this.time + delay
  }
  bind(act: Act): Game {
    const { host, scene, camera } = this
    const update = (dt: number) => {
      this.time += dt
      if (this.started && !this.done) this.active += dt
      act.update(dt)
      for (const animate of this.animations) animate(this.time, dt)
      if (this.result && this.time >= this.endTime) {
        host.finish(...this.result)
        this.result = undefined
      }
    }
    return {
      scene,
      camera,
      playing: () => this.started,
      update,
      resize: (width, height) => {
        this.pixelsHigh = height
        this.aspect = camera.aspect = width / height
        camera.updateProjectionMatrix()
        act.resize?.()
        update(0)
      },
      pointer: (phase, x, y) => {
        if (this.done) return
        if (phase === 'down') this.started = true
        act.pointer(phase, x, y)
      },
      key: (code, down) => {
        if (this.done) return
        if (down) {
          this.keys.add(code)
          if (code === 'Space' || code === 'Enter' || code.startsWith('Arrow') || /^Key[WASD]$/.test(code))
            this.started = true
        } else this.keys.delete(code)
        act.key(code, down)
      },
      state: () => ({
        trailId: this.id,
        coordinates:
          'Screen x goes right and y goes down from the top left (0–1). Trail x goes right and s goes forward in metres.',
        elapsed: this.active,
        started: this.started,
        done: this.done,
        ...act.state(),
      }),
      dispose: () => {
        for (const dispose of this.teardown) dispose()
        this.halo.dispose()
      },
    }
  }
}
