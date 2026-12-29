import { release } from './release'
import { ACESFilmicToneMapping, Light, PCFSoftShadowMap, Texture, WebGLRenderer } from 'three'
import { reflection } from './reflections'
import coastLight from './landscape/coast.gzip?url'
import type { Game, GameId, Host, Hud } from './game'
import { cameraPipeline } from './camera'
import { prepareSound, airSpeed, mute, setSound, silence, sound, unlockSound, selectMusic } from './audio'
import { displayClock, firstPicture, yieldToBrowser } from './scheduling'
import { prepareMaps, releaseMaps } from './maps'
import { FrameBudget, FrameRate } from './frame-budget'
import { prepareShadows } from './shadows'
import { filteredShadows } from './filtered-shadows'
import { bindPose } from './pose'
import { trimInstances } from './visibility'
import { credits, creditsButton } from './credits'
import { icon, ids, makeMenu, stories, sun } from './menu'
import { activities, theme } from './epic/activities'
import { books, episodes, byLevel, type Episode } from './epic/books'
import { library } from './epic/library'
import { createRealm, type Destination } from './rpg'
import { journey } from './rpg/save'
import { chapters } from './rpg/campaign'

const byId = (id: string) => document.getElementById(id)!
const canvas = byId('world') as HTMLCanvasElement
const params = new URLSearchParams(location.search)
const test = params.has('test')
let local: Storage | undefined
try {
  local = window.localStorage
} catch {
  /* The session still keeps its place. */
}
const progress = journey(local)
const storyOrder: GameId[] = ['leap', 'setu', 'bow']
type Run =
  | { kind: 'rpg'; title: boolean; page: { id: 'rpg'; title: string; premise: string } }
  | { kind: 'epic'; page: Episode; memory: boolean }
  | { kind: 'short' | 'quick'; page: (typeof stories)[GameId] & { id: GameId } }
function classic(id: GameId, story = false): Run {
  return { kind: story ? 'short' : 'quick', page: { id, ...stories[id] } }
}
function epic(page: Episode, memory = false): Run {
  return { kind: 'epic', page, memory }
}
function realm(title = false): Run {
  const chapter = chapters[progress.current]
  return {
    kind: 'rpg',
    title,
    page: { id: 'rpg', title: title ? 'Ramayan' : chapter.place, premise: title ? '' : chapter.goal },
  }
}
function following(run: Run): Run | undefined {
  if (run.kind === 'quick' || run.kind === 'rpg') return
  if (run.kind === 'epic') {
    const next = episodes[run.page.number]
    return next && epic(next, run.memory)
  }
  const next = storyOrder[storyOrder.indexOf(run.page.id) + 1]
  return next && classic(next, true)
}
function chapter(run: Run) {
  if (run.kind === 'rpg') return run.title ? 'रामायण' : chapters[progress.current].name
  if (run.kind === 'epic') return books[run.page.book].name + ' · ' + run.page.number + ' / ' + episodes.length
  return run.kind === 'short'
    ? 'Chapter ' + (1 + storyOrder.indexOf(run.page.id)) + ' of ' + storyOrder.length
    : run.page.kind
}
const view = byId('inspection') as HTMLSelectElement
const study = params.has('lab')
let slow = study && params.has('slow')
view.value = params.get('lab') ?? 'scene'
if (view.selectedIndex < 0) view.selectedIndex = 0
byId('slow').textContent = slow ? '¼×' : '1×'
byId('slow').onclick = () => {
  slow = !slow
  byId('slow').textContent = slow ? '¼×' : '1×'
  canvas.focus()
}
view.onchange = () => {
  if (game) {
    game.scene.userData.debug = view.selectedIndex
    present(game.scene, game.camera)
  }
  canvas.focus()
}
const touch = matchMedia('(pointer: coarse)').matches
let renderer: WebGLRenderer
let present: ReturnType<typeof cameraPipeline>
let game: Game | undefined
// Each recovery owns a different symbol. A second reset can interrupt a pending first draw.
let interrupted: 'lost' | symbol | undefined
let fitPending = false
let repaint = false
let viewWidth = 0
let viewHeight = 0
let current: Run | undefined
let mode: 'library' | 'loading' | 'menu' | 'play' | 'pause' | 'won' | 'lost' = 'menu'
let quality: 'Auto' | 'Native' | 'Performance' = 'Native'
let budget = new FrameBudget()
const rate = new FrameRate()
let native = true
let bounce = true
let message = 0
let ticks = 0
const hz = 120
let hud: Hud
let pointer: number | undefined
let cameraDrag: { id: number; x: number; y: number; shifted: boolean } | undefined
const keys = new Set<string>()

