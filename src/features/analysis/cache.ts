import type { PositionEval } from './judge'

/** One finished search. */
export interface Finished extends PositionEval {
  /** Depth asked for. The depth reached is smaller when the time limit stopped the search. */
  requested: number
  /** Time limit of the search, 0 for none. */
  seconds: number
  elapsedMs: number
  lineCount: number
}

export type Tier = 'judge' | 'full'

export interface CachedPosition {
  /** A search at the fixed judging depth, so that neighboring positions are compared like with like. */
  judge?: Finished
  /** A search at the depth the user asked for. */
  full?: Finished
  /** Deepest whole iteration seen so far, finished or not. For display only. */
  deepest?: PositionEval
  /** The evaluation shown to the user. Replaced only by deeper ones. */
  stable?: PositionEval
}

/** Evaluations by position id, see `identify`. The least recently used ones are dropped first. */
export class PositionCache {
  private entries = new Map<string, CachedPosition>()
  private limit: number

  constructor(limit: number) {
    this.limit = limit
  }

  get size(): number {
    return this.entries.size
  }

  get(id: string): CachedPosition | undefined {
    const entry = this.entries.get(id)
    if (entry) {
      this.entries.delete(id)
      this.entries.set(id, entry)
    }
    return entry
  }

  /** The entry for `id`, created when it is new. */
  open(id: string): CachedPosition {
    const known = this.get(id)
    if (known) return known
    const entry: CachedPosition = {}
    this.entries.set(id, entry)
    if (this.entries.size > this.limit) this.entries.delete(this.entries.keys().next().value!)
    return entry
  }

  clear(): void {
    this.entries.clear()
  }
}

/** Whether a finished search already answers a request. */
export function answers(found: Finished | undefined, want: { depth: number; seconds: number; lines: number }): found is Finished {
  if (!found || found.lineCount < want.lines) return false
  if (found.depth >= want.depth || (found.requested >= want.depth && !found.seconds)) return true
  return want.seconds > 0 && found.seconds >= want.seconds
}
