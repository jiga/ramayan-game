import type { Command } from './combat'
import { clamp } from './physics'

export type Action = Command | 'use' | 'pause' | 'map' | 'help' | 'lockNext' | 'way' | 'sprint' | 'photo'
export interface Driver {
  active(): boolean
  button(key: Action, down: boolean): void
  look(x: number, y: number): void
  zoom(delta: number): void
}
const command: Record<string, Action> = {
  KeyJ: 'cut',
  KeyK: 'heavy',
  KeyX: 'heavy',
  ControlLeft: 'guard',
  ControlRight: 'guard',
  KeyL: 'guard',
  KeyB: 'bow',
  Space: 'roll',
  KeyC: 'jump',
  KeyR: 'heal',
  KeyE: 'use',
  KeyQ: 'lock',
  KeyP: 'pause',
  Escape: 'pause',
  Tab: 'map',
  KeyZ: 'photo',
  KeyH: 'help',
  KeyT: 'way',
  KeyY: 'lockNext',
}
const pad: Record<number, Action> = {
  0: 'jump',
  1: 'roll',
  2: 'heal',
  3: 'use',
  4: 'guard',
  5: 'cut',
  6: 'bow',
  7: 'heavy',
  8: 'map',
  9: 'pause',
  10: 'sprint',
  11: 'lock',
  12: 'way',
  14: 'lockNext',
  15: 'lockNext',
}
const dead = (n: number) => (Math.sign(n) * Math.max(0, Math.abs(n) - 0.17)) / 0.83