function updateHud(data: Hud) {
  if (hud?.goal !== data.goal) byId('goal').textContent = data.goal
  if (hud?.detail !== data.detail) byId('detail').textContent = data.detail ?? ''
  if (hud?.hint !== data.hint) byId('hint').textContent = data.hint ?? ''
  if (hud?.progress !== data.progress) {
    byId('meter').hidden = data.progress === undefined
    byId('meter').children[0].setAttribute('style', `transform:scaleX(${data.progress ?? 0})`)
  }
  if (hud?.band?.[0] !== data.band?.[0] || hud?.band?.[1] !== data.band?.[1]) {
    const meter = byId('meter')
    meter.classList.toggle('timing', !!data.band)
    if (data.band) {
      meter.style.setProperty('--from', data.band[0] * 100 + '%')
      meter.style.setProperty('--to', data.band[1] * 100 + '%')
    }
  }
  hud = { ...data }
}

const host: Host = {
  canvas,
  sound,
  touch,
  hud: updateHud,
  flash(text) {
    message = 1.15
    byId('flash').textContent = text
    byId('flash').style.opacity = '1'
  },
  finish(won, title, result) {
    if (mode !== 'play') return
    mode = won ? 'won' : 'lost'
    sound(won ? 'chime' : 'hurt')
    if (won && current?.kind === 'epic') {
      atlas.record.finish(current.page)
      showDialog(current.page.title, current.page.outcome)
    } else showDialog(title, result)
  },
}

function showDialog(title: string, description: string) {
  airSpeed()
  byId('curtain').classList.toggle('victory', mode === 'won')
  byId('curtain').hidden = false
  byId('hud').hidden = byId('left').hidden = true
  const run = current!
  const next = following(run)
  const cleared = mode === 'won' && run.kind !== 'quick'
  const isEpic = run.kind === 'epic'
  byId('study').hidden = true
  byId('chapter').textContent = isEpic && mode === 'won' ? chapter(run) : run.page.title
  byId('result').textContent = title
  byId('picture').hidden = mode !== 'pause'
  if (mode === 'pause') display()
  byId('description').textContent = (cleared && !next && !isEpic ? 'Three chapters complete · ' : '') + description
  byId('retry').hidden = mode !== 'pause' && !cleared
  byId('retry').textContent = cleared ? (isEpic ? 'Replay level' : 'Replay chapter') : 'Restart'
  byId('leave').textContent =
    run.kind === 'epic' && run.memory
      ? 'Return to journey'
      : isEpic
        ? cleared && !next
          ? 'All adventures'
          : 'All levels'
        : 'All adventures'
  byId('primary').textContent = cleared
    ? next
      ? 'Next · ' + next.page.title
      : isEpic
        ? 'Seven books'
        : 'Play all three again'
    : mode === 'pause'
      ? 'Resume'
      : 'Play again'
  byId('primary').focus({ preventScroll: true })
}

function hideDialog() {
  byId('curtain').hidden = true
  byId('study').hidden = !study
  byId('hud').hidden = byId('left').hidden = false
  canvas.focus({ preventScroll: true })
}

function releaseInput() {
  if (pointer !== undefined || keys.has('Space') || keys.has('Enter')) game?.pointer('cancel', 0, 0)
  pointer = cameraDrag = undefined
  for (const code of keys) game?.key(code, false)
  keys.clear()
}

function togglePause() {
  if (current?.kind === 'rpg') {
    game?.suspend?.()
    return
  }
  if (mode === 'play') {
    mode = 'pause'
    releaseInput()
    showDialog('Paused', current ? activities[current.page.id].help : '')
  } else if (mode === 'pause') {
    mode = 'play'
    hideDialog()
    resumeClock()
  }
}

function retire(previous: Game) {
  previous.dispose?.()
  release(previous.scene)
}

