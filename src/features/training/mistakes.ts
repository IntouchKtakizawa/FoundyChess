import { ANALYSIS_CONFIG } from '@/features/analysis/config'
import { displayKind } from '@/features/analysis/display'
import { isSerious, mateFor } from '@/features/analysis/method'
import { SUMMARY_RULES } from '@/features/analysis/summary'
import { expectedFor } from '@/features/engine/score'
import { BOX_DAYS } from '@/features/openings/repertoire'
import { openingFamily, phaseOf, reviewByGame, type Phase } from '@/features/stats/aggregate'
import { CLEAR } from '@/features/stats/reports'
import type { ReviewedMove, StoredGame, StoredReview, TrainingSession } from '@/types'
import { shortOfTime, timeBefore } from './clocks'

const DAY = 86_400_000

export type MistakeKind = 'missed-mate' | 'allowed-mate' | 'material' | 'chance' | 'lead'

export const MISTAKE_KINDS: Record<MistakeKind, { label: string; meaning: string }> = {
  'missed-mate': { label: 'Missed mates', meaning: 'A forced mate was on the board and the move let it go.' },
  'allowed-mate': { label: 'Allowed mates', meaning: 'The move gave the opponent a forced mate that was not there before.' },
  material: { label: 'Material left to take', meaning: `The move left ${SUMMARY_RULES.hanging} or more pawns of material, net, to be taken.` },
  chance: { label: 'Missed chances', meaning: 'The opponent had just gone wrong, and the move gave most of it back.' },
  lead: { label: 'Lost leads', meaning: `The move took a clearly better position, an expected score of ${CLEAR} or more, below that mark.` },
}
export const KIND_IDS = Object.keys(MISTAKE_KINDS) as MistakeKind[]

export interface MistakeExercise {
  id: string
  game: StoredGame
  move: ReviewedMove
  /** Evaluation before the mistake, used to judge other answers. */
  scoreBefore: ReviewedMove['score']
  /** What went wrong, as far as the review shows it. One move can be several kinds, or none. */
  kinds: MistakeKind[]
  phase: Phase
  /** Side and opening family, in the form Reports uses: "w|Italian Game". */
  opening: string | null
  /** Less than a tenth of the starting time was left. Null when the game has no usable clock times. */
  shortOfTime: boolean | null
}

export const openingKey = (game: StoredGame): string | null => (game.opening && game.userSide ? `${game.userSide}|${openingFamily(game.opening.name)}` : null)
export const openingLabel = (key: string) => `${key.slice(2)} (${key[0] === 'w' ? 'White' : 'Black'})`

function kindsOf(move: ReviewedMove, scoreBefore: ReviewedMove['score']): MistakeKind[] {
  const kinds: MistakeKind[] = []
  if (move.missedMateIn !== null) kinds.push('missed-mate')
  if ((mateFor(move.score, move.side) ?? 1) < 0 && (mateFor(scoreBefore, move.side) ?? 1) > 0) kinds.push('allowed-mate')
  // Reviews of method 1 did not store what was left to take.
  if ((move.offered ?? 0) >= SUMMARY_RULES.hanging) kinds.push('material')
  if (move.missedMateIn === null && (move.missedOpportunity || displayKind(move) === 'missed')) kinds.push('chance')
  if (expectedFor(scoreBefore, move.side) >= CLEAR && expectedFor(move.score, move.side) < CLEAR) kinds.push('lead')
  return kinds
}

