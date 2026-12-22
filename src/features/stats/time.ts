/**
 * Time management, read from the [%clk] comments of stored games. A game is parsed once into a
 * clock record for both sides; every statistic below works on those records.
 */
import { displayKind } from '@/features/analysis/display'
import { isSerious } from '@/features/analysis/method'
import { formatTimeControl, userResult } from '@/features/chess/library'
import { parsePgn } from '@/features/chess/pgn'
import { opposite, sideToMove } from '@/features/chess/position'
import { mainline } from '@/features/chess/tree'
import type { ReviewedMove, Side, StoredGame, StoredReview } from '@/types'
import { phaseOf, results, type Phase, type Results } from './aggregate'

export const TIME_RULES = {
  /** Games needed before a median or a score is shown. */
  minGames: 5,
  /** Reviewed choices needed before an error rate is shown. */
  minMoves: 20,
  /** Clocks may gain this many seconds from rounding and lag compensation without meaning anything. */
  tolerance: 2,
  /** Time trouble starts under this share of the starting time. */
  trouble: 0.1,
  /** Moves a time control is meant to last, as in the usual estimate of game length. */
  gameMoves: 40,
  /** A quick move takes at most this share of the average time available per move. */
  quick: 0.5,
  /** Whole-second clocks cannot tell faster moves apart. */
  quickFloor: 1,
  /** A long think takes at least this many times the average time available per move. */
  long: 3,
  /** The last move number shown on its own. Later moves share one group. */
  lastMove: 40,
} as const

export interface ControlStage {
  /** Own moves this stage lasts, or null when it covers the rest of the game. */
  moves: number | null
  seconds: number
  increment: number
}

/**
 * A PGN TimeControl tag: "300+3", "40/5400+30:1800+30", "40/7200". Null for tags without a playable
 * clock: "-", "?", hourglass, and correspondence, which is written as one move per so many seconds.
 */
export function parseControl(tag: string | undefined): ControlStage[] | null {
  if (!tag) return null
  const stages: ControlStage[] = []
  for (const part of tag.trim().split(':')) {
    const match = /^(?:(\d+)\/)?(\d+(?:\.\d+)?)(?:\+(\d+(?:\.\d+)?))?$/.exec(part)
    if (!match) return null
    const moves = match[1] === undefined ? null : Number(match[1])
    const seconds = Number(match[2])
    if (seconds <= 0 || (moves !== null && moves <= 1)) return null
    stages.push({ moves, seconds, increment: Number(match[3] ?? 0) })
  }
  return stages
}

/** One spelling per time control: Chess.com writes "600" where Lichess writes "600+0". Null without a playable clock. */
export function controlKey(tag: string | undefined): string | null {
  return parseControl(tag)?.map((stage) => `${stage.moves === null ? '' : `${stage.moves}/`}${stage.seconds}+${stage.increment}`).join(':') ?? null
}

export interface ClockMove {
  /** Half-moves from the start of the stored game, as in a review. */
  ply: number
  /** Move number on the score sheet. */
  move: number
  phase: Phase
  uci: string
  /** Seconds on the clock when the player began to think. */
  before: number | null
  /** Seconds on the clock after the move. */
  after: number | null
  /** Seconds used, or null when the clock comments do not settle it. */
  spent: number | null
}

export interface SideClock {
  /** Seconds at the start. Half of the time control after a Lichess berserk. */
  start: number
  increment: number
  berserk: boolean
  moves: ClockMove[]
}

/**
 * ok: at least one clock comment. none: no clock comments. control: no usable time control, which
 * includes correspondence. mismatch: the clocks cannot belong to the tag. unreadable: broken PGN.
 */
export type ClockStatus = 'ok' | 'none' | 'control' | 'mismatch' | 'unreadable'

export interface GameClocks {
  game: StoredGame
  status: ClockStatus
  /** The Termination tag, or null when the PGN has none. */
  termination: string | null
  sides: Record<Side, SideClock> | null
}

interface RawMove extends Omit<ClockMove, 'before' | 'spent'> {
  side: Side
}