function dispose() {
  airSpeed()
  if (!game) return
  releaseInput()
  retire(game)
  renderer.renderLists.dispose()
  game = undefined
  viewWidth = viewHeight = 0
}

let noticeTimer = 0
function notice(text: string) {
  clearTimeout(noticeTimer)
  byId('notice').textContent = text
  noticeTimer = window.setTimeout(() => {
    byId('notice').textContent = ''
  }, 1700)
}

function qualityLabel() {
  const fps = touch ? rate.fps : undefined
  return fps === undefined ? quality : quality + ' · ' + fps.toFixed(1) + ' fps'
}

function display() {
  const buffer = renderer.getContext()
  const label = mode === 'pause' ? qualityLabel() : quality
  byId('quality').textContent = label
  byId('dimensions').textContent = buffer.drawingBufferWidth + ' × ' + buffer.drawingBufferHeight
  byId('resolution').setAttribute('aria-label', 'Resolution · ' + label)
  byId('bounce').hidden = !game?.scene.userData.bounce
  byId('bounce').setAttribute('aria-pressed', String(bounce))
  byId('illumination').textContent = bounce ? 'On' : 'Off'
}

function resize(paint = true) {
  fitPending = false
  if (!game || interrupted === 'lost') return false
  const { clientWidth: w, clientHeight: h } = byId('stage')
  if (!w || !h) return false
  const maximum = renderer.capabilities.maxTextureSize / Math.max(w, h)
  const scale = Math.min(devicePixelRatio, maximum)
  const limit = Math.sqrt((touch ? 730000 : 3200000) / (w * h))
  const ratio =
    quality === 'Performance'
      ? Math.min(0.76 * scale, limit)
      : quality === 'Auto' && budget.scale < 1
        ? Math.min(scale, Math.max(scale * budget.scale, Math.sqrt(730000 / (w * h))))
        : scale
  native = ratio === scale
  game.scene.userData.renderScale = ratio / scale
  const changeView = w !== viewWidth || h !== viewHeight
  const changeBuffer = canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)
  if (!changeView && !changeBuffer) return false
  if (changeBuffer) renderer.setDrawingBufferSize(w, h, ratio)
  if (changeView) {
    viewWidth = w
    viewHeight = h
    game.resize(w, h)
  }
  display()
  if (paint) present(game.scene, game.camera)
  return true
}

function cycleResolution() {
  quality = quality === 'Performance' ? 'Native' : quality === 'Native' && touch ? 'Auto' : 'Performance'
  budget = new FrameBudget()
  rate.clear()
  if (!resize() && game) display()
}
byId('resolution').onclick = () => {
  cycleResolution()
  if (mode === 'play') notice(quality + ' · ' + byId('dimensions').textContent)
}
byId('bounce').onclick = () => {
  if (!game?.scene.userData.bounce) return
  bounce = !bounce
  game.scene.userData.bounce.value = Number(bounce)
  display()
  present(game.scene, game.camera)
  if (mode === 'play') notice(bounce ? 'Bounced light on' : 'Bounced light off')
}

let environment: Promise<Texture> | undefined
function daylight() {
  return (environment ??= reflection(coastLight).catch((error) => {
    environment = undefined
    throw error
  }))
}

function failed(error: unknown) {
  console.error(error)
  mode = 'lost'
  dispose()
  byId('loading').hidden = true
  showDialog('Scene unavailable', 'Try again or choose another adventure.')
  byId('primary').textContent = 'Try again'
}

