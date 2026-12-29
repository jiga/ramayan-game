import track from './ramayan.mp3'
import dawn from './epic/assets/dawn.mp3'
import duel from './epic/assets/duel.mp3'
import oath from './rpg/assets/oath.mp3'
import type { Host } from './game'

const volume = 0.43
const tracks = { journey: track, dawn, duel, oath }
type Cue = keyof typeof tracks
const scores = new Map<Cue, HTMLAudioElement>()
const gains = new WeakMap<HTMLAudioElement, AudioParam>()
let musicBus: AudioContext | undefined
let score: Cue = 'journey'
let fade = 0
export let mute = false
let creditStatus: ((playing: boolean) => void) | undefined

function syncMusicButton() {
  const dawn = scores.get('dawn')
  creditStatus?.(
    !mute && !document.hidden && dawn?.paused === false && (!gains.has(dawn) || musicBus?.state === 'running'),
  )
}

// Some phones keep media volume under hardware control. Adjust the game signal before it reaches the speakers.
function connectMusic(audio: HTMLAudioElement) {
  audio.volume = 0
  if (audio.volume === 0 || !window.AudioContext) return
  try {
    musicBus ??= new AudioContext({ latencyHint: 'playback' })
    musicBus.onstatechange = syncMusicButton
    const node = musicBus.createGain()
    node.gain.value = 0
    node.connect(musicBus.destination)
    musicBus.createMediaElementSource(audio).connect(node)
    gains.set(audio, node.gain)
  } catch {
    // A phone can also deny Web Audio. Keep just one native song audible in that case.
  }
}

function level(audio: HTMLAudioElement, value: number) {
  const gain = gains.get(audio)
  if (gain) gain.value = value
  else audio.volume = value
}

function play(fadeIn = false, allowDeviceLevel = false) {
  const cue = creditStatus ? 'dawn' : score
  let audio = scores.get(cue)
  if (!audio) {
    audio = new Audio()
    audio.src = tracks[cue]
    audio.loop = true
    connectMusic(audio)
    audio.onplaying = audio.onpause = syncMusicButton
    scores.set(cue, audio)
  }
  const fixed = !gains.has(audio) && audio.volume === 1
  // If neither volume control works, let the player opt in with the Credits speaker.
  if (fixed && creditStatus && !allowDeviceLevel) return
  if (musicBus && (audio.paused || musicBus.state !== 'running')) void musicBus.resume().catch(syncMusicButton)
  if (audio.paused) {
    if (fixed) {
      for (const other of scores.values()) if (other !== audio) other.pause()
    }
    if (!fadeIn) level(audio, volume)
    void audio.play().catch(syncMusicButton)
  }
  return audio
}

let context: AudioContext | undefined
const pending = new Set<(ctx: AudioContext) => void>()
let air: AudioBuffer
let active = false
let flow: ReturnType<typeof airBus> | undefined

function rest() {
  cancelAnimationFrame(fade)
  for (const audio of scores.values()) {
    audio.pause()
    level(audio, 0)
  }
  void musicBus?.suspend().catch(() => {})
  syncMusicButton()
}

export function selectMusic(cue: Cue) {
  if (score === cue) return
  score = cue
  if (!creditStatus) mix()
}

// Credits share the original Dawn track. Keep the current chapter and its playback position.
export function creditsMusic(status?: (playing: boolean) => void) {
  creditStatus = status
  if (status) void context?.suspend().catch(() => {})
  else if (mute) return silence()
  else if (active && !document.hidden) void context?.resume().catch(() => {})
  mix()
}

// A chapter can change again before the previous fade ends. Start at the actual mix.
function mix(allowDeviceLevel = false) {
  if ((!active && !creditStatus) || mute || document.hidden) return rest()
  cancelAnimationFrame(fade)
  const next = play(true, allowDeviceLevel)
  if (!next) return rest()
  syncMusicButton()
  const target = creditStatus ? 0.27 : volume
  const channels = Array.from(scores.values(), (audio) => ({
    audio,
    from: gains.get(audio)?.value ?? audio.volume,
    to: audio === next ? target : 0,
  }))
  const start = performance.now()
  function blend(time: number) {
    const fraction = Math.max(0, Math.min(1, (time - start) / 680))
    for (const { audio, from, to } of channels) {
      level(audio, from + (to - from) * fraction)
      if (fraction === 1 && !to) audio.pause()
    }
    if (fraction < 1) fade = requestAnimationFrame(blend)
  }
  fade = requestAnimationFrame(blend)
}