/** The user's own serious errors, unsolved first, then newest games first. */
export function mistakeExercises(games: readonly StoredGame[], reviews: readonly StoredReview[], sessions: readonly TrainingSession[]): MistakeExercise[] {
  const byId = new Map(games.map((game) => [game.id, game]))
  const solved = new Set(sessions.filter((session) => session.kind === 'mistake' && session.success).map((session) => session.refId))
  const list: MistakeExercise[] = []
  for (const review of reviewByGame(reviews).values()) {
    const game = byId.get(review.gameId)
    if (!game?.userSide) continue
    const clock = timeBefore(game, review)
    review.moves.forEach((move, index) => {
      if (move.side !== game.userSide || !isSerious(move.classification) || !move.bestUci) return
      // After a missed mate in a won position nearly every move passes, which teaches nothing.
      if (move.classification === 'missed' && move.loss < ANALYSIS_CONFIG.missed.minLoss) return
      const scoreBefore = review.moves[index - 1]?.score ?? review.startScore
      list.push({
        id: `${game.id}:${move.ply}`,
        game,
        move,
        scoreBefore,
        kinds: kindsOf(move, scoreBefore),
        phase: phaseOf(move.fenBefore, move.ply),
        opening: openingKey(game),
        shortOfTime: shortOfTime(game, clock, move),
      })
    })
  }
  return list.sort((a, b) => Number(solved.has(a.id)) - Number(solved.has(b.id)) || b.game.playedAt - a.game.playedAt || a.move.ply - b.move.ply)
}

export interface MistakeFilter {
  kind: MistakeKind | null
  phase: Phase | null
  opening: string | null
  shortOfTime: boolean
}

export const NO_FILTER: MistakeFilter = { kind: null, phase: null, opening: null, shortOfTime: false }

export const matchesFilter = (item: MistakeExercise, filter: MistakeFilter) =>
  (!filter.kind || item.kinds.includes(filter.kind)) &&
  (!filter.phase || item.phase === filter.phase) &&
  (!filter.opening || item.opening === filter.opening) &&
  (!filter.shortOfTime || item.shortOfTime === true)

/** Reads the filter from an address. Anything unknown is ignored. */
export function readFilter(params: URLSearchParams): MistakeFilter {
  const kind = params.get('kind') as MistakeKind | null
  const phase = params.get('phase') as Phase | null
  return {
    kind: kind && KIND_IDS.includes(kind) ? kind : null,
    phase: phase && ['opening', 'middlegame', 'endgame'].includes(phase) ? phase : null,
    opening: params.get('opening') || null,
    shortOfTime: params.get('time') === 'low',
  }
}

export function mistakesLink(filter: Partial<MistakeFilter> = {}, at?: string): string {
  const params = new URLSearchParams({ section: 'mistakes' })
  if (filter.kind) params.set('kind', filter.kind)
  if (filter.phase) params.set('phase', filter.phase)
  if (filter.opening) params.set('opening', filter.opening)
  if (filter.shortOfTime) params.set('time', 'low')
  if (at) params.set('at', at)
  return `/training?${params}`
}

export interface Recall {
  box: number
  dueAt: number
}

/**
 * When each position tried before is due again, worked out from the saved answers with the same
 * steps as opening lines. A right answer ahead of time does not move a position further away.
 */
export function mistakeRecall(sessions: readonly TrainingSession[]): Map<string, Recall> {
  const recall = new Map<string, Recall>()
  for (const { refId, success, at } of sessions.filter((item) => item.kind === 'mistake').sort((a, b) => a.at - b.at)) {
    const known = recall.get(refId)
    if (success && known && at < known.dueAt) continue
    const box = success ? Math.min((known?.box ?? 0) + 1, BOX_DAYS.length - 1) : 0
    recall.set(refId, { box, dueAt: at + BOX_DAYS[box]! * DAY })
  }
  return recall
}

export interface MistakeQueue {
  /** Tried before and due again, the longest overdue first. */
  due: MistakeExercise[]
  /** Never tried, the newest games first. */
  fresh: MistakeExercise[]
  /** Known for now, the next one due first. */
  later: MistakeExercise[]
  /** When the first of `later` is due. */
  nextAt: number | null
}

export function mistakeQueue(list: readonly MistakeExercise[], sessions: readonly TrainingSession[], now: number = Date.now()): MistakeQueue {
  const recall = mistakeRecall(sessions)
  const dueAt = (item: MistakeExercise) => recall.get(item.id)!.dueAt
  const tried = list.filter((item) => recall.has(item.id)).sort((a, b) => dueAt(a) - dueAt(b))
  const later = tried.filter((item) => dueAt(item) > now)
  return { due: tried.filter((item) => dueAt(item) <= now), fresh: list.filter((item) => !recall.has(item.id)), later, nextAt: later[0] ? dueAt(later[0]) : null }
}
