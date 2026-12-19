// Builds public/data/openings.json from the CC0 lichess-org/chess-openings data.
// Usage: node scripts/build-openings.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'

const COMMIT = '48a8c0e733facfdc9a3723fe882e51ec28014074'
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const key = (fen) => fen.split(' ').slice(0, 4).join(' ')

const files = await Promise.all(
  ['a', 'b', 'c', 'd', 'e'].map(async (volume) => {
    const response = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/${COMMIT}/${volume}.tsv`)
    if (!response.ok) throw new Error(`${volume}.tsv: HTTP ${response.status}`)
    return response.text()
  }),
)

/** positions: EPD list. edges: per position, [san, target index] pairs. names: per position, entry index. */
const positions = []
const indexOf = new Map()
const edges = []
const names = {}
const entries = []

function intern(epd) {
  let index = indexOf.get(epd)
  if (index === undefined) {
    index = positions.push(epd) - 1
    indexOf.set(epd, index)
    edges.push([])
  }
  return index
}

for (const row of files.flatMap((text) => text.trim().split('\n').slice(1))) {
  const [eco, name, pgn] = row.split('\t')
  const chess = new Chess()
  let at = intern(key(chess.fen()))
  const sans = pgn.replace(/\d+\.+\s*/g, '').trim().split(/\s+/)
  for (const san of sans) {
    const played = chess.move(san).san
    const next = intern(key(chess.fen()))
    if (!edges[at].some(([known]) => known === played)) edges[at].push([played, next])
    at = next
  }
  names[at] ??= entries.length
  entries.push([eco, name, sans.join(' ')])
}

const out = resolve(root, 'public/data')
mkdirSync(out, { recursive: true })
writeFileSync(resolve(out, 'openings.json'), JSON.stringify({ source: `lichess-org/chess-openings@${COMMIT.slice(0, 7)} (CC0)`, entries, positions, edges, names }))
console.log(`${entries.length} openings, ${positions.length} positions`)
