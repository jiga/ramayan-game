import * as T from 'three'
import { reflection } from '../reflections'
import { displayClock } from '../scheduling'
import { credits } from '../credits'
import { prepareMaps, releaseMaps } from '../maps'
import coastLight from '../landscape/coast.gzip?url'
import { sun } from '../menu'
import { people } from './notes'
import { portraitKey, soften } from '../rpg/portraits'
import { model, remove, type Figure } from './models'

const el = (id: string) => document.getElementById(id)!
const canvas = el('figure') as HTMLCanvasElement
const variants = el('moment') as HTMLSelectElement
const statusText = el('status')
const spin = el('spin')
const zoom = el('zoom')
const strip = el('people')
el('sun').innerHTML = sun

let slot = 0,
  version = 0,
  loading = false,
  interrupted = false,
  figure: Figure | undefined
let full = false,
  rotate = false,
  angle = 0,
  azimuth = 0,
  aim = 0,
  extra = 0
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const scene = new T.Scene()
const subject = new T.Group()
scene.add(subject)
const lens = new T.PerspectiveCamera(24, 1, 0.03, 60)
const renderer = new T.WebGLRenderer({
  canvas,
  alpha: true,
  antialias: devicePixelRatio < 2,
  powerPreference: 'high-performance',
})
prepareMaps(renderer)
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.06
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
const touch = matchMedia('(pointer:coarse)').matches
const key = portraitKey(scene, touch)
const edge = new T.DirectionalLight(0xffcf93, 3.22)
edge.position.set(2.27, 2.86, 2.38)
const fill = new T.DirectionalLight(0xbcd8ff, 0.94)
fill.position.set(2.23, 1.92, -3.3)
scene.add(edge, fill, new T.HemisphereLight(0xfff3e0, 0x967362, 0.98))
scene.environmentIntensity = 0.435
const light = reflection(coastLight)
  .then((env) => {
    scene.environment = env
  })
  .catch(() => undefined)

const thumbnails = people.map((person, i) => {
  const b = document.createElement('button')
  b.ariaLabel = person.name
  b.title = person.name
  b.innerHTML = '<i></i><span>' + person.name + '</span>'
  b.style.setProperty('--i', String(i))
  b.onclick = () => choose(i)
  strip.appendChild(b)
  return b
})
function choose(i: number, sceneIndex = 0) {
  const person = people[(i + people.length) % people.length]
  const hash = '#' + person.id + (sceneIndex ? '/' + person.views[sceneIndex].look : '')
  if (hash !== location.hash) location.hash = hash
  else if (!figure) route()
}
function route() {
  if (about.open) about.close()
  const [id, variant] = location.hash.slice(1).split('/')
  slot = Math.max(
    0,
    people.findIndex((n) => n.id === id),
  )
  const person = people[slot]
  version = Math.max(
    0,
    person.views.findIndex((n) => n.look === variant),
  )
  const note = person.views[version]
  el('script').textContent = person.original
  document.body.dataset.size = person.name.length >= 10 ? 'long' : person.name.length >= 7 ? 'mid' : 'short'
  el('name').textContent = person.name
  document.title = person.name + ' · Characters · Ramayan'
  el('detail').textContent = note.detail
  const link = el('source') as HTMLAnchorElement
  link.href = note.url
  link.textContent = note.verse
  el('place').textContent = note.scene
  variants.replaceChildren(...person.views.map((v) => new Option(v.scene)))
  variants.selectedIndex = version
  variants.disabled = person.views.length < 2
  variants.parentElement!.classList.toggle('multiple', !variants.disabled)
  thumbnails.forEach((b, i) => b.setAttribute('aria-current', String(i === slot)))
  reveal(reduced.matches ? 'instant' : 'smooth')
  show()
}

// Fit a whole number of portraits. Keep the active name on screen through a rotation.
function reveal(behavior: ScrollBehavior) {
  const width = strip.clientWidth
  if (!width) return
  const cell = Math.max(74, thumbnails[0].firstElementChild!.clientWidth + 10)
  const columns = T.MathUtils.clamp(Math.floor(width / cell), 1, people.length)
  strip.style.setProperty('--columns', String(columns))
  const first = T.MathUtils.clamp(slot - Math.floor((columns - 1) / 2), 0, people.length - columns)
  strip.scrollTo({ left: (first * width) / columns, behavior })
}
new ResizeObserver(() => reveal('instant')).observe(strip)