function sideClock(all: readonly RawMove[], side: Side, stages: readonly ControlStage[], lichess: boolean): SideClock | null {
  const own = all.filter((move) => move.side === side)
  const first = stages[0]!
  const known = own.findIndex((move) => move.after !== null)
  // Annotators sometimes write "90+30" for minutes. Such clocks say nothing about the tag.
  if (known >= 0 && own[known]!.after! > first.seconds + first.increment * (known + 1) + TIME_RULES.tolerance) return null
  const berserk = lichess && known === 0 && Math.abs(own[0]!.after! - first.seconds / 2) <= 1
  let stage = 0
  let stageEnd = first.moves ?? Infinity
  // Whether the time of the next stage has not shown up on the clock yet.
  let owed = 0
  let owedSince = 0
  /** Moves that were short only if the added time was not on the clock yet. */
  let doubtful: { move: ClockMove; spent: number }[] = []
  let previous: number | null = null
  const moves = own.map((move, index): ClockMove => {
    const { side: _, ...rest } = move
    const before = previous
    const increment = berserk ? 0 : stages[stage]!.increment
    if (index + 1 === stageEnd) {
      stage = Math.min(stage + 1, stages.length - 1)
      stageEnd = stages[stage]!.moves === null ? Infinity : stageEnd + stages[stage]!.moves!
      owed += stages[stage]!.seconds
      owedSince = index
    }
    previous = move.after
    // The first move is only the starting point: Lichess does not run the clock for it.
    if (before === null || move.after === null) return { ...rest, before, spent: null }
    let spent = before - move.after + increment
    if (spent < -TIME_RULES.tolerance && owed) {
      spent += owed
      owed = 0
      // The added time shows up only now, which settles the moves before.
      for (const item of doubtful) item.move.spent = item.spent
      doubtful = []
    } else if (owed && index - owedSince <= 1 && spent + owed <= before) {
      // Either a short think, or one longer than the added time that is already on the clock.
      const open: ClockMove = { ...rest, before, spent: null }
      doubtful.push({ move: open, spent: Math.max(0, spent) })
      return open
    }
    // Still up by more than rounding: someone added time, so the time used is unknown.
    return { ...rest, before, spent: spent < -TIME_RULES.tolerance ? null : Math.max(0, spent) }
  })
  return { start: berserk ? first.seconds / 2 : first.seconds, increment: berserk ? 0 : first.increment, berserk, moves }
}

/** Both clocks from the moves and the time control. Null when there is no usable control or the clocks do not fit it. */
export function sideClocks(game: Pick<StoredGame, 'timeControl'>, moves: readonly RawMove[], lichess: boolean): Record<Side, SideClock> | null {
  const stages = parseControl(game.timeControl)
  if (!stages) return null
  const [w, b] = [sideClock(moves, 'w', stages, lichess), sideClock(moves, 'b', stages, lichess)]
  return w && b ? { w, b } : null
}

function read(game: StoredGame): GameClocks {
  const out = (status: ClockStatus, termination: string | null, sides: GameClocks['sides'] = null): GameClocks => ({ game, status, termination, sides })
  let tree
  try {
    tree = parsePgn(game.pgn)
  } catch {
    return out('unreadable', null)
  }
  const termination = tree.headers.Termination?.trim() || null
  const line = mainline(tree)
  const moves = line.slice(1).map((node, index): RawMove => {
    const { fen } = line[index]!
    const side = sideToMove(fen)
    const move = Number(fen.split(' ')[5]) || 1
    return { ply: index + 1, move, side, phase: phaseOf(fen, (move - 1) * 2 + (side === 'w' ? 1 : 2)), uci: node.uci, after: node.clock ?? null }
  })
  if (!parseControl(game.timeControl)) return out('control', termination)
  if (!moves.some((move) => move.after !== null)) return out('none', termination)
  const lichess = game.source === 'lichess' || /lichess\.org/i.test(`${tree.headers.Site ?? ''} ${tree.headers.Link ?? ''}`)
  const sides = sideClocks(game, moves, lichess)
  return sides ? out('ok', termination, sides) : out('mismatch', termination)
}

// Stored games are replaced, never changed in place, so the object itself identifies the version.
const cache = new WeakMap<StoredGame, GameClocks>()

/** The clocks of one game. Parsed once per stored game. */
export function gameClocks(game: StoredGame): GameClocks {
  const known = cache.get(game)
  if (known) return known
  const value = read(game)
  cache.set(game, value)
  return value
}

export const hasClocks = (game: StoredGame) => cache.has(game)

