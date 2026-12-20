import { isClaimable, lineToSan, positionStatus } from '@/features/chess/position'
import { SearchCancelled, type SearchRequest, type SearchResult, type SearchUpdate } from '@/features/engine/client'
import { identify, type PathStep, type PositionIdentity } from '@/features/engine/identity'
import type { EngineLine, MoveClass, MoveJudgement, Score } from '@/types'
import { errorMessage } from '@/utils'
import { answers, PositionCache, type CachedPosition, type Tier } from './cache'
import { describeMove, explainMove, type Commentary } from './commentary'
import { ANALYSIS_CONFIG, type AnalysisConfig } from './config'
import { finalEval, judgeMove, type PositionEval } from './judge'

export type AnalysisStatus =
  /** The engine is switched off. Cached and reviewed results are still shown. */
  | 'off'
  /** No reliable evaluation of this position yet. */
  | 'searching'
  /** The evaluation is reliable and still getting deeper, or the move is still being judged. */
  | 'refining'
  | 'complete'
  /** Checkmate, stalemate or another final result. */
  | 'ended'
  | 'error'

/** Everything the interface needs to know about the position on the board and the move that led to it. */
export interface AnalysisState {
  positionId: string
  fen: string
  status: AnalysisStatus
  error: string | null
  /** Reliable evaluation of this position, White's point of view. Null until there is one. */
  evaluation: Score | null
  /** Evaluation before the last move. */
  previousEvaluation: Score | null
  /** What the evaluation bar draws: the last reliable evaluation until the next one is ready. */
  bar: { score: Score | null; pending: boolean }
  /** Best move in this position, from the reliable evaluation. */
  bestMove: { uci: string; san: string } | null
  /** The engine's continuation from this position, in SAN. */
  principalVariation: string[]
  /** Depth of the lines below. */
  depth: number
  nps: number
  /** Engine lines while they are searched. They change often: draw them, but do not judge by them. */
  lines: readonly EngineLine[]
  /** The move that led here: its class, centipawn and expected-score loss, and the better move. */
  move: MoveJudgement | null
  commentary: Commentary | null
  /** Grows whenever `classOf` learns or corrects a class. */
  revision: number
}

export interface AnalysisTarget {
  /** Every position from the start of the game to the board. */
  path: readonly PathStep[]
  /** Changes when an unrelated game is opened, so that the bar does not carry over its evaluation. */
  game: number
  /** A saved review of the last move. It is used instead of judging the move again. */
  review?: MoveJudgement | null
  /** A saved evaluation of this position. */
  known?: Score | null
  inBook?: ((fen: string) => boolean) | null
}

export interface AnalysisOptions {
  enabled: boolean
  depth: number
  /** Time limit per position, 0 for none. */
  seconds: number
  lines: number
  hash: number
  /** Overrides the judging depth, for slow devices. */
  judgeDepth?: number
}

export type Search = (request: SearchRequest, onUpdate?: (update: SearchUpdate) => void, signal?: AbortSignal) => Promise<SearchResult>

/** Stepping quickly through a game must not start a search for every position on the way. */
const QUICK_STEP_MS = 250
const SETTLE_MS = 140
/** Engine output can arrive hundreds of times a second. */
const PAINT_MS = 120

const EMPTY: AnalysisState = {
  positionId: '', fen: '', status: 'off', error: null, evaluation: null, previousEvaluation: null, bar: { score: null, pending: false },
  bestMove: null, principalVariation: [], depth: 0, nps: 0, lines: [], move: null, commentary: null, revision: 0,
}

interface Place extends PositionIdentity {
  final: PositionEval | null
}

/**
 * The single source of truth for live analysis.
 *
 * `update` says what is on the board. The session then searches what is missing, one
 * search at a time, and publishes a new immutable state whenever something changes:
 *
 * 1. this position at the judging depth (moves the bar),
 * 2. the position before the move at the same depth (classifies the move),
 * 3. both again at the depth the user chose (confirms or corrects the class once).
 *
 * Results are filed under the position they were searched for, and a run that is no longer
 * current is aborted and cannot publish. Late engine output is therefore harmless.
 */
