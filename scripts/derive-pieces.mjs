/**
 * Writes the two derived piece sets into src/assets/pieces. Kept in the repository because it is
 * the source of those files: Wooden is Chessnut (Apache-2.0) recoloured in two woods, High
 * Contrast is Cburnett (GPL-2.0-or-later) with a thick outline of the opposite colour.
 * Usage: node scripts/derive-pieces.mjs <dir holding chessnut/ and cburnett/ from lichess-org/lila>
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = process.argv[2]
if (!source) throw new Error('Pass the directory that holds the upstream piece sets.')
const out = fileURLToPath(new URL('../src/assets/pieces/', import.meta.url))
const NAMES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP']

const gradient = (stops) =>
  `<defs><linearGradient id="wood" x1="0" y1="0" x2="1" y2="1">${stops
    .map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`)
    .join('')}</linearGradient></defs>`

function wooden(svg, white) {
  const woods = white
    ? [[0, '#fbe8c4'], [0.55, '#e6c084'], [1, '#c99a58']]
    : [[0, '#8a5530'], [0.55, '#5f3519'], [1, '#3b1f0d']]
  const edge = white ? '#4f2f14' : '#1e0f05'
  const grain = white ? '#4f2f14' : '#e9c794'
  let next = svg
    .replace(/stroke="#000"/g, `stroke="${edge}"`)
    .replace(/(fill|stroke)="#(fff|f2f2f2|ececec)"/gi, (_, kind) => (white && kind === 'fill' ? 'fill="url(#wood)"' : `${kind}="${grain}"`))
    .replace(/fill="#000(000)?"/g, 'fill="url(#wood)"')
  // Paths without a fill of their own are black in SVG, so the dark wood is set on the root.
  if (!white) next = next.replace('<svg ', '<svg fill="url(#wood)" ')
  const notice = '<!-- Chessnut by Alexis Luengas, Apache-2.0. Modified for FoundyChess, 2026-12-22: wood gradients and edge colours. -->'
  return next.replace(/(<svg[^>]*>)/, `$1${notice}${gradient(woods)}`)
}

function contrast(svg, white) {
  const halo = white ? '#000' : '#fff'
  return svg.replace(/(<svg[^>]*>)([\s\S]*)<\/svg>/, (_, open, body) => {
    const style = `<style>.halo,.halo *{fill:${halo}!important;stroke:${halo}!important;stroke-width:5.5px!important;stroke-linejoin:round!important}</style>`
    const notice = '<!-- Cburnett by Colin M.L. Burnett, GPL-2.0-or-later. Modified for FoundyChess, 2026-12-22: outline of the opposite colour. -->'
    return `${open}${notice}${style}<g class="halo">${body}</g>${body}</svg>`
  })
}

for (const [set, from, derive] of [['wooden', 'chessnut', wooden], ['contrast', 'cburnett', contrast]]) {
  mkdirSync(join(out, set), { recursive: true })
  for (const name of NAMES) {
    const svg = readFileSync(join(source, from, `${name}.svg`), 'utf8')
    writeFileSync(join(out, set, `${name}.svg`), derive(svg, name.startsWith('w')))
  }
}