let generation = 0
async function open(run?: Run, libraryPage?: Episode) {
  if (about.open) about.close()
  const request = ++generation
  if (typeof interrupted === 'symbol') interrupted = undefined
  releaseMaps()
  dispose()
  canvas.style.cursor = ''
  current = run
  const label = run?.kind === 'epic' ? (run.memory ? 'Return to journey' : 'All levels') : 'Adventures'
  byId('home').title = label
  byId('home').setAttribute('aria-label', label)
  const id = run?.page.id
  selectMusic(run?.kind === 'rpg' ? 'oath' : theme(run?.kind === 'epic' ? run.page.id : undefined))
  byId('menu').hidden = !!run || !!libraryPage
  byId('stage').hidden = !run
  document.body.dataset.game = id ?? ''
  document.body.toggleAttribute('data-epic', run?.kind === 'epic')
  document.title = run
    ? run.kind === 'rpg' && run.title
      ? 'Ramayan'
      : run.page.title + ' · Ramayan'
    : libraryPage
      ? 'Seven books · Ramayan'
      : 'Ramayan'
  mode = run ? 'loading' : libraryPage ? 'library' : 'menu'
  byId('loading').hidden = !run
  if (libraryPage) atlas.show(libraryPage)
  else atlas.hide()
  if (!run) {
    if (renderer && !interrupted) {
      present.release()
      if (canvas.width !== 1 || canvas.height !== 1) renderer.setDrawingBufferSize(1, 1, 1)
    }
    return
  }
  if (run.kind === 'epic') atlas.record.begin(run.page)
  budget = new FrameBudget()
  message = ticks = 0
  byId('flash').textContent = ''
  updateHud({ goal: '' })
  hideDialog()
  if (!renderer) {
    // The scene target handles edge samples. The canvas receives a single full-screen triangle.
    const context = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: test })
    if (!context) {
      mode = 'lost'
      byId('loading').hidden = true
      showDialog('3D unavailable', 'Enable hardware acceleration in your browser, then try again.')
      return
    }
    renderer = new WebGLRenderer({ canvas, context })
    trimInstances(renderer)
    prepareMaps(renderer)
    renderer.debug.checkShaderErrors = import.meta.env.DEV || test
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFSoftShadowMap
    present = cameraPipeline(renderer, touch && !test)
    canvas.addEventListener('webglcontextlost', loseGraphics)
    canvas.addEventListener('webglcontextrestored', restoreGraphics)
  }
  const title = byId('loading')
  const ready = byId('loaded') as HTMLProgressElement
  ready.hidden = run.kind !== 'rpg'
  ready.value = 0
  const loaded = () => {
    if (request === generation) ready.value++
  }
  title.querySelector('span')!.textContent = chapter(run)
  title.querySelector('strong')!.textContent = run.page.title
  title.querySelector('p')!.textContent = run.page.premise
  if (interrupted) return
  let incoming: Game | undefined
  try {
    // Do not let a previous load post its goal into the new chapter.
    const scoped: Host = {
      canvas,
      touch,
      resolution: {
        get label() {
          return qualityLabel()
        },
        cycle: cycleResolution,
      },
      hud(data) {
        if (request === generation) host.hud(data)
      },
      flash(text) {
        if (request === generation) host.flash(text)
      },
      sound(name, pitch) {
        if (request === generation) host.sound(name, pitch)
      },
      finish(...result) {
        if (request === generation) host.finish(...result)
      },
    }
    // Let the browser paint the loading screen. A rapid change can cancel a load here.
    await yieldToBrowser()
    if (request !== generation) return
    const light = daylight()
    const make =
      run.kind === 'rpg'
        ? createRealm(
            scoped,
            progress,
            run.title,
            (page, id) => {
              if (request === generation) fromRealm(page, id)
            },
            loaded,
          )
        : activities[run.page.id].create(scoped)
    prepareSound()
    const [result, sky] = await Promise.allSettled([make, light])
    if (result.status === 'rejected') throw result.reason
    const next = (incoming = result.value)
    if (request !== generation) return
    if (sky.status === 'rejected') throw sky.reason
    next.scene.environment ??= sky.value
    bindPose(next.scene)
    prepareShadows(next.scene)
    filteredShadows(next.scene, renderer)
    await present.prepare(
      next.scene,
      next.camera,
      () => request !== generation,
      (done) => {
        ready.value = 6 + done * 0.95
      },
    )
    if (request !== generation) return
    if (next.scene.userData.bounce) next.scene.userData.bounce.value = Number(bounce)
    next.scene.userData.debug = study ? view.selectedIndex : 0
    game = next
    incoming = undefined
    game.mount?.()
    canvas.style.cursor = next.cursor ?? ''
    resize()
    await firstPicture(renderer.getContext(), () => request !== generation)
    if (request !== generation || interrupted) return
    loaded()
    mode = 'play'
    resumeClock()
  } catch (error) {
    if (request !== generation) return
    failed(error)
  } finally {
    if (incoming) retire(incoming)
    if (request === generation) {
      releaseMaps()
      byId('loading').hidden = true
    }
  }
}

