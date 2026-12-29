import * as T from 'three'
import { vec } from '../../bow/art'
import type { Act, Route } from './route'

// All targets use actual mesh positions. The same projection drives touch and keyboard selection.
export function nearest(route: Route, targets: T.Vector3[], u: number, v: number, radius: number) {
  let found = -1
  let best = Math.max(26 / route.pixelsHigh, radius * Math.min(1, route.aspect))
  targets.forEach((target, i) => {
    const p = route.screen(target)
    const d = Math.hypot((p.x - u) * route.aspect, p.y - v)
    if (d < best) {
      best = d
      found = i
    }
  })
  return found
}

export function choices(route: Route, targets: () => T.Vector3[], pick: (i: number) => void, radius = 0.153) {
  const pin = new T.Mesh(
    new T.OctahedronGeometry(0.093),
    new T.MeshBasicMaterial({ color: new T.Color(1.41, 3.86, 4.7) }),
  )
  pin.scale.y = 1.42
  const halo = route.spark(0x59ecff, 0.61)
  pin.add(halo)
  route.scene.add(pin)
  let selected = -1
  const key: Act['key'] = (code, down) => {
    const n = targets().length
    if (!down || !n) return
    const sign = ['ArrowRight', 'KeyD'].includes(code) ? 1 : ['ArrowLeft', 'KeyA'].includes(code) ? -1 : 0
    if (sign) {
      if (n === 2 || selected < 0) selected = sign === 1 ? n - 1 : 0
      else selected = (selected + sign + n) % n
      route.host.sound('step', 1.6)
    } else if (code === 'Space' || code === 'Enter') {
      pick(selected < 0 ? Math.floor((n - 1) / 2) : selected)
    }
    animate()
  }
  const pointer: Act['pointer'] = (phase, x, y) => {
    if (phase !== 'down') return
    selected = -1
    const i = nearest(route, targets(), x, y, radius)
    if (i >= 0) pick(i)
    animate()
  }
  function animate() {
    const p = selected >= 0 ? targets()[selected] : undefined
    pin.visible = !!p
    if (p) {
      pin.position.copy(p).add(vec(0, 0.79 + 0.042 * Math.sin(route.time * 5), 0))
      pin.rotation.y = route.time * 3
    }
  }
  route.animations.push(animate)
  return {
    key,
    pointer,
    selected: () => selected,
    clear: () => {
      selected = -1
    },
  }
}
