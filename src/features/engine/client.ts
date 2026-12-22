import { Chess } from 'chess.js'
import type { EngineLine } from '@/types'
import { sideToMove } from '@/features/chess/position'
import { parseUci } from './uci'

/** The part of Worker that the client uses, so tests can run a real engine in Node. */
export interface EngineTransport {
  postMessage(message: string): void
  terminate(): void
  onmessage: ((event: { data: unknown }) => void) | null
  onerror: ((event: { message?: string }) => void) | null
}

export interface SearchRequest {
  /** The position to search. */
  fen: string
  /**
   * How the game reached `fen`, as a start and UCI moves. Only needed when positions
   * have been repeated: without it the engine cannot see a coming threefold repetition.
   */
  history?: { fen: string; moves: readonly string[] }
  depth?: number
  moveTimeMs?: number
  lines?: number
  hash?: number
  /** Clears the hash table. Needed for reproducible reviews. */
  newGame?: boolean
  /** Weakens the engine for play. Omit for full strength. */
  strength?: { skill: number } | { elo: number }
}

export interface SearchUpdate {
  lines: EngineLine[]
  depth: number
  nodes: number
  nps: number
}

export interface SearchResult extends SearchUpdate {
  bestMove: string | null
  /**
   * Depth from which the engine kept the same first choice until the end. A high
   * number means the move was hard to find.
   */
  settledDepth: number
}

export class SearchCancelled extends Error {
  override name = 'SearchCancelled'
  constructor() {
    super('The search was cancelled.')
  }
}

export class EngineError extends Error {
  override name = 'EngineError'
}

interface Job {
  request: SearchRequest
  onUpdate?: (update: SearchUpdate) => void
  resolve: (result: SearchResult) => void
  reject: (error: Error) => void
  cancelled: boolean
  /** Lines of the newest iteration that is complete for every rank. */
  lines: EngineLine[]
  /** Lines of the iteration in progress. */
  incoming: Map<number, EngineLine>
  /** Ranks the engine will report: fewer than asked for when there are few legal moves. */
  ranks: number
  firstChoice: string | null
  settledDepth: number
  nodes: number
  nps: number
  /** Stops listening to the abort signal. A review uses one signal for hundreds of searches. */
  release: () => void
}

export interface EngineTimeouts {
  startMs?: number
  /**
   * A search without any output for this long has failed. A worker can die without an error
   * event, and nothing else would ever end the search. Stockfish reports every few seconds.
   */
  silenceMs?: number
}

/** The silence is counted in steps, so that a computer waking from sleep does not fail a search. */
const SILENCE_STEPS = 12
/** An engine told to stop answers at once, so it gets fewer steps. */
const STOP_STEPS = 3

/**
 * Speaks UCI to one engine. Only one search runs at a time: a new request cancels
 * the current one, waits for its "bestmove", and then starts. Without that wait the
 * engine would attribute late output to the wrong position.
 */
export class EngineClient {
  name = 'Stockfish'
  /** Called when the engine has stopped and nothing is waiting. */
  onIdle: (() => void) | null = null
  private transport: EngineTransport
  private ready: Promise<void>
  private settleReady!: { resolve: () => void; reject: (error: Error) => void }
  private running: Job | null = null
  private queued: Job | null = null
  private options = new Map<string, string>()
  private dead: Error | null = null
  private initTimer: ReturnType<typeof setTimeout>
  private watch: ReturnType<typeof setInterval> | null = null
  private quietSteps = 0
  private silenceMs: number

  constructor(transport: EngineTransport, { startMs = 60_000, silenceMs = 180_000 }: EngineTimeouts = {}) {
    this.transport = transport
    this.silenceMs = silenceMs
    this.ready = new Promise((resolve, reject) => {
      this.settleReady = { resolve, reject }
    })
    this.ready.catch(() => {})
    this.initTimer = setTimeout(() => this.fail(new EngineError('Stockfish took too long to start.')), startMs)
    transport.onmessage = (event) => {
      if (typeof event.data !== 'string') return
      for (const line of event.data.split('\n')) if (line.trim()) this.receive(line.trim())
    }
    transport.onerror = (event) => this.fail(new EngineError(event.message || 'Stockfish could not be loaded.'))
    this.send('uci')
  }

  get alive(): boolean {
    return this.dead === null
  }

  get busy(): boolean {
    return this.running !== null || this.queued !== null
  }

  whenReady(): Promise<void> {
    return this.ready
  }

  search(request: SearchRequest, onUpdate?: (update: SearchUpdate) => void, signal?: AbortSignal): Promise<SearchResult> {
    if (this.dead) return Promise.reject(this.dead)
    if (signal?.aborted) return Promise.reject(new SearchCancelled())
    return new Promise((resolve, reject) => {
      const job: Job = {
        request,
        onUpdate,
        resolve,
        reject,
        cancelled: false,
        lines: [],
        incoming: new Map(),
        ranks: 1,
        firstChoice: null,
        settledDepth: 0,
        nodes: 0,
        nps: 0,
        release: () => signal?.removeEventListener('abort', abort),
      }
      const abort = () => this.cancel(job)
      signal?.addEventListener('abort', abort, { once: true })
      if (this.queued) this.cancel(this.queued)
      if (this.running) this.cancel(this.running)
      this.queued = job
      this.ready.then(() => this.next()).catch(() => {})
    })
  }

