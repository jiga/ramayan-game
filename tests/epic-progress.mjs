import assert from 'node:assert/strict'
import { books, episodes, byLevel } from '../src/epic/books.ts'
import { reading } from '../src/epic/progress.ts'
assert.equal(books.length, 7)
assert.equal(episodes.length, 70)
assert.equal(byLevel.size, episodes.length)
const at = (id) => episodes.findIndex((e) => e.id === id)
for (const [a, b] of [
  ['birth', 'wedding'],
  ['boons', 'exile'],
  ['deer', 'jatayu'],
  ['pampa', 'vali'],
  ['leap', 'setu'],
  ['setu', 'bow'],
  ['indrajit', 'ravana'],
  ['crown', 'earth'],
  ['earth', 'sarayu'],
])
  assert(at(a) >= 0 && at(a) < at(b))
let data = 'corrupt'
const fake = {
  getItem: () => data,
  setItem: (_, s) => {
    data = s
  },
}
let p = reading(fake)
assert.equal(p.next, episodes[0])
data = JSON.stringify({ next: 'missing', done: ['missing', 'birth', 'birth'] })
p = reading(fake)
assert.equal(p.done.size, 1)
assert.equal(p.next, episodes[1])
p.begin(episodes[26])
p = reading(fake)
assert.equal(p.next, episodes[26])
p.begin(episodes[0])
p.finish(episodes[0])
assert.equal(p.next, episodes[26])
p.finish(episodes[69])
assert.equal(p.next, episodes[26])
for (let i = 0; i < episodes.length; i++) {
  const e = episodes[i]
  assert.equal(e.number, i + 1)
  p.begin(e)
  p.finish(e)
  p = reading(fake)
  assert(p.done.has(e.id))
}
assert.equal(p.done.size, episodes.length)
assert.equal(p.next, episodes[0])
const fallback = reading({
  getItem() {
    throw Error('blocked')
  },
  setItem() {
    throw Error('blocked')
  },
})
fallback.finish(episodes[0])
assert(!fallback.persistent && fallback.next === episodes[1])
console.log(
  'Seven books, 70 unique events. Progress, repeat, resume, unknown identifiers and unavailable storage passed.',
)

data = null
const oldTab = reading(fake),
  activeTab = reading(fake)
activeTab.begin(episodes[0])
activeTab.finish(episodes[0])
oldTab.begin(episodes[9])
assert(reading(fake).done.has('birth'))
oldTab.finish(episodes[9])
activeTab.begin(episodes[18])
assert.deepEqual([...reading(fake).done].sort(), ['birth', 'boons'].sort())
console.log('Both tabs keep all wins.')
