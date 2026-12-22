import { EngineError, SearchCancelled, type EngineTransport } from '@/features/engine/client'
import { EnginePool } from '@/features/engine/pool'
import type { ReviewDepth, StoredReview } from '@/types'
import type { PositionEval } from './judge'
import { reviewGame, type PlayedPly } from './review'

export interface ReviewTask {
  gameId: string
  startFen: string
  moves: readonly PlayedPly[]
  preset: ReviewDepth
  isTheory?: (fen: string) => boolean
}

export interface RunOptions {
  /** A review started by hand goes before the review queue. */
  by: 'user' | 'queue'
  signal?: AbortSignal
  onProgress?: (done: number, total: number) => void
  /** True while another review has the engines, false when this one starts or goes on. */
  onWait?: (waiting: boolean) => void
  /** Evaluations of an earlier, interrupted run. See `ReviewInput.found`. */
  found?: PositionEval[]
}

/** The engines wait this long for the next review of a queue before they are shut down. */
const LINGER_MS = 1500

/**
 * Runs one review at a time for the whole app.
 *
 * A review of the queue steps aside as soon as the user starts one by hand. What it has
 * evaluated so far is kept, and it goes on by itself afterwards. The engines exist only
 * while there are reviews to do.
 */
export class ReviewRunner {
  private createTransport: () => EngineTransport
  private size: number
  private pool: EnginePool | null = null
  private linger: ReturnType<typeof setTimeout> | null = null
  private active: { by: RunOptions['by']; yield: () => void } | null = null
  /** Reviews started by hand that run or wait. */
  private byHand = 0
  private waiting = new Set<() => void>()

  constructor(createTransport: () => EngineTransport, size: number) {
    this.createTransport = createTransport
    this.size = size
  }

  async run(task: ReviewTask, options: RunOptions): Promise<StoredReview> {
    const { by, signal, found = [] } = options
    let waiting = false
    if (by === 'user') this.byHand += 1
    try {
      for (;;) {
        if (signal?.aborted) throw new SearchCancelled()
        if (this.active || (by === 'queue' && this.byHand)) {
          if (by === 'user' && this.active?.by === 'queue') this.active.yield()
          if (!waiting) options.onWait?.(true)
          waiting = true
          await this.change(signal)
          continue
        }
        waiting = false
        const review = await this.perform(task, options, found)
        if (review) return review
      }
    } finally {
      if (by === 'user') this.byHand -= 1
      this.changed()
    }
  }

  /** Null when the review had to step aside. */
  private async perform(task: ReviewTask, { by, signal, onProgress, onWait }: RunOptions, found: PositionEval[]): Promise<StoredReview | null> {
    const controller = new AbortController()
    const abort = () => controller.abort()
    let yielded = false
    this.active = {
      by,
      yield: () => {
        yielded = true
        abort()
      },
    }
    signal?.addEventListener('abort', abort, { once: true })
    if (this.linger) clearTimeout(this.linger)
    const pool = (this.pool ??= new EnginePool(this.createTransport, this.size))
    onWait?.(false)
    let keep = false
    try {
      const review = await reviewGame({ ...task, search: pool.engines, engineName: () => pool.name, found, onProgress, signal: controller.signal })
      keep = true
      return review
    } catch (error) {
      if (yielded && !signal?.aborted && !(error instanceof EngineError)) return null
      throw error
    } finally {
      signal?.removeEventListener('abort', abort)
      this.active = null
      if (keep) this.linger = setTimeout(() => this.shutDown(), LINGER_MS)
      else this.shutDown()
      this.changed()
    }
  }

  private shutDown(): void {
    this.pool?.dispose()
    this.pool = null
  }

  private changed(): void {
    for (const wake of [...this.waiting]) wake()
  }

  private change(signal?: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      const wake = () => {
        this.waiting.delete(wake)
        signal?.removeEventListener('abort', wake)
        resolve()
      }
      this.waiting.add(wake)
      signal?.addEventListener('abort', wake, { once: true })
    })
  }
}
