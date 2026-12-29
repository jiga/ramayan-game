import { selectMusic, sound, whenAudible } from '../audio'
import type { Terrain, Region } from './contract'
import type { Strike } from './combat'
import type { Lens } from './lens'
import { clamp } from './physics'
import sounds from './assets/foley.mp3'
import woods from './assets/wind.mp3'
import seashore from './assets/storm.mp3'
import cues from './assets/cues.json'

type Sample = keyof typeof cues
const buffers = new Map<string, Promise<AudioBuffer>>()
function read(ctx: AudioContext, src: string) {
  const cached = buffers.get(src)
  if (cached) return cached
  const buffer = fetch(src)
    .then((r) => r.arrayBuffer())
    .then((b) => ctx.decodeAudioData(b))
    .catch((error) => {
      if (buffers.get(src) === buffer) buffers.delete(src)
      throw error
    })
  buffers.set(src, buffer)
  return buffer
}
export function soundtrack(region: Region, terrain: Terrain, lens: Lens) {
  let bed: AudioBufferSourceNode | undefined
  let mixer: AudioContext | undefined
  let cancel: (() => void) | undefined
  let clips: AudioBuffer | undefined,
    closed = false,
    combat = false
  const history = new Map<Sample, number>()
  const coast = ['lanka', 'shore', 'dandaka'].includes(region)
  function start(ctx: AudioContext) {
    mixer = ctx
    // Keep one regional soundscape. At 48 kHz the two decoded loops use 25 MB together.
    buffers.delete(coast ? woods : seashore)
    void read(ctx, sounds)
      .then((b) => {
        clips = b
      })
      .catch(() => {})
    void read(ctx, coast ? seashore : woods)
      .then((buffer) => {
        if (closed) return
        const gain = ctx.createGain()
        gain.gain.value = coast ? 0.498 : 0.445
        bed = ctx.createBufferSource()
        bed.buffer = buffer
        bed.loop = true
        bed.connect(gain).connect(ctx.destination)
        bed.start()
      })
      .catch(() => {})
  }
  const base = region === 'sarayu' ? 'dawn' : region === 'shore' ? 'journey' : 'oath'
  const effect: Strike = (id, p, amount = 1) => {
    const ctx = mixer
    if (!ctx || ctx.state !== 'running' || closed) return
    const camera = lens.camera
    const mix = 0.959 / (1 + 0.062 * Math.max(0, p.distanceTo(camera.position) - 4))
    if (mix < 0.119) return
    function play(name: Sample, volume: number, rate = 1) {
      if (!ctx || !clips) return
      const items = cues[name]
      const k =
        ((history.get(name) ?? -1) + 1 + Math.floor(Math.random() * Math.max(1, items.length - 1))) % items.length
      history.set(name, k)
      const [start, length] = items[k]
      const source = ctx.createBufferSource()
      source.buffer = clips
      source.playbackRate.value = rate
      const pan = ctx.createStereoPanner()
      pan.pan.value = clamp(lens.project(p).x * 1.41 - 0.71, -0.9, 0.9)
      const gain = ctx.createGain()
      gain.gain.value = mix * volume
      source.connect(gain).connect(pan).connect(ctx.destination)
      source.start(ctx.currentTime, start, length)
    }
    const jitter = () => 0.91 + Math.random() * 0.167
    switch (id) {
      case 'step': {
        const material = terrain.surface(p.x, p.z)
        if (material === 'water') {
          sound('splash', 1.46 * jitter())
          break
        }
        play(material === 'stone' ? 'stone' : 'earth', 0.246 + 0.038 * amount, jitter())
        break
      }
      case 'swing':
        play('cut', 0.34, 0.77 * jitter())
        sound('whoosh', 1.44)
        break
      case 'heavy':
        play('cut', 0.392, 0.511 * jitter())
        sound('whoosh', 0.748)
        break
      case 'strike':
        play('block', 0.247, 0.746 * jitter())
        sound('hit', 0.78 * jitter())
        break
      case 'block':
        play('block', 0.56, jitter())
        break
      case 'break':
        play('block', 0.56, 0.61)
        sound('rumble', 1.53)
        break
      case 'parry':
        play('parry', 0.79)
        sound('gate', 1.32)
        break
      case 'wound':
        sound('hurt', 0.84 * jitter())
        play('block', 0.319, 0.48)
        break
      case 'roar':
        sound('rumble', 0.48)
        play('temple', 0.439, 0.471)
        break
      case 'dodge':
        play('roll', 0.422, 1.51)
        sound('whoosh', 1.12)
        break
      case 'fall':
        play('land', 0.586, 0.676)
        sound('rumble', 0.815)
        break
      case 'land':
        play('land', 0.407, jitter())
        sound('step', 0.726)
        break
      case 'arrow':
        sound('arrow', 0.882)
        play('wood', 0.289, 1.845)
        break
      case 'draw':
        sound('draw', 0.932)
        break
      case 'impact':
        play('wood', 0.396, 1.33)
        sound('stone')
        break
      case 'cast':
        sound('whoosh', 0.506)
        break
      case 'spark':
        play('temple', 0.645, 1.52)
        sound('chime', 1.14)
        break
      case 'heal':
        play('temple', 0.477, 1.98)
        break
      case 'pass':
        play('temple', 0.815, 0.857)
        sound('gate', 0.689)
        break
    }
  }
  return {
    effect,
    activate() {
      selectMusic(base)
      cancel ??= whenAudible(start)
    },
    update(enemy: boolean) {
      if (enemy === combat) return
      combat = enemy
      selectMusic(combat ? 'duel' : base)
    },
    dispose() {
      closed = true
      cancel?.()
      bed?.stop()
      bed?.disconnect()
    },
  }
}