export class AnalysisSession {
  private search: Search
  private cache: PositionCache
  private config: AnalysisConfig
  private now: () => number
  private listeners = new Set<() => void>()
  private state = EMPTY
  private target: AnalysisTarget | null = null
  private options: AnalysisOptions | null = null
  private key = ''
  private controller: AbortController | null = null
  private places: { current: Place; before: Place | null; opponent: Place | null } | null = null
  private error: string | null = null
  private running = false
  private nps = 0
  private held: Score | null = null
  private lastStep = -Infinity
  private lastBarChange = -Infinity
  private paintTimer: ReturnType<typeof setTimeout> | null = null
  private explained: { key: string; move: MoveJudgement; commentary: Commentary; needsOpponent: boolean } | null = null
  private variation: { from: PositionEval; sans: string[] } | null = null

  constructor(search: Search, options: { cache?: PositionCache; config?: AnalysisConfig; now?: () => number } = {}) {
    this.search = search
    this.config = options.config ?? ANALYSIS_CONFIG
    this.cache = options.cache ?? new PositionCache(this.config.live.cacheSize)
    this.now = options.now ?? (() => performance.now())
  }

  getState = (): AnalysisState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Call whenever the board or the settings change. Repeating a call changes nothing. */
  update(target: AnalysisTarget, options: AnalysisOptions): void {
    const { path } = target
    const places = {
      current: this.place(path),
      before: path.length > 1 ? this.place(path.slice(0, -1)) : null,
      opponent: path.length > 2 ? this.place(path.slice(0, -2)) : null,
    }
    if (this.target && this.target.game !== target.game) this.held = null
    this.target = target
    this.places = places
    const last = path[path.length - 1]!
    const { enabled, depth, seconds, lines, hash, judgeDepth } = options
    const key = JSON.stringify([places.current.id, places.before?.id, places.opponent?.id, last.uci, target.game, Boolean(target.review), enabled, depth, seconds, lines, hash, judgeDepth])
    this.options = options
    if (key === this.key) return this.publish()
    this.key = key
    this.start()
  }

  /** Class of the last move of `path`, if live analysis has judged it. For marks in a move list. */
  classOf(path: readonly PathStep[]): MoveClass | undefined {
    return path.length > 1 ? this.classes.get(moveKey(path)) : undefined
  }

  /** Tries again after an engine error. */
  retry(): void {
    if (this.target) this.start()
  }

  /** Stops searching. The next `update` starts again, even for the same position. */
  stop(): void {
    this.controller?.abort()
    this.controller = null
    this.key = ''
    this.running = false
    if (this.paintTimer) clearTimeout(this.paintTimer)
    this.paintTimer = null
  }

  private place(path: readonly PathStep[]): Place {
    const status = positionStatus(path.map((step) => step.fen))
    // A draw that must be claimed does not stop the analysis: many games went on from there.
    return { ...identify(path), final: status.over && !isClaimable(status) ? finalEval(status) : null }
  }

  private start(): void {
    this.controller?.abort()
    const controller = new AbortController()
    this.controller = controller
    this.error = null
    this.nps = 0
    const quick = this.now() - this.lastStep < QUICK_STEP_MS
    this.lastStep = this.now()
    this.running = Boolean(this.options!.enabled && this.missing().length)
    this.publish()
    if (!this.running) return
    const timer = setTimeout(() => void this.run(controller), quick ? SETTLE_MS : 0)
    controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
  }

  /** Searches still needed for the current target, in order. */
  private missing(): { place: Place; tier: Tier }[] {
    const { current, before, opponent } = this.places!
    const judging = before && !this.target!.review ? before : null
    const list: { place: Place; tier: Tier }[] = [{ place: current, tier: 'judge' }]
    if (judging) list.push({ place: judging, tier: 'judge' })
    if (judging && opponent && this.judged()?.needsOpponent) list.push({ place: opponent, tier: 'judge' })
    list.push({ place: current, tier: 'full' })
    if (judging) list.push({ place: judging, tier: 'full' })
    return list.filter(({ place, tier }) => !place.final && !answers(this.cache.get(place.id)?.[tier], this.want(place, tier)))
  }

