import { dayKey, assetUrl } from '@/utils'

export interface PuzzleData {
  id: string
  /** Position before the opponent's move that creates the puzzle. */
  fen: string
  moves: string[]
  rating: number
  themes: string[]
}

export interface PuzzleBand {
  start: number
  count: number
  themes: Record<string, number>
}

type Row = [id: string, fen: string, moves: string, rating: number, themes: string]

export const PUZZLE_THEMES: readonly { id: string; label: string; description: string }[] = [
  { id: 'fork', label: 'Forks', description: 'One piece attacks two targets at once.' },
  { id: 'pin', label: 'Pins', description: 'A piece cannot move without exposing something behind it.' },
  { id: 'skewer', label: 'Skewers', description: 'The valuable piece in front must move, and the one behind falls.' },
  { id: 'mate', label: 'Checkmate', description: 'Find the forced mate.' },
  { id: 'discoveredAttack', label: 'Discovered attacks', description: 'Moving one piece opens the line of another.' },
  { id: 'deflection', label: 'Deflection', description: 'Lure a defender away from its job.' },
  { id: 'sacrifice', label: 'Sacrifices', description: 'Give up material for something bigger.' },
  { id: 'endgame', label: 'Endgames', description: 'Few pieces, precise play.' },
  { id: 'hangingPiece', label: 'Hanging pieces', description: 'Something is undefended. Take it.' },
  { id: 'defensiveMove', label: 'Defensive tactics', description: 'Find the move that holds everything together.' },
]

export const themeLabel = (id: string) => PUZZLE_THEMES.find((theme) => theme.id === id)?.label ?? id

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(assetUrl(path))
  if (!response.ok) throw new Error('The puzzles could not be loaded. Check your connection and try again.')
  return response.json() as Promise<T>
}

const toPuzzle = ([id, fen, moves, rating, themes]: Row): PuzzleData => ({ id, fen, moves: moves.split(' '), rating, themes: themes.split(' ') })

/** Downloads one rating band at a time, about 45 kB each, and keeps it for the visit. */
export class PuzzleLibrary {
  private manifest: Promise<PuzzleBand[]> | null = null
  private shards = new Map<number, Promise<PuzzleData[]>>()
  private read: <T>(path: string) => Promise<T>

  constructor(read: <T>(path: string) => Promise<T> = getJson) {
    this.read = read
  }

  bands(): Promise<PuzzleBand[]> {
    this.manifest ??= this.read<{ bands: PuzzleBand[] }>('data/puzzles/index.json')
      .then((index) => index.bands)
      .catch((error: unknown) => {
        this.manifest = null
        throw error
      })
    return this.manifest
  }

  band(start: number): Promise<PuzzleData[]> {
    let shard = this.shards.get(start)
    if (!shard) {
      shard = this.read<Row[]>(`data/puzzles/${start}.json`).then((rows) => rows.map(toPuzzle))
      shard.catch(() => this.shards.delete(start))
      this.shards.set(start, shard)
    }
    return shard
  }

  /**
   * An unseen puzzle close to `target`. Searches the nearest bands first and widens
   * only when nothing is left, so a theme never runs dry without being told.
   */
  async pick(options: { target: number; theme?: string | null; seen: ReadonlySet<string>; random?: () => number }): Promise<PuzzleData | null> {
    const { target, theme, seen, random = Math.random } = options
    const bands = (await this.bands())
      .filter((band) => !theme || (band.themes[theme] ?? 0) > 0)
      .sort((a, b) => Math.abs(a.start + 100 - target) - Math.abs(b.start + 100 - target))
    for (const band of bands) {
      const open = (await this.band(band.start)).filter((puzzle) => !seen.has(puzzle.id) && (!theme || puzzle.themes.includes(theme)))
      if (!open.length) continue
      const close = open.sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 30)
      return close[Math.floor(random() * close.length)]!
    }
    return null
  }

  async find(id: string, rating: number): Promise<PuzzleData | null> {
    const bands = await this.bands()
    const start = bands.filter((band) => band.start <= rating).at(-1)?.start ?? bands[0]?.start
    if (start === undefined) return null
    return (await this.band(start)).find((puzzle) => puzzle.id === id) ?? null
  }

  /** The same puzzle for everyone on the same calendar day, chosen from a middle band. */
  async daily(day: string = dayKey()): Promise<PuzzleData> {
    const puzzles = await this.band(1400)
    const [year, month, date] = day.split('-').map(Number)
    const index = Math.floor(Date.UTC(year!, month! - 1, date!) / 86_400_000)
    // A step that shares no factor with the list length visits every puzzle before repeating.
    let step = 397
    while (gcd(step, puzzles.length) !== 1) step += 2
    return puzzles[(index * step) % puzzles.length]!
  }
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b)
}

export const puzzleLibrary = new PuzzleLibrary()
