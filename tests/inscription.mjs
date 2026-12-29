import assert from 'node:assert/strict'
import { boards, piece, glyph, trace, routes, routeFor } from '../src/setu/puzzle.ts'

// The last bridge can start toward either shore of the inlet.
const ways = [
  [[6, 2, 8]],
  [[1, 2, 2, 7, 12, 14, 9]],
  [
    [5, 0, 6, 11, 11, 12, 7, 7, 8, 8, 4, 4, 4, 9, 9],
    [10, 10, 10, 11, 6, 1, 1, 1, 2, 3, 8, 8, 7, 7, 12, 12, 13, 14, 14, 14, 9, 9, 9],
  ],
]
for (const [j, board] of boards.entries()) {
  const tiles = board
    .join('')
    .split('')
    .map((s) => ({ ...piece(s), visible: s !== '.' }))
  const correct = ways[j].map((sequence) => {
    const solved = tiles.map((t) => ({ ...t }))
    for (const i of sequence) solved[i].rotation++
    const { path, solved: won } = trace(solved)
    assert(won)
    const route = routeFor(j, solved, path)
    assert(path.every(({ index }) => route[index] === glyph(solved[index].bend, solved[index].rotation)))
    return solved
      .map(({ bend, rotation }, i) => (path.some((p) => p.index === i) ? glyph(bend, rotation) : '.'))
      .join('')
  })
  assert.deepEqual(new Set(routes[j]), new Set(correct))
  for (let i = 0; i < tiles.length; i++) {
    const { bend, visible } = tiles[i]
    if (!visible) continue
    for (let n = -8; n <= 8; n++)
      assert.equal(
        routes[j].some((r) => r[i] === glyph(bend, n)),
        correct.some((r) => r[i] === glyph(bend, n)),
      )
  }
  console.log(j + 1, correct)
}

const mixed = ['┌┐─┌┐', '┐│┌┘└', '└└┘─┘'].join('')
const partial = Array.from(mixed, (s) => ({ ...piece(s), visible: true }))
const result = trace(partial)
assert(!result.solved)
const hint = routeFor(2, partial, result.path)
assert(hint[5] === mixed[5])
assert(hint[11] !== mixed[11])
assert(routes[2].includes(hint))
assert(Array.from(mixed).every((symbol, i) => routes[2].some((r) => r[i] === symbol)))
console.log('The mixed route is incomplete. The first stone selects a consistent set of marks.')
