export function valid(x: number, y: number) {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    x <= 6 &&
    y >= 0 &&
    y <= 6 &&
    ((x >= 2 && x <= 4) || (y >= 2 && y <= 4))
  )
}

function makeBoard() {
  const nodes = []
  for (let y = 0; y <= 6; y++) {
    for (let x = 0; x <= 6; x++) {
      if (!valid(x, y)) continue
      const id: number = nodes.length
      nodes.push({ id, x, y, bit: 1n << BigInt(id), house: y <= 2 && x >= 2 && x <= 4 })
    }
  }
  return nodes
}

export const nodes = makeBoard()
export const mask = (ids: readonly number[]) => ids.reduce((bits, i) => bits | nodes[i].bit, 0n)
export const house = mask(nodes.filter((n) => n.house).map((n) => n.id))
export const full = (1n << BigInt(nodes.length)) - 1n
export function at(x: number, y: number): number {
  const node = nodes.find((n) => n.x === x && n.y === y)
  if (!node) throw new RangeError('Outside the board')
  return node.id
}
export const mirrorId = nodes.map((n) => at(6 - n.x, n.y))
export const neighbors = nodes.map((a) =>
  nodes
    .filter((b) => {
      const dx = Math.abs(b.x - a.x),
        dy = Math.abs(b.y - a.y)
      return dx + dy === 1 || (dx === 1 && dy === 1 && (a.x + a.y) % 2 === 0)
    })
    .map((n) => n.id),
)

export const jumps = nodes.map((a) =>
  neighbors[a.id].flatMap((over) => {
    const b = nodes[over]
    const to = neighbors[over].find(
      (id) => nodes[id].x === 2 * b.x - a.x && nodes[id].y === 2 * b.y - a.y,
    )
    return to === undefined ? [] : [{ over, to }]
  }),
)

export function count(bits: bigint) {
  let total = 0
  for (; bits > 0n; bits &= bits - 1n) total++
  return total
}

// Exposed for rendering and analysis. Callers must never change the graph for other games.
for (const n of nodes) Object.freeze(n)
for (const list of neighbors) Object.freeze(list)
for (const list of jumps) {
  for (const triple of list) Object.freeze(triple)
  Object.freeze(list)
}
for (const table of [nodes, mirrorId, neighbors, jumps]) Object.freeze(table)
