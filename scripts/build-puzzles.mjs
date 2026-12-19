// Selects a balanced set from the CC0 Lichess puzzle database and writes small
// shards that the browser loads one at a time.
// Usage: node scripts/build-puzzles.mjs [path-to-lichess_db_puzzle.csv.zst]
// Without a path, only the first 40 MB of the 300 MB dump are downloaded. The dump is
// ordered by random puzzle id, so a prefix is an unbiased sample.
import { createReadStream, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { PassThrough, Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { createZstdDecompress } from 'node:zlib'
import { Chess } from 'chess.js'

const SOURCE = 'https://database.lichess.org/lichess_db_puzzle.csv.zst'
const BAND = 200
const FIRST = 400
const LAST = 2800
const PER_BAND = 900
const PER_THEME = 70
const THEMES = ['fork', 'pin', 'skewer', 'mate', 'discoveredAttack', 'deflection', 'sacrifice', 'endgame', 'hangingPiece', 'defensiveMove']

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const path = process.argv[2]
const compressed = path
  ? createReadStream(path)
  : Readable.fromWeb((await fetch(SOURCE, { headers: { Range: 'bytes=0-40000000' } })).body)

const bands = new Map()
for (let start = FIRST; start <= LAST; start += BAND) bands.set(start, [])

const decompress = createZstdDecompress()
const text = new PassThrough()
// A partial download ends in an incomplete frame. The rows decoded before it are valid,
// so that one error ends the input normally and any other error still fails the build.
decompress.on('error', (error) => (error.code === 'Z_BUF_ERROR' ? text.end() : text.destroy(error)))
compressed.pipe(decompress).pipe(text)
const rows = createInterface({ input: text, crlfDelay: Infinity })

let scanned = 0
for await (const row of rows) {
  const [id, fen, moves, ratingText, deviation, popularity, plays, themes] = row.split(',')
  const rating = Number(ratingText)
  if (!themes || !Number.isFinite(rating)) continue
  scanned += 1
  if (Number(popularity) < 90 || Number(plays) < 800 || Number(deviation) > 90) continue
  const band = bands.get(Math.min(LAST, Math.max(FIRST, Math.floor(rating / BAND) * BAND)))
  band.push({ id, fen, moves, rating, themes: themes.split(' '), plays: Number(plays) })
}

const isLegal = ({ fen, moves }) => {
  try {
    const chess = new Chess(fen)
    for (const uci of moves.split(' ')) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    return true
  } catch {
    return false
  }
}

const out = resolve(root, 'public/data/puzzles')
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const manifest = { source: 'Lichess puzzle database (CC0), https://database.lichess.org/#puzzles', bands: [] }
for (const [start, candidates] of bands) {
  candidates.sort((a, b) => b.plays - a.plays || (a.id < b.id ? -1 : 1))
  const chosen = new Map()
  for (const theme of THEMES) {
    let taken = [...chosen.values()].filter((puzzle) => puzzle.themes.includes(theme)).length
    for (const puzzle of candidates) {
      if (taken >= PER_THEME) break
      if (chosen.has(puzzle.id) || !puzzle.themes.includes(theme)) continue
      chosen.set(puzzle.id, puzzle)
      taken += 1
    }
  }
  for (const puzzle of candidates) {
    if (chosen.size >= PER_BAND) break
    chosen.set(puzzle.id, puzzle)
  }
  const puzzles = [...chosen.values()].filter(isLegal).sort((a, b) => a.rating - b.rating || (a.id < b.id ? -1 : 1))
  if (!puzzles.length) continue
  const themes = Object.fromEntries(THEMES.map((theme) => [theme, puzzles.filter((puzzle) => puzzle.themes.includes(theme)).length]))
  writeFileSync(
    resolve(out, `${start}.json`),
    JSON.stringify(puzzles.map(({ id, fen, moves, rating, themes: list }) => [id, fen, moves, rating, list.join(' ')])),
  )
  manifest.bands.push({ start, count: puzzles.length, themes })
}
writeFileSync(resolve(out, 'index.json'), JSON.stringify(manifest))
console.log(`Scanned ${scanned} puzzles`)
console.table(manifest.bands.map(({ start, count, themes }) => ({ start, count, ...themes })))