let time = 0.86
async function show() {
  if (loading) return
  loading = true
  const index = slot,
    look = version
  if (figure) {
    remove(figure)
    renderer.renderLists.dispose()
  }
  figure = undefined
  canvas.classList.remove('ready')
  statusText.textContent = 'Loading ' + people[index].name + '…'
  try {
    const [next] = await Promise.all([model(people[index], look), light])
    figure = next
    if (index !== slot || look !== version) return
    time = 1.29
    angle = azimuth = people[index].views[look].look === 'draw' ? 1.11 : 0.265
    resetView()
    soften(next.root)
    subject.scale.setScalar(2 / next.top)
    subject.add(next.root)
    if (!interrupted) revealFigure()
  } catch (error) {
    console.error(error)
    statusText.textContent = 'The model could not load. '
    const retry = document.createElement('button')
    retry.textContent = 'Try again'
    retry.onclick = show
    statusText.append(retry)
  } finally {
    releaseMaps()
    loading = false
    if (index !== slot || look !== version) show()
  }
}
function revealFigure() {
  statusText.textContent = ''
  render(0)
  canvas.classList.add('ready')
  last = performance.now()
  clock.schedule()
}
const resize = () => {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h || interrupted) return
  const scale = Math.min(devicePixelRatio, Math.sqrt(3100000 / (w * h)))
  if (canvas.width === Math.floor(w * scale) && canvas.height === Math.floor(h * scale) && lens.aspect === w / h) return
  // A zoomed landscape offset can move the entire actor outside a portrait view.
  if (Math.abs(Math.log(w / h / lens.aspect)) > 0.22) resetView()
  renderer.setDrawingBufferSize(w, h, scale)
  lens.aspect = w / h
  render(0)
}
new ResizeObserver(resize).observe(canvas)

const pan = new T.Vector2()
let viewHeight = 1
function resetView() {
  lens.zoom = 1
  pan.set(0, 0)
  extra = 0
}

