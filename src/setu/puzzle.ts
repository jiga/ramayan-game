// Rows run from the far edge to the near edge. The two coasts meet the middle row.
export const boards = [
  ['.┌│┐.', '─┐.┘─', '.....'],
  ['┌│└..', '┘┐─┘└', '..┘─┐'],
  ['└┐│┌┘', '┐─┘┌┐', '┌┐┐│└'],
]

const shapes = ['│─', '└┌┐┘']
export const step = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
]

export function piece(symbol: string) {
  const bend = shapes[1].includes(symbol)
  const rotation = shapes[Number(bend)].indexOf(symbol)
  return { bend, rotation }
}

export function glyph(bend: boolean, rotation: number) {
  const options = shapes[Number(bend)]
  return options[((rotation % options.length) + options.length) % options.length]
}

export type Visit = { index: number; enter: number; exit: number }

export function trace(stones: Array<{ bend: boolean; rotation: number; visible: boolean }>) {
  let column = 0,
    row = 1,
    enter = 3
  const path: Visit[] = []
  while (column >= 0 && column < 5 && row >= 0 && row < 3) {
    const index = column + 5 * row
    const { rotation, bend, visible } = stones[index]
    const a = ((rotation % 4) + 4) % 4,
      b = (a + (bend ? 1 : 2)) % 4
    if (!visible || (enter !== a && enter !== b)) break
    const exit = enter === a ? b : a
    path.push({ index, enter, exit })
    column += step[exit][0]
    row += step[exit][1]
    enter = (exit + 2) % 4
  }
  return { path, solved: column === 5 && row === 1 }
}

// A glowing path can run into a dead end. Only engrave turns that can carry the party to Lanka.
export const routes = boards.map((board) => {
  const stones = Array.from(board.join(''), piece)
  const path = Array<string>(stones.length).fill('.')
  const solutions: string[] = []
  function walk(x: number, y: number, enter: number) {
    if (x === 5 && y === 1) solutions.push(path.join(''))
    if (x < 0 || x >= 5 || y < 0 || y >= 3) return
    const i = y * 5 + x
    const { bend, rotation } = stones[i]
    if (rotation < 0 || path[i] !== '.') return
    for (const turn of bend ? [1, 3] : [2]) {
      const exit = (enter + turn) % 4
      path[i] = glyph(bend, turn === 3 ? exit : enter)
      walk(x + step[exit][0], y + step[exit][1], (exit + 2) % 4)
      path[i] = '.'
    }
  }
  walk(0, 1, 3)
  return solutions
})

// Follow one complete route from the starting shore. On the last board
// the first bend decides which turns belong together.
export function routeFor(stage: number, stones: Array<{ bend: boolean; rotation: number }>, path: Visit[]) {
  const candidates = routes[stage]
  if (candidates.length === 1) return candidates[0]
  const turns = stones.map((s) => glyph(s.bend, s.rotation))
  function score(route: string) {
    const mismatch = path.findIndex(({ index }) => route[index] !== turns[index])
    const prefix = mismatch === -1 ? path.length : mismatch
    const errors = turns.filter((symbol, i) => route[i] !== '.' && symbol !== route[i]).length
    return prefix * (stones.length + 1) - errors
  }
  return candidates.reduce((best, route) => (score(route) > score(best) ? route : best))
}