/** Reads many games, yielding in between so that a large library does not freeze the page. Null when aborted. */
export async function readClocks(games: readonly StoredGame[], signal: AbortSignal, onProgress?: (done: number) => void): Promise<GameClocks[] | null> {
  const out: GameClocks[] = []
  let since = performance.now()
  for (const game of games) {
    out.push(gameClocks(game))
    if (performance.now() - since > 12) {
      onProgress?.(out.length)
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (signal.aborted) return null
      since = performance.now()
    }
  }
  return out
}

/** The clock of the account owner, when this game has one. */
export function ownClock(clocks: GameClocks): SideClock | null {
  const side = clocks.game.userSide
  const own = side && clocks.sides ? clocks.sides[side] : null
  return own?.moves.some((move) => move.after !== null) ? own : null
}

/** Games with clock comments for the account owner. */
export const clocked = (list: readonly GameClocks[]) => list.filter((clocks) => ownClock(clocks) !== null)

export interface ControlOption {
  key: string
  label: string
  games: number
}

/** The exact time controls among games with clocks, the most played first. */
export function controlOptions(list: readonly GameClocks[]): ControlOption[] {
  const counts = new Map<string, number>()
  for (const { game } of clocked(list)) {
    const key = controlKey(game.timeControl)!
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts].map(([key, games]) => ({ key, label: formatTimeControl(key), games })).sort((a, b) => b.games - a.games || a.label.localeCompare(b.label, 'en', { numeric: true }))
}

/** Linear interpolation between the closest ranks. Null for an empty list. */
export function quantile(values: readonly number[], at: number): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const position = (sorted.length - 1) * at
  const low = Math.floor(position)
  return sorted[low]! + (sorted[Math.min(low + 1, sorted.length - 1)]! - sorted[low]!) * (position - low)
}

/** Seconds can only be pooled within one time control. Shares of the starting time can be pooled across them. */
export type TimeUnit = 'seconds' | 'share'
const inUnit = (spent: number, clock: SideClock, unit: TimeUnit) => (unit === 'seconds' ? spent : spent / clock.start)

export interface MoveTime {
  /** Move number, or lastMove + 1 for the group of every later move. */
  move: number
  games: number
  moves: number
  median: number | null
  low: number | null
  high: number | null
}

/** Median and middle half of the time used per move number. Too few games leave a gap. */
export function timeByMove(list: readonly GameClocks[], unit: TimeUnit): MoveTime[] {
  const last = TIME_RULES.lastMove + 1
  const values = Array.from({ length: last }, () => ({ spent: [] as number[], games: new Set<GameClocks>() }))
  for (const clocks of list) {
    const own = ownClock(clocks)
    for (const move of own?.moves ?? []) {
      if (move.spent === null) continue
      const row = values[Math.min(move.move, last) - 1]!
      row.spent.push(inUnit(move.spent, own!, unit))
      row.games.add(clocks)
    }
  }
  return values.map(({ spent, games }, index) => {
    const enough = games.size >= TIME_RULES.minGames
    const at = (share: number) => (enough ? quantile(spent, share) : null)
    return { move: index + 1, games: games.size, moves: spent.length, median: at(0.5), low: at(0.25), high: at(0.75) }
  })
}

export interface Checkpoint {
  move: number
  /** Games in which both players have a clock comment at this move. */
  games: number
  you: number | null
  opponent: number | null
}

/** Median share of the starting time left after moves 10, 20, 30 and 40, over the same games for both players. */
export function timeLeft(list: readonly GameClocks[], at: readonly number[] = [10, 20, 30, 40]): Checkpoint[] {
  return at.map((number) => {
    const you: number[] = []
    const opponent: number[] = []
    for (const clocks of list) {
      const own = ownClock(clocks)
      if (!own) continue
      const other = clocks.sides![opposite(clocks.game.userSide!)]
      const mine = own.moves.find((move) => move.move === number)?.after ?? null
      const theirs = other.moves.find((move) => move.move === number)?.after ?? null
      if (mine === null || theirs === null) continue
      you.push(mine / own.start)
      opponent.push(theirs / other.start)
    }
    const enough = you.length >= TIME_RULES.minGames
    return { move: number, games: you.length, you: enough ? quantile(you, 0.5) : null, opponent: enough ? quantile(opponent, 0.5) : null }
  })
}

export interface PhaseTime {
  phase: Phase
  moves: number
  games: number
  /** Median time per move, in the chosen unit. */
  median: number | null
  /** Share of all the time used that went into this phase. */
  share: number | null
}