export function input(canvas: HTMLCanvasElement, host: HTMLElement, game: Driver) {
  const keys = new Set<string>(),
    owners = new Map<Action, string>()
  const abort = new AbortController(),
    signal = abort.signal
  const thumb = host.querySelector<HTMLElement>('[data-stick]')!
  const knob = thumb.children[0] as HTMLElement
  let stick: number | undefined,
    stickBounds: DOMRect | undefined,
    stickMove: PointerEvent | undefined,
    stickX = 0,
    stickY = 0
  let lookScale = 1
  function measure() {
    lookScale = 1 / Math.max(395, Math.min(innerWidth, innerHeight))
    stickBounds = undefined
  }
  measure()
  window.addEventListener('resize', measure, { signal })
  let look:
    | { id: number; x: number; y: number; dx: number; dy: number; touch: boolean; button: number; moving: boolean }
    | undefined
  let padX = 0,
    padY = 0
  function button(id: Action, down: boolean, owner: string) {
    if (down) {
      if (owners.has(id)) return
      owners.set(id, owner)
    } else {
      if (owners.get(id) !== owner) return
      owners.delete(id)
    }
    game.button(id, down)
  }
  const free = () => document.pointerLockElement === canvas
  function key(e: KeyboardEvent) {
    if (e.type === 'keydown' && (e.repeat || e.metaKey || e.altKey || e.target instanceof HTMLSelectElement)) return
    const down = e.type === 'keydown'
    const id = e.code
    if (!game.active()) {
      if (!down) keys.delete(id)
      if (down && (id === 'Escape' || id === 'KeyP' || id === 'KeyH')) {
        e.preventDefault()
        game.button('pause', true)
      }
      return
    }
    if (id === 'KeyV' && down) {
      if (free()) document.exitPointerLock()
      else {
        try {
          canvas.requestPointerLock?.()?.catch(() => {})
        } catch {
          /* Drag remains available. */
        }
      }
      return
    }
    const action = command[id]
    if (!action && !/^(Arrow|Shift|Key[WASD])/.test(id)) return
    e.preventDefault()
    if (down) keys.add(id)
    else keys.delete(id)
    if (action) button(action, down, id)
  }
  window.addEventListener('keydown', key, { signal })
  window.addEventListener('keyup', key, { signal })
  function stickAt(e: PointerEvent) {
    const r = (stickBounds ??= thumb.getBoundingClientRect())
    if (!r.width || !r.height) return resetStick()
    let x = (e.clientX - (r.x + r.width / 2)) / (0.358 * r.width)
    let y = (e.clientY - (r.y + r.height / 2)) / (0.358 * r.height)
    const len = Math.max(1, Math.hypot(x, y))
    x /= len
    y /= len
    stickX = dead(x)
    stickY = -dead(y)
    knob.style.transform = 'translate(' + x * 0.358 * r.width + 'px,' + y * 0.358 * r.height + 'px)'
  }
  function resetStick() {
    stick = undefined
    stickBounds = undefined
    stickMove = undefined
    stickX = stickY = 0
    knob.style.transform = ''
  }
  thumb.addEventListener(
    'pointerdown',
    (e) => {
      if (stick !== undefined || !game.active()) return
      stick = e.pointerId
      thumb.setPointerCapture(stick)
      stickAt(e)
    },
    { signal },
  )
  thumb.addEventListener(
    'pointermove',
    (e) => {
      // Only the final position before the next simulation step affects travel.
      if (e.pointerId === stick) stickMove = e
    },
    { signal },
  )
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    thumb.addEventListener(
      event,
      (e) => {
        if (e.pointerId === stick) resetStick()
      },
      { signal },
    )
  host.querySelectorAll<HTMLElement>('[data-button]').forEach((el) => {
    const action = el.dataset.button as Action
    // Open a panel after release. A synthetic touch click must not land on its new backdrop.
    if (action === 'pause' || action === 'map' || action === 'use') {
      el.addEventListener(
        'click',
        (event) => {
          event.stopPropagation()
          if (game.active()) game.button(action, true)
        },
        { signal },
      )
      return
    }
    el.addEventListener(
      'pointerdown',
      (e) => {
        if (!game.active() || owners.has(action)) return
        e.preventDefault()
        el.setPointerCapture(e.pointerId)
        button(action, true, 'btn' + e.pointerId)
        el.classList.add('held')
        if (action === 'bow')
          look = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, touch: true, button: 2, moving: true }
      },
      { signal },
    )
    el.addEventListener(
      'pointermove',
      (e) => {
        if (action === 'bow') move(e)
      },
      { signal },
    )
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      el.addEventListener(
        event,
        (e) => {
          const owner = 'btn' + e.pointerId
          if (owners.get(action) !== owner) return
          el.classList.remove('held')
          if (look?.id === e.pointerId) look = undefined
          if (event !== 'pointerup') {
            if (game.active()) game.button('pause', true)
            return
          }
          button(action, false, owner)
        },
        { signal },
      )
  })
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!game.active() || look) return
      const touch = e.pointerType !== 'mouse'
      const key = 'aim' + e.pointerId
      canvas.focus({ preventScroll: true })
      if (!free()) canvas.setPointerCapture(e.pointerId)
      if (e.button === 1) {
        button('lock', true, key)
        button('lock', false, key)
        return
      }
      look = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, touch, button: e.button, moving: false }
      if (e.button === 2) button('bow', true, key)
      else if (free()) button('cut', true, key)
    },
    { signal },
  )
  function move(e: PointerEvent) {
    if (!game.active()) return
    if (free()) {
      game.look(e.movementX * 0.0031, e.movementY * 0.0029)
      return
    }
    if (!look || look.id !== e.pointerId) return
    const x = e.clientX - look.x,
      y = e.clientY - look.y
    look.x = e.clientX
    look.y = e.clientY
    look.dx += x
    look.dy += y
    if (!look.moving && look.dx * look.dx + look.dy * look.dy > 36) look.moving = true
    if (look.moving) {
      const k = (look.touch ? 2.56 : 3.32) * lookScale
      game.look(x * k, y * k * 0.81)
    }
  }
  canvas.addEventListener('pointermove', move, { signal })
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (look?.id !== e.pointerId) return
      const key = 'aim' + e.pointerId
      if (look.button === 2) button('bow', false, key)
      else {
        if (!free() && !look.moving) button('cut', true, key)
        button('cut', false, key)
      }
      look = undefined
    },
    { signal },
  )
  // Only an explicit release can fire an arrow. A lost drag must not own the next gesture.
  function interrupt(cancelled = false) {
    if (!look) return
    const owner = 'aim' + look.id
    look = undefined
    if (game.active() && (cancelled || owners.get('bow') === owner || owners.get('cut') === owner))
      game.button('pause', true)
  }
  for (const type of ['pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(
      type,
      (e) => {
        if (look?.id === e.pointerId) interrupt(type === 'pointercancel')
      },
      { signal },
    )
  document.addEventListener(
    'pointerlockchange',
    () => {
      if (!free() && look && !look.touch) interrupt()
    },
    { signal },
  )
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!game.active()) return
      e.preventDefault()
      game.zoom(clamp(e.deltaY * 0.0025, -0.413, 0.413))
    },
    { passive: false, signal },
  )
  function clear() {
    if (free()) document.exitPointerLock()
    owners.clear()
    keys.clear()
    look = undefined
    resetStick()
    padX = padY = 0
    host.querySelectorAll('.held').forEach((el) => el.classList.remove('held'))
  }
  const oldPad: boolean[] = []
  // A held menu button must not resume play when the player leaves Credits.
  document.getElementById('credits')?.addEventListener(
    'close',
    () => {
      nextProbe = 0
      const held = controller(0)
      padIndex = held?.index ?? -1
      oldPad.length = 0
      if (held) for (const key of held.buttons) oldPad.push(key.pressed)
    },
    { signal },
  )
  let padIndex = -1,
    nextProbe = 0
  window.addEventListener(
    'gamepadconnected',
    () => {
      nextProbe = 0
    },
    { signal },
  )
  function controller(dt: number) {
    nextProbe -= dt
    if (nextProbe > 0) return
    try {
      const current = navigator.getGamepads?.().find(Boolean)
      if (!current) nextProbe = 0.125
      return current
    } catch {
      // A browser can deny gamepad access. Keep keyboard and touch active.
      nextProbe = Infinity
    }
  }
  const press = (code: string) => Number(keys.has(code))
  const axis = { x: 0, y: 0, sprint: false }
  function poll(dt: number) {
    if (stickMove) {
      stickAt(stickMove)
      stickMove = undefined
    }
    const held = controller(dt)
    if (padIndex !== -1 && (!held || held.index !== padIndex)) {
      const pressed = oldPad.some(Boolean)
      padIndex = -1
      oldPad.length = 0
      padX = padY = 0
      if (pressed && game.active()) game.button('pause', true)
    }
    if (held) {
      padIndex = held.index
      for (let i = 0; i < held.buttons.length; i++) {
        const down = held.buttons[i].pressed
        const action = pad[i]
        if (down !== !!oldPad[i] && action && (game.active() || action === 'pause' || action === 'map'))
          button(action, down, 'pad' + i)
        oldPad[i] = down
      }
      padX = dead(held.axes[0] ?? 0)
      padY = -dead(held.axes[1] ?? 0)
      const dx = dead(held.axes[2] ?? 0),
        dy = dead(held.axes[3] ?? 0)
      if ((dx || dy) && game.active()) game.look(dx * dt * 3.54, dy * dt * 2.54)
    }
    if (game.active()) {
      const dx = press('ArrowRight') - press('ArrowLeft'),
        dy = press('ArrowDown') - press('ArrowUp')
      if (dx || dy) game.look(dx * dt * 2.81, dy * dt * 1.79)
    }
    axis.x = clamp(press('KeyD') - press('KeyA') + stickX + padX, -1, 1)
    axis.y = clamp(press('KeyW') - press('KeyS') + stickY + padY, -1, 1)
    axis.sprint =
      keys.has('ShiftLeft') || keys.has('ShiftRight') || owners.has('sprint') || Math.hypot(stickX, stickY) > 0.966
    return axis
  }
  return {
    clear,
    poll,
    dispose() {
      clear()
      abort.abort()
    },
  }
}