  dispose(): void {
    this.fail(new SearchCancelled())
  }

  private cancel(job: Job): void {
    if (job.cancelled) return
    job.cancelled = true
    job.release()
    job.reject(new SearchCancelled())
    if (this.queued === job) this.queued = null
    if (this.running !== job) return
    this.quietSteps = 0
    this.send('stop')
  }

  private next(): void {
    if (this.running || !this.queued || this.dead) return
    const job = this.queued
    this.queued = null
    this.running = job
    this.quietSteps = 0
    this.watch ??= setInterval(() => this.checkSilence(), this.silenceMs / SILENCE_STEPS)
    const { request } = job
    const strength = request.strength
    this.option('MultiPV', request.lines ?? 1)
    this.option('Hash', request.hash ?? 16)
    this.option('UCI_LimitStrength', strength && 'elo' in strength ? 'true' : 'false')
    if (strength && 'elo' in strength) this.option('UCI_Elo', strength.elo)
    this.option('Skill Level', strength && 'skill' in strength ? strength.skill : 20)
    if (request.newGame) this.send('ucinewgame')
    job.ranks = Math.min(request.lines ?? 1, legalMoveCount(request.fen))
    const { history } = request
    this.send(history?.moves.length ? `position fen ${history.fen} moves ${history.moves.join(' ')}` : `position fen ${request.fen}`)
    const limits = [request.depth ? `depth ${request.depth}` : '', request.moveTimeMs ? `movetime ${request.moveTimeMs}` : ''].filter(Boolean)
    this.send(`go ${limits.length ? limits.join(' ') : 'depth 16'}`)
  }

  private option(name: string, value: string | number): void {
    const text = String(value)
    if (this.options.get(name) === text) return
    this.options.set(name, text)
    this.send(`setoption name ${name} value ${text}`)
  }

  private checkSilence(): void {
    this.quietSteps += 1
    if (this.running && this.quietSteps >= (this.running.cancelled ? STOP_STEPS : SILENCE_STEPS)) this.fail(new EngineError('Stockfish stopped responding.'))
  }

  private unwatch(): void {
    if (this.watch) clearInterval(this.watch)
    this.watch = null
  }

  private receive(line: string): void {
    const job = this.running
    this.quietSteps = 0
    const message = parseUci(line, job ? sideToMove(job.request.fen) : 'w')
    switch (message.type) {
      case 'id':
        this.name = message.name
        break
      case 'uciok':
        this.send('isready')
        break
      case 'readyok':
        clearTimeout(this.initTimer)
        this.settleReady.resolve()
        break
      case 'info': {
        if (!job || job.cancelled) break
        const { line: found, nodes, nps } = message.info
        if (job.incoming.get(1)?.depth !== found.depth && found.rank === 1) job.incoming.clear()
        job.incoming.set(found.rank, found)
        job.nodes = nodes
        job.nps = nps
        if (found.rank === 1 && found.pv[0] !== job.firstChoice) {
          job.firstChoice = found.pv[0] ?? null
          job.settledDepth = found.depth
        }
        // Lines of different depths must not be compared, so only whole iterations are reported.
        const iteration = [...job.incoming.values()]
        if (iteration.length < job.ranks || iteration.some((item) => item.depth !== found.depth)) break
        job.lines = iteration.sort((a, b) => a.rank - b.rank)
        job.onUpdate?.(snapshot(job))
        break
      }
      case 'bestmove': {
        if (!job) break
        this.running = null
        job.release()
        // A very short search can end before its first whole iteration.
        if (!job.lines.length) job.lines = [...job.incoming.values()].sort((a, b) => a.rank - b.rank)
        if (!job.cancelled) job.resolve({ ...snapshot(job), bestMove: message.move, settledDepth: job.settledDepth })
        this.next()
        if (this.busy) break
        this.unwatch()
        this.onIdle?.()
        break
      }
      case 'other':
        break
    }
  }

  private send(command: string): void {
    if (!this.dead) this.transport.postMessage(command)
  }

  private fail(error: Error): void {
    if (this.dead) return
    this.dead = error
    clearTimeout(this.initTimer)
    this.unwatch()
    this.transport.terminate()
    this.settleReady.reject(error)
    for (const job of [this.running, this.queued]) {
      if (!job || job.cancelled) continue
      job.release()
      job.reject(error)
    }
    this.running = null
    this.queued = null
  }
}

function snapshot(job: Job): SearchUpdate {
  return { lines: job.lines, depth: job.lines[0]?.depth ?? 0, nodes: job.nodes, nps: job.nps }
}

function legalMoveCount(fen: string): number {
  try {
    return Math.max(1, new Chess(fen).moves().length)
  } catch {
    return 1
  }
}