function render(dt: number) {
  if (!figure || document.hidden || interrupted || about.open) return
  time += dt
  if (rotate) azimuth += dt * 0.46
  angle = dt ? T.MathUtils.damp(angle, azimuth, 16, dt) : azimuth
  aim = dt ? T.MathUtils.damp(aim, +full, 10, dt) : +full
  subject.rotation.y = angle
  const id = people[slot].id
  const draw = people[slot].views[version].look === 'draw'
  const portrait = draw
    ? 1.52
    : id === 'hanuman'
      ? 1.335
      : id === 'sita' && figure.top < 1.4
        ? 1.76
        : id === 'ravana'
          ? 1.68
          : 1.27
  const hanuman = id === 'hanuman'
  const span = T.MathUtils.lerp(portrait, draw ? 2.86 : 2.33, aim)
  const minWidth = draw ? 1.58 : id === 'ravana' ? 1.98 : hanuman ? T.MathUtils.lerp(1.1, 1.91, aim) : 0.988
  const height = Math.max(span, minWidth / lens.aspect)
  viewHeight = height
  const top = draw ? 2.217 : 2.104
  const midpoint = T.MathUtils.lerp(top - height / 2, draw ? 1.3 : 0.99, aim) + extra + pan.y
  // Follow the midpoint between the archer and his extended hand as he turns.
  const tail = hanuman ? 0.181 * Math.cos(angle) * (1 - aim) * T.MathUtils.smoothstep(lens.aspect, 0.91, 1.113) : 0
  const lateral = (draw ? -0.37 * Math.sin(angle) : tail) + pan.x
  const d = 3.91
  lens.position.set(lateral, midpoint + 0.041, -d)
  lens.lookAt(lateral, midpoint, 0)
  lens.fov = (2 * Math.atan((height * 0.5) / d) * 180) / Math.PI
  lens.updateProjectionMatrix()
  figure.step(time, dt)
  key(scene, 1.16, id === 'sita' && figure.top < 1.4 ? 1.66 : 1.74)
  renderer.render(scene, lens)
  if (touch) renderer.getContext().flush()
}
function turn(auto: boolean) {
  rotate = auto
  spin.setAttribute('aria-pressed', String(auto))
}
function distance() {
  full = !full
  resetView()
  zoom.title = full ? 'Portrait' : 'Full figure'
  zoom.setAttribute('aria-label', zoom.title)
  zoom.setAttribute('aria-pressed', String(full))
}
zoom.onclick = distance
spin.onclick = () => turn(!rotate)
el('prev').onclick = () => choose(slot - 1)
el('next').onclick = () => choose(slot + 1)
variants.onchange = () => choose(slot, variants.selectedIndex)
// Move the camera about the point under the player's fingers.
function magnify(ratio: number, u: number, v: number) {
  if (!figure || !Number.isFinite(ratio)) return
  if (full) {
    if (ratio > 1) distance()
    return
  }
  const old = lens.zoom
  lens.zoom = T.MathUtils.clamp(old * ratio, 1, 3.6)
  const travel = viewHeight * (1 / old - 1 / lens.zoom)
  const limit = 0.5 * viewHeight * (1 - 1 / lens.zoom)
  pan.x = T.MathUtils.clamp(pan.x + (0.5 - u) * travel * lens.aspect, -limit * lens.aspect, limit * lens.aspect)
  pan.y = T.MathUtils.clamp(pan.y + (0.5 - v) * travel, -limit, limit)
}
const fingers = new Map<number, T.Vector2>()
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault()
  if (about.open) about.close()
  interrupted = true
  clock.cancel()
  fingers.clear()
  canvas.classList.remove('ready')
  statusText.textContent = 'Restoring graphics… '
  const reload = document.createElement('button')
  reload.textContent = 'Reload'
  reload.onclick = () => location.reload()
  statusText.append(reload)
})
canvas.addEventListener('webglcontextrestored', () => {
  interrupted = false
  resize()
  if (figure) revealFigure()
  else if (!loading) show()
})
document.addEventListener('visibilitychange', () => {
  fingers.clear()
  last = performance.now()
  if (document.hidden) clock.cancel()
  else clock.schedule()
})
function magnifyAt(ratio: number, x: number, y: number) {
  const b = canvas.getBoundingClientRect()
  magnify(ratio, (x - b.left) / b.width, (y - b.top) / b.height)
}
canvas.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey || e.metaKey || !figure) return
    if (lens.zoom === 1 && e.deltaY > 0 && document.documentElement.scrollHeight > innerHeight) return
    e.preventDefault()
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1
    magnifyAt(Math.exp(-0.00186 * e.deltaY * unit), e.clientX, e.clientY)
  },
  { passive: false },
)
canvas.onpointerdown = (e) => {
  if (!figure || fingers.size === 2) return
  turn(false)
  fingers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
  canvas.setPointerCapture(e.pointerId)
}
canvas.onlostpointercapture = (e) => {
  fingers.delete(e.pointerId)
}
canvas.onpointermove = (e) => {
  const prev = fingers.get(e.pointerId)
  if (!prev) return
  const dx = e.clientX - prev.x,
    dy = e.clientY - prev.y
  if (fingers.size === 2) {
    const [a, b] = fingers.values()
    const distance = a.distanceTo(b)
    prev.set(e.clientX, e.clientY)
    if (distance > 4) magnifyAt(a.distanceTo(b) / distance, (a.x + b.x) / 2, (a.y + b.y) / 2)
  } else {
    azimuth += (dx * 5.15) / (canvas.clientWidth * Math.sqrt(lens.zoom))
    if (!full) extra = T.MathUtils.clamp(extra + (dy * viewHeight) / (canvas.clientHeight * lens.zoom), -0.93, 0.19)
    prev.set(e.clientX, e.clientY)
  }
}
canvas.ondblclick = distance
window.addEventListener('keydown', (e) => {
  if (e.target === variants) return
  if (e.target === canvas && !e.metaKey && !e.ctrlKey) {
    if (e.key === '+' || e.key === '=') magnify(1.3, 0.5, 0.27)
    if (e.key === '-') magnify(1 / 1.3, 0.5, 0.27)
    if (e.key === '0') resetView()
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const sign = e.key === 'ArrowLeft' ? -1 : 1
    if (document.activeElement === canvas) {
      turn(false)
      azimuth += sign * 0.34
    } else choose(slot + sign)
    e.preventDefault()
  }
})
let last = performance.now()
const clock = displayClock((now) => {
  if (!figure || document.hidden || interrupted || about.open) return
  const dt = (now - last) / 1000
  last = now
  if (dt > 0) render(Math.min(0.06, dt))
  clock.schedule()
}, touch)
const about = credits(
  () => {
    clock.cancel()
    for (const id of fingers.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    fingers.clear()
  },
  () => {
    last = performance.now()
    if (figure && !interrupted && !document.hidden) clock.schedule()
  },
)
window.addEventListener('hashchange', route)
route()
