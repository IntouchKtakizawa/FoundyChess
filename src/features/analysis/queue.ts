import type { Store } from '@/services/store'
import type { ReviewDepth, StoredGame, StoredReview } from '@/types'
import { errorMessage } from '@/utils'
import type { PositionEval } from './judge'
import { needsReview } from './plan'
import type { RunOptions } from './runner'

export type ReviewStored = (game: StoredGame, preset: ReviewDepth, options: RunOptions) => Promise<StoredReview>

export interface QueueFailure {
  gameId: string
  label: string
  message: string
}

export interface QueueState {
  status: 'idle' | 'running' | 'paused' | 'finished'
  preset: ReviewDepth
  total: number
  /** Reviews finished and saved in this run. */
  saved: number
  /** Games that were deleted or reviewed elsewhere while they waited. */
  skipped: number
  failures: readonly QueueFailure[]
  /** The game in work. `progress` runs from 0 to 1. */
  current: { gameId: string; label: string; progress: number } | null
  /** A review started by hand is using the engines. */
  waiting: boolean
  /** Time left, worked out from the speed measured in this run. Null until enough was measured. */
  remainingMs: number | null
  /** Why the queue paused by itself. */
  problem: string | null
}

const IDLE: QueueState = { status: 'idle', preset: 'standard', total: 0, saved: 0, skipped: 0, failures: [], current: null, waiting: false, remainingMs: null, problem: null }

/** Positions that must have been timed before the queue states how long it will take. */
export const MIN_TIMED_POSITIONS = 20
/** One bad game must not stop the queue, but an engine that fails this often in a row does not work. */
const MAX_ENGINE_FAILURES = 3

export const gameLabel = (game: Pick<StoredGame, 'white' | 'black'>) => `${game.white} vs ${game.black}`

/**
 * Reviews many games one after the other while the user does something else. Each review is
 * saved as soon as it is finished, so closing the page loses the game in work and no more.
 */
export class ReviewQueue {
  private load: () => Promise<ReviewStored>
  private now: () => number
  private listeners = new Set<() => void>()
  private state = IDLE
  private store: Pick<Store, 'load' | 'put'> | null = null
  private pending: StoredGame[] = []
  /** Evaluations of the game in work. They survive a pause, but not a change of its moves. */
  private found: PositionEval[] = []
  /** The game text `found` belongs to. */
  private foundFor: string | null = null
  private doneInCurrent = 0
  private controller: AbortController | null = null
  private timed = { ms: 0, positions: 0 }
  private engineFailures = 0
  /** The loop in work. A halted one may still be saving its last review. */
  private working: Promise<void> | null = null

  constructor(load: () => Promise<ReviewStored>, now: () => number = () => performance.now()) {
    this.load = load
    this.now = now
  }

  getState = (): QueueState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Replaces a finished run. Does nothing while another one is running or paused. */
  start(store: Pick<Store, 'load' | 'put'>, games: readonly StoredGame[], preset: ReviewDepth): void {
    if (!games.length || this.state.status === 'running' || this.state.status === 'paused') return
    this.store = store
    this.pending = [...games]
    this.leaveGame()
    this.timed = { ms: 0, positions: 0 }
    this.engineFailures = 0
    this.publish({ ...IDLE, status: 'running', preset, total: games.length })
    this.run()
  }

  pause(): void {
    if (this.state.status !== 'running') return
    this.halt()
    this.publish({ status: 'paused', waiting: false })
  }

  resume(): void {
    if (this.state.status !== 'paused') return
    this.engineFailures = 0
    this.publish({ status: 'running', problem: null })
    this.run()
  }

  /** Stops for good and forgets the games that are left. Finished reviews stay saved. */
  cancel(): void {
    this.halt()
    this.pending = []
    this.leaveGame()
    this.store = null
    if (this.state.status !== 'idle') this.publish(IDLE)
  }

  private leaveGame(): void {
    this.found = []
    this.foundFor = null
    this.doneInCurrent = 0
  }

  /** One loop at a time: a new one waits until a halted one has saved what it was saving. */
  private run(): void {
    const next = () => (this.state.status === 'running' ? this.work() : undefined)
    const task: Promise<void> = (this.working ? this.working.then(next) : this.work()).finally(() => {
      if (this.working === task) this.working = null
    })
    this.working = task
  }