  private want(place: Place, tier: Tier) {
    const { depth, seconds, lines, judgeDepth = this.config.live.judgeDepth } = this.options!
    const { stableDepth, minLines } = this.config.live
    const shown = place === this.places!.current
    return {
      // A low depth setting saves time on long searches, but classes need a minimum to mean anything.
      depth: tier === 'judge' ? Math.min(judgeDepth, Math.max(stableDepth, depth)) : depth,
      seconds,
      lines: shown ? Math.max(minLines, lines) : minLines,
    }
  }

  private async run(controller: AbortController): Promise<void> {
    const { signal } = controller
    try {
      for (let next = this.missing()[0]; next; next = this.missing()[0]) {
        await this.evaluate(next.place, next.tier, signal)
        if (signal.aborted) return
        this.publish()
      }
      this.running = false
    } catch (reason) {
      if (signal.aborted) return
      this.running = false
      // Another part of the app took the engine. That is not a fault, and the cache keeps what was found.
      if (!(reason instanceof SearchCancelled)) this.error = errorMessage(reason, 'The engine stopped unexpectedly.')
    }
    this.publish()
  }

  private async evaluate(place: Place, tier: Tier, signal: AbortSignal): Promise<void> {
    const want = this.want(place, tier)
    const entry = this.cache.open(place.id)
    // The depth setting can be as low as the judging depth. One search then serves both.
    const other = tier === 'full' ? entry.judge : undefined
    if (answers(other, want)) {
      entry.full = other
      return
    }
    const lines = Math.max(want.lines, this.config.live.minLines, this.options!.lines)
    const spent = tier === 'full' && want.seconds ? (entry.judge?.elapsedMs ?? 0) : 0
    const limit = want.seconds ? Math.max(100, want.seconds * 1000 - spent) : undefined
    const started = this.now()
    const current = place === this.places!.current
    const request: SearchRequest = {
      fen: place.fen,
      history: place.history,
      depth: want.depth,
      moveTimeMs: limit,
      lines,
      hash: this.options!.hash,
      // An empty hash table makes the judging search independent of what was looked at before.
      newGame: tier === 'judge',
    }
    const onUpdate = (update: SearchUpdate) => {
      const found = toEval(update, entry)
      if (signal.aborted || !found) return
      if (found.depth >= (entry.deepest?.depth ?? 0)) entry.deepest = found
      if (!current) return
      this.nps = update.nps
      this.settle(entry, found, false)
      this.paintTimer ??= setTimeout(() => {
        this.paintTimer = null
        if (this.controller && !this.controller.signal.aborted) this.publish()
      }, PAINT_MS)
    }
    const result = await this.search(request, onUpdate, signal)
    const found = toEval(result, entry)
    if (!found) throw new Error('Stockfish gave no evaluation for this position.')
    const finished = {
      ...found,
      settledDepth: tier === 'judge' ? result.settledDepth : (entry.judge?.settledDepth ?? result.settledDepth),
      requested: want.depth,
      seconds: want.seconds,
      elapsedMs: spent + this.now() - started,
      lineCount: lines,
    }
    entry[tier] = finished
    // A deep search with few lines must not replace a judging result that took part in a class already.
    if (found.depth >= (entry.deepest?.depth ?? 0)) entry.deepest = found
    this.settle(entry, finished, true)
  }

  /** Decides whether an evaluation is reliable enough to show, and calm enough to move the bar. */
  private settle(entry: CachedPosition, found: PositionEval, finished: boolean): void {
    const shown = entry.stable
    if (shown) {
      if (found.depth < shown.depth || (!finished && (found.depth === shown.depth || this.now() - this.lastBarChange < this.config.live.barIntervalMs))) return
    } else if (!finished && found.depth < this.config.live.stableDepth) return
    entry.stable = found
    this.lastBarChange = this.now()
  }