function navigate(run?: Run, libraryPage?: Episode) {
  const target = run
    ? run.kind === 'rpg' && run.title
      ? 'title'
      : (run.kind === 'short' ? 'story/' : run.kind === 'epic' ? (run.memory ? 'memory/' : 'epic/') : '') + run.page.id
    : libraryPage
      ? 'epic'
      : 'adventures'
  const url = location.pathname + location.search + (target ? '#' + target : '')
  // Back returns to the level list, even after a long run of Next and Replay.
  const parent = history.state?.ramayanParent
  if (!run && parent === (libraryPage ? 'library' : 'menu')) return history.back()
  if (!run && !libraryPage && parent === 'library' && history.state?.fromMenu) return history.go(-2)
  if (mode === 'menu' || (mode === 'library' && run) || (current?.kind === 'rpg' && run?.kind !== 'rpg')) {
    history.pushState({ ramayanParent: mode, fromMenu: parent === 'menu' }, '', url)
  } else history.replaceState(run ? history.state : null, '', url)
  open(run, libraryPage)
}
function fromRealm(page: Destination, id?: string) {
  if (page === 'books') return navigate(undefined, atlas.record.next)
  if (page === 'adventures') return navigate()
  if (page === 'memory') {
    const entry = byLevel.get(id ?? '')
    if (entry) return navigate(epic(entry, true))
  }
  navigate(realm(page === 'title'))
}
function leave() {
  if (current?.kind === 'epic' && current.memory) return navigate(realm())
  if (current?.kind === 'epic') {
    const page = mode === 'won' ? episodes[current.page.number] : current.page
    if (page) return navigate(undefined, page)
  }
  navigate()
}
function route() {
  const [section, id] = location.hash.slice(1).split('/')
  if (section === 'credits') {
    // A shared link starts on the lightweight menu without loading a 3D level.
    open()
    byId('open-credits').click()
    return
  }
  if (!section || section === 'title' || section === 'rpg') return open(realm(section !== 'rpg'))
  if (section === 'epic' || section === 'memory') {
    const event = byLevel.get(id)
    if (event) return open(epic(event, section === 'memory'))
    const page = current?.kind === 'epic' ? current.page : undefined
    const selected = page && mode === 'won' ? episodes[page.number] : page
    return open(undefined, selected ?? atlas.record.next)
  }
  if (section === 'story') return open(classic(storyOrder.find((key) => key === id) ?? 'leap', true))
  const key = ids.find((i) => i === section)
  open(key ? classic(key) : undefined)
}

function run(seconds: number, force = false) {
  if (!game || mode !== 'play' || interrupted || about.open) return
  const active = game
  // Keep fractional steps. Identical inputs should follow one trajectory at any display rate.
  ticks += seconds * hz
  const steps = Math.floor(ticks + 1e-8)
  ticks -= steps
  // A repeated camera matrix erases motion vectors between slow-motion ticks.
  if (!test && !steps && !force) return
  for (let i = 0; i < steps && mode === 'play'; i++) {
    active.update(1 / hz)
    // A gamepad can leave the area during an update.
    if (active !== game) return
  }
  if (message > 0) {
    message -= steps / hz
    byId('flash').style.opacity = String(Math.max(0, Math.min(1, message * 3)))
  }
  if (!force && !test && game.needsRender?.() === false) return
  const breeze = game.scene.userData.breeze
  if (breeze && mode === 'play' && steps > 0) airSpeed(breeze.speed, breeze.bank, breeze.wet)
  game.beforeRender?.()
  if (quality === 'Auto' && !test && !slow && budget.sample(seconds, !!game.scene.userData.photo)) resize(false)
  present(game.scene, game.camera, steps / hz)
  game.afterRender?.()
  return true
}