export function timeByPhase(list: readonly GameClocks[], unit: TimeUnit): PhaseTime[] {
  const rows = (['opening', 'middlegame', 'endgame'] as const).map((phase) => ({ phase, spent: [] as number[], games: new Set<GameClocks>() }))
  for (const clocks of list) {
    const own = ownClock(clocks)
    for (const move of own?.moves ?? []) {
      if (move.spent === null) continue
      const row = rows.find((item) => item.phase === move.phase)!
      row.spent.push(inUnit(move.spent, own!, unit))
      row.games.add(clocks)
    }
  }
  const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)
  const total = sum(rows.map((row) => sum(row.spent)))
  return rows.map(({ phase, spent, games }) => {
    const enough = games.size >= TIME_RULES.minGames
    return { phase, moves: spent.length, games: games.size, median: enough ? quantile(spent, 0.5) : null, share: enough && total > 0 ? sum(spent) / total : null }
  })
}

/** Seconds that count as quick and as a long think for one time control. */
export function paceLimits(clock: Pick<SideClock, 'start' | 'increment'>, stageMoves: number = TIME_RULES.gameMoves): { quick: number; long: number } {
  const perMove = clock.start / stageMoves + clock.increment
  return { quick: Math.max(TIME_RULES.quickFloor, perMove * TIME_RULES.quick), long: Math.max(TIME_RULES.quickFloor * 2, perMove * TIME_RULES.long) }
}

export interface ErrorRow {
  /** Timed moves in this group. */
  moves: number
  /** Of those, reviewed moves with a real choice outside known theory. */
  judged: number
  errors: number
  /** Errors per judged move. */
  rate: number | null
}

const emptyRow = (): ErrorRow => ({ moves: 0, judged: 0, errors: 0, rate: null })
const withRate = <T extends ErrorRow>(row: T): T => ({ ...row, rate: row.judged >= TIME_RULES.minMoves ? row.errors / row.judged : null })

/** The review of a move, when it judged a real choice. Theory and only-legal moves are quick for other reasons. */
function choice(review: StoredReview | undefined, move: ClockMove): ReviewedMove | null {
  const judged = review?.moves[move.ply - 1]
  return judged && judged.uci === move.uci && judged.weight > 0 && !judged.isTheory ? judged : null
}

function count(row: ErrorRow, judged: ReviewedMove | null) {
  row.moves += 1
  if (!judged) return
  row.judged += 1
  if (isSerious(displayKind(judged))) row.errors += 1
}

export type Pace = 'quick' | 'normal' | 'long'

/** Mistakes, missed opportunities and blunders among quick moves, ordinary moves and long thinks. */
export function errorsByPace(list: readonly GameClocks[], reviews: Map<string, StoredReview>): (ErrorRow & { pace: Pace })[] {
  const rows = { quick: emptyRow(), normal: emptyRow(), long: emptyRow() }
  for (const clocks of list) {
    const own = ownClock(clocks)
    if (!own) continue
    const limits = paceLimits(own, parseControl(clocks.game.timeControl)?.[0]?.moves ?? undefined)
    for (const move of own.moves) {
      if (move.spent === null) continue
      const pace = move.spent <= limits.quick ? 'quick' : move.spent >= limits.long ? 'long' : 'normal'
      count(rows[pace], choice(reviews.get(clocks.game.id), move))
    }
  }
  return (['quick', 'normal', 'long'] as const).map((pace) => withRate({ pace, ...rows[pace] }))
}

export const TIME_BANDS = [
  { id: 'over50', label: 'Over 50%', has: (share: number) => share > 0.5 },
  { id: '25to50', label: '25 to 50%', has: (share: number) => share >= 0.25 && share <= 0.5 },
  { id: '10to25', label: '10 to 25%', has: (share: number) => share >= 0.1 && share < 0.25 },
  { id: 'under10', label: 'Under 10%', has: (share: number) => share < 0.1 },
] as const