  /** Judges the last move from the cache. Null while a search is missing. */
  private judged(): { key: string; move: MoveJudgement; commentary: Commentary; needsOpponent: boolean } | null {
    const { path, inBook } = this.target!
    const { current, before, opponent } = this.places!
    if (!before) return null
    const after = current.final ? null : this.cache.get(current.id)
    const prior = this.cache.get(before.id)
    const pick = (tier: Tier) => {
      const a = current.final ?? after?.[tier]
      const b = prior?.[tier]
      return a && b ? { before: b, after: a, tier } : null
    }
    const pair = pick('full') ?? pick('judge')
    if (!pair) return null
    const { minJudgeDepth } = this.config.live
    if (pair.before.depth < minJudgeDepth || (!current.final && pair.after.depth < minJudgeDepth)) return null

    const move = path[path.length - 1]!
    const previous = path.length > 2 ? path[path.length - 2] : undefined
    const isTheory = Boolean(inBook) && path.slice(1).every((step) => inBook!(step.fen))
    const opponentEval = opponent ? (this.cache.get(opponent.id)?.judge ?? null) : null
    const key = [before.id, move.uci, previous?.uci, isTheory, pair.tier, pair.before.depth, pair.after.depth, opponentEval ? opponent!.id : ''].join('/')
    if (this.explained?.key === key) return this.explained
    const { judgement, needsOpponent } = judgeMove(
      { fenBefore: path[path.length - 2]!.fen, move, previous, before: pair.before, after: pair.after, beforeOpponent: opponentEval?.score, isTheory },
      this.config,
    )
    this.explained = { key, move: judgement, commentary: explainMove(judgement), needsOpponent: needsOpponent && !opponentEval }
    return this.explained
  }

  private classes = new Map<string, MoveClass>()
  private revision = 0
  private review: { of: MoveJudgement; commentary: Commentary } | null = null
  private described: { of: string; commentary: Commentary } | null = null

  private publish(): void {
    const { current, before } = this.places!
    const { path, review, known } = this.target!
    const options = this.options!
    const entry = this.cache.get(current.id)
    const stable = current.final ?? entry?.stable ?? null
    const evaluation = stable?.score ?? known ?? null
    if (evaluation) this.held = evaluation
    const pending = !evaluation && this.running

    let move: MoveJudgement | null = null
    let commentary: Commentary | null = null
    if (review) {
      if (this.review?.of !== review) this.review = { of: review, commentary: explainMove(review) }
      move = review
      commentary = this.review.commentary
    } else if (before) {
      const judged = this.judged()
      const last = path[path.length - 1]!
      if (judged && !(judged.needsOpponent && this.running)) {
        move = judged.move
        const id = moveKey(path)
        if (this.classes.get(id) !== move.classification) {
          this.classes.set(id, move.classification)
          this.revision += 1
        }
        commentary = judged.commentary
      } else {
        const of = `${before.fen}/${last.uci}`
        if (this.described?.of !== of) this.described = { of, commentary: describeMove(before.fen, last) }
        commentary = this.described.commentary
      }
    }

    const lines = (entry?.deepest?.lines ?? []).slice(0, options.lines)
    const first = stable?.lines[0]
    if (stable && this.variation?.from !== stable) this.variation = { from: stable, sans: first ? lineToSan(current.fen, first.pv, 8) : [] }
    const sans = stable ? this.variation!.sans : []
    const status: AnalysisStatus = this.error
      ? 'error'
      : current.final && !this.running
        ? 'ended'
        : !options.enabled
          ? 'off'
          : !evaluation
            ? 'searching'
            : this.running
              ? 'refining'
              : 'complete'
    const previousEvaluation = move?.previousScore ?? (before ? (before.final ?? this.cache.get(before.id)?.stable)?.score : null) ?? null
    this.state = {
      positionId: current.id,
      fen: current.fen,
      status,
      error: this.error,
      evaluation,
      previousEvaluation,
      bar: { score: evaluation ?? (pending ? this.held : null), pending },
      bestMove: first?.pv[0] && sans[0] ? { uci: first.pv[0], san: sans[0] } : null,
      principalVariation: sans,
      depth: entry?.deepest?.depth ?? 0,
      nps: this.nps,
      lines,
      move,
      commentary,
      revision: this.revision,
    }
    for (const listener of this.listeners) listener()
  }
}

/** A move in its game. The move before it matters too: it decides recaptures and missed chances. */
const moveKey = (path: readonly PathStep[]) => `${identify(path.slice(0, -1)).id}/${path[path.length - 2]!.uci}/${path[path.length - 1]!.uci}`

function toEval(update: SearchUpdate, entry: CachedPosition): PositionEval | null {
  const first = update.lines[0]
  return first ? { score: first.score, lines: update.lines, depth: update.depth, settledDepth: entry.judge?.settledDepth ?? 0 } : null
}