let last = performance.now()
const clock = displayClock(frame, touch && !test)
const about = credits(clock.cancel, () => {
  if (location.hash === '#credits') history.replaceState(null, '', '#adventures')
  audioButton()
  resumeClock()
})
function schedule() {
  if (
    !about.open &&
    !interrupted &&
    mode !== 'loading' &&
    !document.hidden &&
    game &&
    (repaint || fitPending || (!test && mode === 'play'))
  )
    clock.schedule()
}
function resumeClock() {
  last = performance.now()
  ticks = 0
  budget.clear()
  rate.clear()
  schedule()
}
function frame(now: number) {
  if (!game || interrupted || mode === 'loading' || document.hidden || about.open) return
  const live = !test && mode === 'play'
  if (live) schedule()
  try {
    const resized = fitPending && resize(false)
    const paint = repaint || resized
    repaint = false
    if (live) {
      const rendered = run(Math.max(0, Math.min(0.12, (now - last) / 1000)) * (slow ? 0.25 : 1), paint)
      if (!game?.playing()) rate.clear()
      else if (rendered && !slow && touch) rate.add(performance.now())
    } else if (paint) present(game.scene, game.camera)
    last = now
  } catch (error) {
    if (!renderer.getContext().isContextLost()) failed(error)
  }
  if (mode !== 'play') clock.cancel()
}

function loseGraphics(event: Event) {
  event.preventDefault()
  if (about.open) about.close()
  clock.cancel()
  interrupted = 'lost'
  present.release()
  if (!game || mode === 'loading') generation++
  if (!current) return
  if (mode === 'play') togglePause()
  silence()
  const screen = byId('loading')
  screen.querySelector('span')!.textContent = chapter(current)
  screen.querySelector('strong')!.textContent = 'Restoring graphics'
  screen.querySelector('p')!.textContent = ''
  byId('loaded').hidden = true
  screen.hidden = false
}

async function restoreGraphics() {
  // Three.js has restored the context. Rebuild its targets from the live game.
  interrupted = undefined
  if (!current) return
  if (!game || mode === 'loading') return open(current)
  const active = game
  const recovery = Symbol()
  interrupted = recovery
  const stale = () => interrupted !== recovery || game !== active
  try {
    active.restoreGraphics?.()
    active.scene.traverse((node) => {
      if (node instanceof Light && node.shadow) node.shadow.needsUpdate = true
    })
    await present.prepare(active.scene, active.camera, stale)
    if (stale()) return
    resize(false)
    active.beforeRender?.()
    present(active.scene, active.camera)
    active.afterRender?.()
    await firstPicture(renderer.getContext(), stale)
    if (stale()) return
    interrupted = undefined
    byId('loading').hidden = true
    resumeClock()
  } catch (error) {
    if (stale()) return
    interrupted = undefined
    failed(error)
  }
}

Object.assign(window, {
  advanceTime(ms: number) {
    if (about.open) return
    if (fitPending) resize(mode !== 'play')
    if (Number.isFinite(ms) && ms >= 0) run(ms / 1000)
    last = performance.now()
  },
  render_game_to_text() {
    return JSON.stringify(
      game && mode !== 'loading'
        ? {
            mode,
            game: current?.page.id,
            hud,
            chapter: current?.kind === 'short' ? storyOrder.indexOf(current.page.id) + 1 : undefined,
            episode:
              current?.kind === 'epic'
                ? {
                    level: current.page.number,
                    book: current.page.book + 1,
                    title: current.page.title,
                    completed: atlas.record.done.size,
                  }
                : undefined,
            muted: mute,
            picture: {
              width: canvas.width,
              height: canvas.height,
              quality,
              native,
              bounce: game.scene.userData.bounce?.value,
            },
            ...game.state(),
            shell: mode,
            dialog: mode === 'play' ? undefined : byId('panel').innerText,
          }
        : mode === 'library'
          ? { mode, ...atlas.state(), muted: mute }
          : {
              mode,
              campaign: { levels: episodes.length, completed: atlas.record.done.size },
              choices: ids.map((id) => ({ id, title: stories[id].title, kind: stories[id].kind })),
              muted: mute,
            },
    )
  },
})

function tool(id: string, glyph: Parameters<typeof icon>[0], action: () => void, label?: string) {
  const button = byId(id)
  button.innerHTML = icon(glyph)
  button.onclick = () => {
    action()
    if (mode === 'play') canvas.focus({ preventScroll: true })
  }
  if (label) {
    button.setAttribute('aria-label', label)
    button.title = label + (id === 'audio' ? ' (M)' : ' (F)')
  }
}

