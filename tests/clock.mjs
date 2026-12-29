// Model a page change after the refresh event but before its posted draw.
import assert from 'node:assert/strict'
import { displayClock, firstPicture } from '../src/scheduling.ts'

const frames = new Map()
const tasks = []
let key = 0
globalThis.requestAnimationFrame = (f) => {
  frames.set(++key, f)
  return key
}
globalThis.cancelAnimationFrame = (id) => frames.delete(id)
globalThis.MessageChannel = class {
  port1 = {}
  port2 = { postMessage: (data) => tasks.push(() => this.port1.onmessage({ data })) }
}
const paint = (t) => {
  assert.equal(frames.size, 1)
  const [id, f] = [...frames][0]
  frames.delete(id)
  f(t)
}
for (const defer of [false, true]) {
  const drawn = []
  const display = displayClock((t) => drawn.push(t), defer)
  display.schedule()
  display.schedule()
  display.cancel()
  assert.equal(frames.size, 0)
  display.schedule()
  paint(10)
  if (defer) {
    display.schedule()
    assert.equal(drawn.length, 0)
    assert.equal(frames.size, 0)
    display.cancel()
    display.schedule()
    paint(20)
    tasks.shift()()
    assert.equal(drawn.length, 0)
    tasks.shift()()
  }
  assert.deepEqual(drawn, [defer ? 20 : 10])
  for (let i = 1; i <= 360; i++) {
    display.schedule()
    display.schedule()
    const t = 100 + i * (1000 / 60)
    paint(t)
    if (defer) tasks.shift()()
    assert.equal(drawn.at(-1), t)
  }
  assert.equal(drawn.length, 361)
  display.cancel()
  assert.equal(frames.size, 0)
  assert.equal(tasks.length, 0)
}
console.log('PASS one draw per refresh, unchanged time, cancellation before and after the display callback')

for (const outcome of ['ready', 'cancel', 'lost', 'failed']) {
  let checks = 0,
    deleted = 0,
    flushed = 0
  const ticket = {}
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1,
    TIMEOUT_EXPIRED: 2,
    fenceSync(type, flags) {
      assert.equal(type, 1)
      assert.equal(flags, 0)
      return ticket
    },
    clientWaitSync(job, flags, wait) {
      assert.equal(job, ticket)
      assert.equal(flags, 0)
      assert.equal(wait, 0)
      checks++
      return checks < 3 ? 2 : outcome === 'failed' ? 4 : 3
    },
    flush() {
      flushed++
    },
    isSync: (job) => job === ticket,
    deleteSync(job) {
      assert.equal(job, ticket)
      deleted++
    },
    isContextLost: () => outcome === 'lost' && checks > 0,
  }
  const ended = firstPicture(gl, () => outcome === 'cancel' && checks > 0)
  assert.equal(checks, 0)
  await ended
  assert.equal(flushed, 1)
  assert.equal(checks, outcome === 'cancel' || outcome === 'lost' ? 1 : 3)
  assert.equal(deleted, outcome === 'lost' ? 0 : 1)
}
console.log('PASS first picture, route change, lost context and failed driver check')
