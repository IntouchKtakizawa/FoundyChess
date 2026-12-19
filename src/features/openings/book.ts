import { positionKey, START_FEN } from '@/features/chess/position'
import type { OpeningName } from '@/types'
import { assetUrl } from '@/utils'

export interface BookData {
  source: string
  /** [eco, name, moves] */
  entries: [string, string, string][]
  positions: string[]
  edges: [string, number][][]
  names: Record<string, number>
}

export interface BookMove {
  san: string
  opening: OpeningName | null
  /** Named variations reachable after this move. */
  lines: number
}

export class OpeningBook {
  readonly size: number
  private index: Map<string, number>
  private reach = new Map<number, number>()
  private data: BookData

  constructor(data: BookData) {
    this.data = data
    this.size = data.entries.length
    this.index = new Map(data.positions.map((epd, index) => [epd, index]))
  }

  has(fen: string): boolean {
    return this.index.has(positionKey(fen))
  }

  nameAt(fen: string): OpeningName | null {
    const at = this.index.get(positionKey(fen))
    return at === undefined ? null : this.entry(this.data.names[at])
  }

  /** The most specific name along a game: the last named position, so transpositions work. */
  classify(fens: readonly string[]): OpeningName | null {
    for (let i = Math.min(fens.length, 60) - 1; i >= 0; i -= 1) {
      const name = this.nameAt(fens[i]!)
      if (name) return name
    }
    return null
  }

  continuations(fen: string): BookMove[] {
    const at = this.index.get(positionKey(fen))
    if (at === undefined) return []
    return this.data.edges[at]!
      .map(([san, next]) => ({ san, opening: this.entry(this.data.names[next]), lines: this.countLines(next) }))
      .sort((a, b) => b.lines - a.lines || a.san.localeCompare(b.san))
  }

  search(query: string, limit = 40): { eco: string; name: string; moves: string }[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return []
    const scored: { eco: string; name: string; moves: string; rank: number }[] = []
    for (const [eco, name, moves] of this.data.entries) {
      const haystack = `${eco} ${name}`.toLowerCase()
      if (!words.every((word) => haystack.includes(word))) continue
      scored.push({ eco, name, moves, rank: (name.toLowerCase().startsWith(words[0]!) ? 0 : 100) + moves.length })
    }
    return scored.sort((a, b) => a.rank - b.rank).slice(0, limit)
  }

  private entry(index: number | undefined): OpeningName | null {
    const entry = index === undefined ? undefined : this.data.entries[index]
    return entry ? { eco: entry[0], name: entry[1] } : null
  }

  /** Transpositions can form cycles, so positions on the current walk count once. */
  private countLines(start: number): number {
    const known = this.reach.get(start)
    if (known !== undefined) return known
    const seen = new Set([start])
    const stack = [start]
    let total = 0
    while (stack.length) {
      const at = stack.pop()!
      if (this.data.names[at] !== undefined) total += 1
      for (const [, next] of this.data.edges[at]!) {
        if (!seen.has(next)) {
          seen.add(next)
          stack.push(next)
        }
      }
    }
    this.reach.set(start, total)
    return total
  }
}

let pending: Promise<OpeningBook> | null = null

/** Loaded once, on first use. A failed download can be retried. */
export function loadBook(): Promise<OpeningBook> {
  pending ??= fetch(assetUrl('data/openings.json'))
    .then((response) => {
      if (!response.ok) throw new Error('The opening names could not be loaded.')
      return response.json() as Promise<BookData>
    })
    .then((data) => new OpeningBook(data))
    .catch((error: unknown) => {
      pending = null
      throw error
    })
  return pending
}

export const START_KEY = positionKey(START_FEN)