function audioButton() {
  tool(
    'audio',
    mute ? 'muted' : 'sound',
    () => {
      setSound(mute)
      audioButton()
    },
    mute ? 'Enable sound' : 'Mute',
  )
}

async function toggleScreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    notice('Your browser blocked fullscreen.')
  }
}

function screenButton() {
  const full = !!document.fullscreenElement
  tool('screen', full ? 'shrink' : 'screen', toggleScreen, full ? 'Exit fullscreen' : 'Fullscreen')
}

const atlas = library(
  (page) => navigate(epic(page)),
  () => navigate(),
)
makeMenu((id) => navigate(classic(id)))
byId('open-epic').onclick = () => navigate(undefined, atlas.record.next)
byId('open-world').onclick = () => navigate(realm(true))
tool('home', 'home', leave)
tool('pause', 'pause', togglePause)
const angle = byId('angle')
angle.innerHTML = icon('camera')
angle.title = 'Change camera (C) · Drag to orbit · Scroll to zoom · Close-up (Z)'
angle.onclick = (event) => {
  if (mode !== 'play' || !game?.orbit) return
  if (!event.detail || !cameraDrag?.shifted) game.key('KeyC', true)
  cameraDrag = undefined
  canvas.focus({ preventScroll: true })
  if (test) run(0)
}
function orbitEvent(e: PointerEvent) {
  if (!game?.orbit || mode !== 'play' || interrupted) return
  const surface = e.currentTarget as HTMLElement
  if (e.type === 'pointerdown' && (surface === angle || e.button === 2)) {
    if (pointer !== undefined || (cameraDrag && cameraDrag.id !== -1)) return
    cameraDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, shifted: false }
    surface.setPointerCapture(e.pointerId)
  }
  if (!cameraDrag || cameraDrag.id !== e.pointerId) return
  e.stopImmediatePropagation()
  if (e.type === 'pointermove') {
    const x = e.clientX - cameraDrag.x,
      y = e.clientY - cameraDrag.y
    if (!cameraDrag.shifted && Math.hypot(x, y) < 5) return
    cameraDrag.shifted = true
    cameraDrag.x = e.clientX
    cameraDrag.y = e.clientY
    game.orbit(x / canvas.clientWidth, y / canvas.clientHeight, 0)
    if (test) run(0)
  } else if (e.type === 'pointerup' || e.type === 'pointercancel' || e.type === 'lostpointercapture') {
    if (surface !== angle || e.type !== 'pointerup') cameraDrag = undefined
    else cameraDrag.id = -1
  }
}
for (const phase of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'lostpointercapture'] as const) {
  canvas.addEventListener(phase, orbitEvent, { capture: true })
  angle.addEventListener(phase, orbitEvent)
}
canvas.addEventListener(
  'wheel',
  (event) => {
    if (mode === 'play' && game?.orbit && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      const rect = canvas.getBoundingClientRect()
      game.orbit(0, 0, Math.max(-0.24, Math.min(0.24, event.deltaY * 0.0018)), {
        x: (event.clientX - rect.left) / rect.width,
        y: (event.clientY - rect.top) / rect.height,
      })
      if (test) run(0)
    }
  },
  { passive: false },
)
byId('motif').innerHTML = sun
byId('journey').onclick = () => navigate(classic('leap', true))
byId('primary').onclick = () => {
  if (mode === 'pause') togglePause()
  else if (mode === 'won' && current && current.kind !== 'quick') {
    const next = following(current)
    if (next) navigate(next)
    else if (current.kind === 'epic') navigate(undefined, atlas.record.next)
    else navigate(classic('leap', true))
  } else if (mode === 'won' || mode === 'lost') open(current)
}
byId('retry').onclick = () => open(current)
byId('leave').onclick = leave
byId('cancel-load').onclick = leave
byId('reload').onclick = () => location.reload()
byId('curtain').onclick = (e) => {
  if (e.target === byId('curtain') && mode === 'pause') togglePause()
}
audioButton()
screenButton()
byId('screen').hidden = !document.fullscreenEnabled
document.addEventListener('fullscreenchange', screenButton)
window.addEventListener('resize', () => {
  fitPending = true
  schedule()
})
window.addEventListener('hashchange', route)
window.addEventListener('blur', () => {
  if (current?.kind === 'rpg') return game?.suspend?.()
  if (mode === 'play' && (keys.size || pointer !== undefined || cameraDrag)) togglePause()
})
window.addEventListener(
  'pointerdown',
  (event) => {
    if (!about.open && !(event.target instanceof Element && event.target.closest(creditsButton))) unlockSound()
  },
  { capture: true },
)
function background() {
  clock.cancel()
  if (mode === 'play') togglePause()
  silence()
}
function foreground() {
  if (document.hidden) return
  if (game) {
    // A Home Screen app may return to the same size with an empty display surface.
    repaint = fitPending = true
  }
  resumeClock()
}
document.addEventListener('visibilitychange', () => (document.hidden ? background() : foreground()))
window.addEventListener('pagehide', background)
window.addEventListener('pageshow', (event) => {
  if (event.persisted) foreground()
})

