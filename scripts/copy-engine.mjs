// Copies the Stockfish WebAssembly build out of node_modules into public/engine.
// The files are not committed: the version is pinned in package.json instead.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = resolve(root, 'node_modules/stockfish')
const out = resolve(root, 'public/engine')
const { version } = JSON.parse(readFileSync(resolve(pkg, 'package.json'), 'utf8'))

mkdirSync(out, { recursive: true })
for (const file of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
  copyFileSync(resolve(pkg, 'bin', file), resolve(out, file))
}
copyFileSync(resolve(pkg, 'Copying.txt'), resolve(out, 'COPYING.txt'))
writeFileSync(
  resolve(out, 'NOTICE.txt'),
  `Stockfish.js ${version} (lite, single-threaded), unmodified.
Licensed under the GNU General Public License v3.0. See COPYING.txt.

Source code:
  https://github.com/nmrugg/stockfish.js
  https://www.npmjs.com/package/stockfish/v/${version}
  https://github.com/official-stockfish/Stockfish
`,
)
console.log(`Stockfish.js ${version} copied to public/engine`)