// The flight wind follows the simulation. The two noise bands separate the
// low rush past the body from the hiss near spray or rain.
function airBus(ctx: AudioContext) {
  const pan = ctx.createStereoPanner()
  pan.connect(ctx.destination)
  function band(type: BiquadFilterType, frequency: number) {
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      volume = ctx.createGain()
    source.buffer = air
    source.loop = true
    filter.type = type
    filter.frequency.value = frequency
    filter.Q.value = 0.69
    volume.gain.value = 0
    source.connect(filter).connect(volume).connect(pan)
    source.start()
    return { filter, volume, source }
  }
  const gust = band('lowpass', 500),
    spray = band('bandpass', 2400)
  return (speed?: number, bank = 0, wet = 0) => {
    const t = ctx.currentTime
    if (speed === undefined) {
      const end = t + (active ? 0.6 : 0)
      for (const node of [gust, spray]) {
        const gain = node.volume.gain
        gain.cancelScheduledValues(t)
        if (active) gain.setTargetAtTime(0, t, 0.075)
        gain.setValueAtTime(0, end)
        node.source.stop(end)
      }
      return
    }
    const strength = Math.min(1, speed / 43)
    pan.pan.setTargetAtTime(-bank * 0.62, t, 0.115)
    gust.filter.frequency.setTargetAtTime(205 + strength * 770, t, 0.12)
    gust.volume.gain.setTargetAtTime(0.245 * strength * strength, t, 0.088)
    spray.source.playbackRate.setTargetAtTime(0.81 + strength * 0.55, t, 0.09)
    spray.volume.gain.setTargetAtTime(wet * 0.084 * strength, t, 0.14)
  }
}
export function airSpeed(speed?: number, bank = 0, wet = 0) {
  if (speed === undefined) {
    flow?.()
    flow = undefined
    return
  }
  if (context?.state !== 'running' || mute || !active) return
  if (speed > 0) flow ??= airBus(context)
  flow?.(speed, bank, wet)
}

export function setSound(on: boolean) {
  mute = !on
  if (creditStatus) return mix(on)
  if (on) unlockSound()
  else silence()
}

// Open the audio device during scene setup. Only a gesture can start a track.
export function prepareSound() {
  if (mute || context || !window.AudioContext) return
  try {
    context = new AudioContext({ latencyHint: 'interactive' })
    air = context.createBuffer(1, context.sampleRate, context.sampleRate)
    const data = air.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1
  } catch {
    // A browser can decline an audio device. The game still accepts input.
    context = undefined
  }
}

function startPending() {
  if (!active || context?.state !== 'running') return
  for (const start of pending) start(context)
  pending.clear()
}

export function unlockSound() {
  if (mute || document.hidden || creditStatus) return
  active = true
  play()
  prepareSound()
  if (!context) return
  if (context.state === 'suspended' || context.state === 'interrupted') {
    void context
      .resume()
      .then(startPending)
      .catch(() => {})
  } else startPending()
}

export function silence() {
  if (!creditStatus) active = false
  airSpeed()
  rest()
  void context?.suspend().catch(() => {})
}

// A scene can open before the first sound gesture and close before the player grants it.
export function whenAudible(start: (ctx: AudioContext) => void) {
  if (active && context?.state === 'running') start(context)
  else pending.add(start)
  return () => pending.delete(start)
}

// Very short changes in tone and filtered air give each input a distinct response.
export const sound: Host['sound'] = (name, pitch = 1) => {
  const ctx = context
  if (!active || ctx?.state !== 'running') return
  const start = ctx.currentTime
  function pulse(from: number, to: number, seconds: number, level: number, noise = false) {
    if (!ctx) return
    const gain = ctx.createGain()
    const end = start + seconds
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(level, start + seconds * 0.065)
    gain.gain.exponentialRampToValueAtTime(0.0001, end)
    gain.connect(ctx.destination)
    const source = noise ? ctx.createBufferSource() : ctx.createOscillator()
    let frequency: AudioParam
    if (source instanceof AudioBufferSourceNode) {
      source.buffer = air
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = 1.4
      frequency = filter.frequency
      source.connect(filter).connect(gain)
    } else {
      frequency = source.frequency
      source.connect(gain)
    }
    frequency.setValueAtTime(from * pitch, start)
    frequency.exponentialRampToValueAtTime(to * pitch, end)
    source.start(start)
    source.stop(end)
  }
  switch (name) {
    case 'draw':
      pulse(210, 920, 0.55, 0.13, true)
      break
    case 'arrow':
      pulse(440, 90, 0.32, 0.16)
      pulse(4300, 520, 0.44, 0.27, true)
      break
    case 'hit':
      pulse(210, 47, 0.47, 0.32)
      pulse(1900, 130, 0.58, 0.36, true)
      break
    case 'hurt':
      pulse(95, 26, 0.8, 0.32)
      pulse(420, 120, 0.86, 0.5, true)
      break
    case 'splash':
      pulse(740, 155, 0.66, 0.31, true)
      pulse(6200, 1240, 0.95, 0.12, true)
      pulse(123, 44, 0.28, 0.18)
      break
    case 'rumble':
      pulse(78, 27, 0.9, 0.38)
      pulse(160, 39, 0.97, 0.42, true)
      break
    case 'whoosh':
      pulse(780, 180, 0.61, 0.33, true)
      pulse(3480, 456, 0.25, 0.1, true)
      break
    case 'step':
      pulse(165, 80, 0.075, 0.115)
      pulse(1130, 178, 0.132, 0.15, true)
      break
    case 'wind':
      pulse(140, 1200, 1, 0.29, true)
      break
    case 'stone':
      pulse(180, 55, 0.22, 0.25)
      pulse(1240, 230, 0.25, 0.31, true)
      break
    case 'gate':
      pulse(450, 2500, 0.49, 0.2, true)
      pulse(320, 860, 0.31, 0.075)
      break
    case 'chime':
      pulse(738, 734, 0.9, 0.075)
      pulse(1510, 1504, 0.52, 0.03)
  }
}