function pointerEvent(e: PointerEvent) {
  if (current?.kind === 'rpg') return
  if (!game || mode !== 'play' || interrupted || e.button > 0 || (cameraDrag && cameraDrag.id !== -1)) return
  const phase = e.type.slice(7) as Parameters<Game['pointer']>[0]
  // The first finger might be on a toolbar button. Own the first press on the game itself.
  if (pointer !== undefined && e.pointerId !== pointer) return
  if (phase === 'move' && pointer === undefined && e.pointerType === 'touch') return
  if (phase === 'down') {
    pointer = e.pointerId
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture(pointer)
  }
  if (phase !== 'move' && e.pointerId !== pointer) return
  const rect = canvas.getBoundingClientRect()
  game.pointer(phase, (e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
  if (phase === 'up' || phase === 'cancel') pointer = undefined
  if (test) run(0)
}

canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = pointerEvent
canvas.addEventListener('lostpointercapture', (e) => {
  if (e.pointerId !== pointer) return
  pointer = undefined
  game?.pointer('cancel', 0, 0)
  if (test) run(0)
})
canvas.oncontextmenu = (e) => e.preventDefault()
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.target === view) return
  if (e.target instanceof Element && e.target.closest(creditsButton) && (e.code === 'Enter' || e.code === 'Space'))
    return
  unlockSound()
  const code = e.code
  if (code === 'KeyF' && document.fullscreenEnabled) return byId('screen').click()
  if (code === 'Escape' && document.fullscreenElement) return toggleScreen()
  if (code === 'KeyM') return byId('audio').click()
  if (mode === 'library') return atlas.input(e)
  if (mode === 'menu') {
    const index = ids.findIndex((id) => document.activeElement === byId(id))
    const dir = ['ArrowRight', 'ArrowDown'].includes(code) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(code) ? -1 : 0
    if (dir) {
      e.preventDefault()
      byId(ids[index < 0 ? (dir === 1 ? 0 : 2) : (index + dir + 3) % 3]).focus()
    } else if (/^Digit[123]$/.test(code)) navigate(classic(ids[Number(code[5]) - 1]))
    else if (code === 'Enter' && document.activeElement === document.body) navigate(undefined, atlas.record.next)
    return
  }
  if (mode === 'loading' || interrupted) {
    if (code === 'Escape') leave()
    return
  }
  if (current?.kind === 'rpg' && game) {
    if (code === 'KeyN')
      (document.querySelector<HTMLButtonElement>('[data-link="resolution"]') ?? byId('resolution')).click()
    return
  }
  if (mode === 'pause' || mode === 'play') {
    if (code === 'KeyN') return byId('resolution').click()
    if (code === 'KeyG') return byId('bounce').click()
  }
  if (code === 'KeyR') return open(current)
  if (code === 'Escape' || code === 'KeyP') {
    if (mode === 'won' || mode === 'lost') leave()
    else togglePause()
    return
  }
  if (mode !== 'play' || code === 'Tab') return
  if (document.activeElement instanceof HTMLButtonElement && ['Enter', 'Space'].includes(code)) return
  e.preventDefault()
  keys.add(code)
  game?.key(code, true)
  if (test) run(0)
})
window.addEventListener('keyup', (e) => {
  if (keys.delete(e.code) && mode === 'play') game?.key(e.code, false)
  if (test) run(0)
})

route()