  private halt(): void {
    this.controller?.abort()
    this.controller = null
  }

  private async work(): Promise<void> {
    const controller = new AbortController()
    this.controller = controller
    const { signal } = controller
    const store = this.store!
    const { preset } = this.state
    const { pending } = this
    while (pending.length) {
      const listed = pending[0]!
      const label = gameLabel(listed)
      this.publish({ current: { gameId: listed.id, label, progress: this.doneInCurrent / (listed.plies + 1) }, remainingMs: this.estimate() })
      try {
        const review = await this.reviewNext(store, listed, preset, signal)
        // Cancelled, or nothing was saved before the pause.
        if (this.pending !== pending || (signal.aborted && !review)) return
        this.engineFailures = 0
        this.publish(review ? { saved: this.state.saved + 1 } : { skipped: this.state.skipped + 1 })
      } catch (error) {
        if (signal.aborted) return
        this.publish({ failures: [...this.state.failures, { gameId: listed.id, label, message: errorMessage(error, 'The review could not be finished.') }] })
        this.engineFailures = error instanceof Error && error.name === 'EngineError' ? this.engineFailures + 1 : 0
      }
      pending.shift()
      this.leaveGame()
      // Paused while the review was being saved. The next loop goes on from here.
      if (signal.aborted && pending.length) return this.publish({ current: null })
      if (this.engineFailures >= MAX_ENGINE_FAILURES && this.pending.length) {
        this.controller = null
        return this.publish({ status: 'paused', current: null, waiting: false, problem: 'Stockfish failed several times in a row, so the reviews were paused. Reload the page if this happens again.' })
      }
    }
    this.controller = null
    this.publish({ status: 'finished', current: null, waiting: false, remainingMs: null })
  }

  /** Null when the game no longer needs a review. */
  private async reviewNext(store: Pick<Store, 'load' | 'put'>, listed: StoredGame, preset: ReviewDepth, signal: AbortSignal): Promise<StoredReview | null> {
    // The library may have changed since the queue was filled, here or in another tab.
    const wanted = async () => {
      const [games, reviews] = await Promise.all([store.load('games'), store.load('reviews')])
      const game = games.find((item) => item.id === listed.id)
      return game && needsReview(game, reviews.find((item) => item.gameId === game.id), preset) ? game : null
    }
    let game = await wanted()
    while (game && !signal.aborted) {
      // The moves may have been edited during a pause. Evaluations of other moves are worthless then.
      if (this.foundFor !== game.pgn) {
        this.leaveGame()
        this.foundFor = game.pgn
      }
      const review = await (await this.load())(game, preset, { by: 'queue', signal, found: this.found, ...this.clock(signal) })
      if (signal.aborted) return null
      const latest = await wanted()
      if (!latest || signal.aborted) return null
      if (latest.pgn === game.pgn) {
        await store.put('reviews', review)
        return review
      }
      game = latest
    }
    return null
  }

  /** Times only what the engines did for this queue: no pauses, and no waiting for other reviews. */
  private clock(signal: AbortSignal): Pick<RunOptions, 'onProgress' | 'onWait'> {
    let mark = this.now()
    let last: number | null = null
    return {
      onWait: (waiting) => {
        if (signal.aborted) return
        last = null
        if (this.state.waiting !== waiting) this.publish({ waiting })
      },
      onProgress: (done, total) => {
        if (signal.aborted) return
        if (last !== null && done > last) {
          this.timed.ms += this.now() - mark
          this.timed.positions += done - last
        }
        mark = this.now()
        last = done
        this.doneInCurrent = done
        this.publish({ current: { ...this.state.current!, progress: done / total }, remainingMs: this.estimate() })
      },
    }
  }

  private estimate(): number | null {
    const { ms, positions } = this.timed
    if (positions < MIN_TIMED_POSITIONS) return null
    const left = this.pending.reduce((sum, game) => sum + game.plies + 1, 0) - this.doneInCurrent
    return (Math.max(0, left) * ms) / positions
  }

  private publish(change: Partial<QueueState>): void {
    this.state = { ...this.state, ...change }
    for (const listener of this.listeners) listener()
  }
}