/** The same errors by the share of the starting time left when the player began to think. */
export function errorsByTimeLeft(list: readonly GameClocks[], reviews: Map<string, StoredReview>): (ErrorRow & { id: string; label: string })[] {
  const rows = TIME_BANDS.map(({ id, label }) => ({ id, label, ...emptyRow() }))
  for (const clocks of list) {
    const own = ownClock(clocks)
    for (const move of own?.moves ?? []) {
      if (move.before === null) continue
      const share = move.before / own!.start
      count(rows[TIME_BANDS.findIndex((band) => band.has(share))]!, choice(reviews.get(clocks.game.id), move))
    }
  }
  return rows.map(withRate)
}

const ON_TIME = /time forfeit|\bon time\b|\bby timeout\b|time expired/i

/** How a finished game ended on the clock, from the account owner's view. Null when it did not, or no tag says so. */
export function timeForfeit(clocks: GameClocks): 'lost' | 'won' | 'drawn' | null {
  const result = userResult(clocks.game)
  if (!result || !clocks.termination || !ON_TIME.test(clocks.termination)) return null
  return result === 'loss' ? 'lost' : result === 'win' ? 'won' : 'drawn'
}

export interface Forfeits {
  /** Finished games whose PGN says how they ended. */
  tagged: number
  lost: number
  won: number
  drawn: number
}

export function forfeits(list: readonly GameClocks[]): Forfeits {
  const out: Forfeits = { tagged: 0, lost: 0, won: 0, drawn: 0 }
  for (const clocks of list) {
    if (!clocks.termination || !userResult(clocks.game)) continue
    out.tagged += 1
    const end = timeForfeit(clocks)
    if (end) out[end] += 1
  }
  return out
}

/** The owner's clock fell below a tenth of the start, or the game was lost on time. */
export function inTimeTrouble(clocks: GameClocks): boolean {
  const own = ownClock(clocks)
  if (!own) return false
  return timeForfeit(clocks) === 'lost' || own.moves.some((move) => move.after !== null && move.after < own.start * TIME_RULES.trouble)
}

export interface Trouble {
  /** Games with clocks. */
  games: number
  trouble: number
  share: number | null
  /** Finished games only. The score is null below the minimum number of games. */
  with: Results
  without: Results
}

const scored = (games: readonly StoredGame[]): Results => {
  const row = results(games)
  return row.games >= TIME_RULES.minGames ? row : { ...row, score: null }
}

export function timeTrouble(list: readonly GameClocks[]): Trouble {
  const all = clocked(list)
  const low = all.filter(inTimeTrouble)
  return {
    games: all.length,
    trouble: low.length,
    share: all.length >= TIME_RULES.minGames ? low.length / all.length : null,
    with: scored(low.map((clocks) => clocks.game)),
    without: scored(all.filter((clocks) => !low.includes(clocks)).map((clocks) => clocks.game)),
  }
}

export interface ControlRow extends ControlOption {
  /** Median seconds per move. */
  median: number | null
  left: Checkpoint
  trouble: Trouble
  forfeits: Forfeits
  results: Results
}

export function byControl(list: readonly GameClocks[]): ControlRow[] {
  const all = clocked(list)
  return controlOptions(all).map((option) => {
    const rows = all.filter((clocks) => controlKey(clocks.game.timeControl) === option.key)
    const spent = rows.flatMap((clocks) => ownClock(clocks)!.moves.flatMap((move) => (move.spent === null ? [] : [move.spent])))
    return {
      ...option,
      median: rows.length >= TIME_RULES.minGames ? quantile(spent, 0.5) : null,
      left: timeLeft(rows, [20])[0]!,
      trouble: timeTrouble(rows),
      forfeits: forfeits(rows),
      results: scored(rows.map((clocks) => clocks.game)),
    }
  })
}

export interface GameTime {
  start: number
  /** Total and median over the moves whose time is known. */
  used: number
  median: number
  timed: number
  longest: ClockMove
  /** Share of the starting time left at the last clock comment. */
  left: number
}

/** Time use of the account owner in one game. Null without clocks. */
export function gameTime(clocks: GameClocks): GameTime | null {
  const own = ownClock(clocks)
  const timed = own?.moves.filter((move) => move.spent !== null) ?? []
  if (!own || !timed.length) return null
  return {
    start: own.start,
    used: timed.reduce((sum, move) => sum + move.spent!, 0),
    median: quantile(timed.map((move) => move.spent!), 0.5)!,
    timed: timed.length,
    longest: timed.reduce((a, b) => (b.spent! > a.spent! ? b : a)),
    left: own.moves.findLast((move) => move.after !== null)!.after! / own.start,
  }
}
