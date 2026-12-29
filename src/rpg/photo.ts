import { Scene, Vector3 } from 'three'
import type { Combat } from './combat'
import { clamp, v } from './physics'
import { icon } from '../menu'

// Work on the live camera while the world stays at the exact simulation tick.
export function studio(root: HTMLElement, canvas: HTMLCanvasElement, scene: Scene, c: Combat, quit: () => void) {
  const view = document.createElement('div')
  view.className = 'rpg-photo'
  view.hidden = true
  view.innerHTML = `
    <button data-photo="exit" title="Return to play">‹ Return</button>
    <div class="photo-strip">
     <label>Lens <input type="range" min="20" max="110" value="35" aria-label="Focal length"><output>35 mm</output></label>
     <label>Height <input type="range" min="15" max="255" value="123" aria-label="Focus height"></label>
     <label>Blur <input type="range" min="0" max="60" value="11" aria-label="Background blur"></label>
     <button data-photo="reset">Reset</button>
     <button data-photo="save">${icon('camera')} Save frame</button>
    </div>
    <button data-photo="hide" title="Hide controls (U)">Hide</button>
  `
  root.append(view)
  const [lens, height, blur] = Array.from(view.querySelectorAll('input'))
  const result = view.querySelector('output')!
  const saveButton = view.querySelector<HTMLButtonElement>('[data-photo=save]')!
  const camera = c.lens.camera
  const points = new Map<number, { x: number; y: number }>()
  let distance = 4,
    yaw = 0,
    pitch = 0,
    saved = camera.clone(),
    focus = 6,
    aperture = 1
  let dirty = false,
    pending = false,
    closer = 0
  let pivot = v()
  const goal = v(),
    ray = v(),
    eye = v()
  function ensure() {
    if (view.hidden) return
    dirty = true
    const zoom = Number(lens.value)
    if (result.value !== zoom + ' mm') result.value = zoom + ' mm'
    goal.copy(pivot).setY(c.body.p.y + Number(height.value) / 100)
    ray.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    eye.copy(goal).addScaledVector(ray, distance)
    const hit = c.space.ray(goal, eye, 0.131)
    camera.position.copy(goal).addScaledVector(ray, Math.max(0.384, distance * hit - (hit < 1 ? 0.142 : 0)))
    camera.position.y = Math.max(camera.position.y, c.space.floor(camera.position.x, camera.position.z) + 0.17)
    camera.lookAt(goal)
    const fov = (360 / Math.PI) * Math.atan(12 / zoom)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
    scene.userData.focalDistance = camera.position.distanceTo(goal)
    scene.userData.aperture = Number(blur.value) / 10
  }
  function reset() {
    dirty = true
    const base = c.body.p.clone().add(v(0, 1.186, 0))
    const line = saved.getWorldDirection(new Vector3())
    pivot = saved.position.clone().addScaledVector(line, line.dot(base.sub(saved.position)))
    const offset = saved.position.clone().sub(pivot)
    distance = offset.length()
    yaw = Math.atan2(offset.x, offset.z)
    pitch = Math.atan2(offset.y, Math.hypot(offset.x, offset.z))
    height.value = String(Math.round((pivot.y - c.body.p.y) * 100))
    lens.value = String(Math.round(12 / Math.tan((saved.fov * Math.PI) / 360)))
    lens.min = '14'
    blur.value = String(Math.round(aperture * 10))
    result.value = lens.value + ' mm'
    camera.position.copy(saved.position)
    camera.quaternion.copy(saved.quaternion)
    camera.fov = saved.fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    scene.userData.focalDistance = focus
    scene.userData.aperture = aperture
  }
  function hide() {
    const hidden = view.classList.toggle('clean')
    view.querySelector('[data-photo=hide]')!.textContent = hidden ? 'Show' : 'Hide'
  }
  function save() {
    if (view.hidden || saveButton.disabled) return
    pending = saveButton.disabled = true
  }
  const abort = new AbortController()
  const { signal } = abort
  for (const n of [lens, height, blur]) n.addEventListener('input', ensure)
  view.querySelector('[data-photo=exit]')!.addEventListener('click', quit)
  view.querySelector('[data-photo=hide]')!.addEventListener('click', hide)
  saveButton.addEventListener('click', save)
  view.querySelector('[data-photo=reset]')!.addEventListener('click', reset)
  function pinch() {
    if (points.size < 2) return 0
    const [a, b] = Array.from(points.values())
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (view.hidden || points.size >= 2) return
      e.preventDefault()
      canvas.setPointerCapture(e.pointerId)
      points.set(e.pointerId, { x: e.clientX, y: e.clientY })
      closer = pinch()
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const previous = points.get(e.pointerId)
      if (!previous || view.hidden) return
      const dx = e.clientX - previous.x,
        dy = e.clientY - previous.y
      previous.x = e.clientX
      previous.y = e.clientY
      const span = pinch()
      if (span && closer) distance = clamp((distance * closer) / span, 0.63, 8.9)
      else {
        yaw -= dx * 0.0063
        pitch = clamp(pitch + dy * 0.0047, -0.65, 1.274)
      }
      closer = span
      ensure()
    },
    { signal },
  )
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(
      type,
      (e) => {
        if (points.delete(e.pointerId)) closer = 0
      },
      { signal },
    )
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (view.hidden) return
      e.preventDefault()
      distance = clamp(distance + e.deltaY * 0.0023, 0.63, 8.9)
      ensure()
    },
    { passive: false, signal },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (view.hidden || e.repeat) return
      if (e.code === 'KeyU') hide()
      if (e.code === 'KeyZ') {
        e.stopImmediatePropagation()
        quit()
      }
    },
    { signal },
  )
  return {
    enter() {
      view.hidden = false
      saved = camera.clone()
      focus = scene.userData.focalDistance
      aperture = scene.userData.aperture
      reset()
      canvas.focus({ preventScroll: true })
    },
    active: () => !view.hidden,
    needsRender: () => dirty || pending,
    ensure,
    exit() {
      if (view.hidden) return
      reset()
      points.clear()
      dirty = false
      if (pending) pending = saveButton.disabled = false
      view.hidden = true
      if (view.classList.contains('clean')) hide()
    },
    capture() {
      dirty = false
      if (!pending) return
      pending = false
      canvas.toBlob((image) => {
        saveButton.disabled = false
        if (!image) return
        const link = document.createElement('a')
        link.download = 'Ramayan-' + scene.name.replaceAll(' ', '-') + '.png'
        const url = URL.createObjectURL(image)
        link.href = url
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 30000)
      }, 'image/png')
    },
    dispose() {
      abort.abort()
      view.remove()
    },
  }
}
