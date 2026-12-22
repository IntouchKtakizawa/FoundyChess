/**
 * Turns the player's own data into a short, ranked training plan. Every item names what was found,
 * how often, where to see it, what to do about it in FoundyChess, and which number should move.
 * The same data always gives the same plan. Nothing is said without enough data behind it.
 */
import { moveLabel } from '@/features/analysis/commentary'
import { isSerious } from '@/features/analysis/method'
import { SUMMARY_RULES } from '@/features/analysis/summary'
import { expectedFor } from '@/features/engine/score'
import { opponentOf } from '@/features/games/view'
import { isDue } from '@/features/openings/repertoire'
import { byTheme, openingFamily, ownGames, PHASE_LABELS, phaseOf, reviewByGame, type Phase } from '@/features/stats/aggregate'
import { MINIMUM } from '@/features/stats/insights'
import { conversion } from '@/features/stats/reports'
import type { PuzzleAttempt, RepertoireLine, ReviewedMove, StoredGame, StoredReview, TrainingSession } from '@/types'
import { formatDate, plural } from '@/utils'
import { shortOfTime, timeBefore } from './clocks'
import { ENDGAMES } from './endgames'
import { matchesFilter, MISTAKE_KINDS, mistakeExercises, mistakeQueue, mistakesLink, NO_FILTER, openingKey, openingLabel, type MistakeExercise, type MistakeFilter, type MistakeKind } from './mistakes'

export const RECOMMEND = {
  limit: 5,
  examples: 3,
  /** Own reviewed games before anything is said about them. */
  reviewedGames: MINIMUM.reviewedGames,
  /** Positions of one kind, and the games they come from. */
  positions: 3,
  positionGames: 2,
  /** Findings that cost less than this per reviewed game are left out. */
  pointsPerGame: 0.01,
  /** Own moves in a phase, and moves made short of time, before their error rate is compared. */
  phaseMoves: MINIMUM.phaseMoves,
  lowTimeMoves: 20,
  clockGames: 3,
  /** The error rate must be this many times the rate it is compared with, and at least this high. */
  rateRatio: 1.3,
  rate: 0.04,
  /** Reviewed games in one opening, and the mean expected score after it that counts as worse. */
  openingGames: 4,
  openingScore: 0.42,
  /** Reviewed games that reached an endgame before a lesson is suggested. */
  endgameGames: 3,
  endgameMoves: 3,
  /**
   * Two findings are about the same moves when they share this much of the larger set; the lower one
   * is then dropped. A narrow finding inside a broad one stays, because it says more.
   */
  overlap: 0.7,
  /** Reviewed games that count as recent, and earlier ones needed to compare them with. */
  recentGames: 10,
  earlierGames: 10,
  puzzles: MINIMUM.totalAttempts,
  themePuzzles: MINIMUM.themeAttempts,
  themeGap: 0.15,
} as const

export interface TrainingData {
  games: readonly StoredGame[]
  reviews: readonly StoredReview[]
  attempts: readonly PuzzleAttempt[]
  lines: readonly RepertoireLine[]
  sessions: readonly TrainingSession[]
}

export interface PlanLink {
  label: string
  to: string
}

export interface Recommendation {
  id: string
  finding: string
  /** The counts behind the finding, with the sample. */
  evidence: string
  /** Up to three of the player's own positions or games. */
  examples: PlanLink[]
  /** Estimated expected-score points lost per reviewed game. Null when the data cannot say. */
  pointsPerGame: number | null
  why: string
  task: PlanLink & { detail: string }
  /** A second exercise on the same subject. */
  also?: PlanLink
  /** Which number should change, and where it stands now. */
  measure: string
}

export interface MissingData {
  id: 'reviews' | 'clocks' | 'puzzles'
  need: string
  reason: string
  have: number
  goal: number
  to: string
}

export interface TrainingPlan {
  items: Recommendation[]
  missing: MissingData[]
  /** Own reviewed games the plan was worked out from. */
  reviewed: number
}

type Candidate = Omit<Recommendation, 'why'> & {
  /** Ids of the positions behind it, to notice when two findings are the same moves. */
  positions: Set<string>
  /** `total` counts everything the moves lost, `excess` only what is above the player's rate elsewhere. */
  cost: 'total' | 'excess'
}

interface OwnMove {
  move: ReviewedMove
  phase: Phase
  short: boolean | null
}
interface OwnReview {
  game: StoredGame
  review: StoredReview
  moves: OwnMove[]
}

const FINDINGS: Record<MistakeKind, string> = {
  'missed-mate': 'You miss forced mates',
  'allowed-mate': 'You allow forced mates',
  material: 'You leave material to be taken',
  chance: 'You let the opponent off after a mistake',
  lead: 'You lose winning positions',
}
const PUZZLES: Partial<Record<MistakeKind, PlanLink>> = {
  'missed-mate': { label: 'Checkmate puzzles', to: '/puzzles?theme=mate' },
  'allowed-mate': { label: 'Defensive puzzles', to: '/puzzles?theme=defensiveMove' },
}

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
const percent = (value: number) => `${Math.round(value * 100)}%`
const against = (game: StoredGame) => `vs ${opponentOf(game)?.name ?? game.black}`

/** Error rate and mean loss of a set of moves. */
function tally(moves: readonly OwnMove[]) {
  const errors = moves.filter(({ move }) => isSerious(move.classification)).length
  return { moves: moves.length, errors, rate: moves.length ? errors / moves.length : 0, loss: moves.length ? mean(moves.map(({ move }) => move.loss)) : 0 }
}

export function trainingPlan(data: TrainingData, now: number = Date.now()): TrainingPlan {
  const own = ownGames(data.games)
  const reviews = reviewByGame(data.reviews)
  const played: OwnReview[] = own.flatMap((game) => {
    const review = reviews.get(game.id)
    if (!review?.moves.length) return []
    const clock = timeBefore(game, review)
    return [{ game, review, moves: review.moves.filter((move) => move.side === game.userSide).map((move) => ({ move, phase: phaseOf(move.fenBefore, move.ply), short: shortOfTime(game, clock, move) })) }]
  })
  const enough = played.length >= RECOMMEND.reviewedGames
  const measured = enough ? fromReviews(data, played, reviews, now) : []
  const kept: Candidate[] = []
  for (const item of measured.sort((a, b) => b.pointsPerGame! - a.pointsPerGame! || a.id.localeCompare(b.id))) {
    const repeated = kept.some((other) => {
      const larger = Math.max(item.positions.size, other.positions.size)
      return larger > 0 && [...item.positions].filter((id) => other.positions.has(id)).length / larger >= RECOMMEND.overlap
    })
    if (!repeated) kept.push(item)
  }
  const all = [...kept, ...unmeasured(data, played, kept.some((item) => item.id === 'phase-endgame'), now)].slice(0, RECOMMEND.limit)
  return {
    items: all.map(({ positions: _positions, cost, ...item }, index) => ({ ...item, why: reason(item.pointsPerGame, cost, index) })),
    missing: missingData(data, played),
    reviewed: played.length,
  }
}

function reason(points: number | null, cost: Candidate['cost'], index: number): string {
  if (points === null) return 'Listed after the findings from your games, because this data does not show what it costs in points.'
  const size = `about ${points.toFixed(2)} points per reviewed game`
  const what = cost === 'total' ? `These moves gave away ${size}` : `This cost ${size} more than your rate elsewhere`
  return `${what}${index === 0 ? ', the most of the findings here' : ''}. An engine-based estimate.`
}

/** How often something happened, per ten reviewed games, and lately against before. */
function frequency(games: readonly OwnReview[], perGame: Map<string, number>): string {
  const count = (list: readonly OwnReview[]) => list.reduce((sum, { game }) => sum + (perGame.get(game.id) ?? 0), 0)
  const perTen = (list: readonly OwnReview[]) => ((count(list) / list.length) * 10).toFixed(1)
  // ownGames sorts by date. Undated games cannot be called recent or earlier.
  const dated = games.filter(({ game }) => game.playedAt !== 0)
  if (dated.length < RECOMMEND.recentGames + RECOMMEND.earlierGames) return `Per 10 reviewed games, now ${perTen(games)}.`
  const recent = dated.slice(-RECOMMEND.recentGames)
  return `Per 10 reviewed games: ${count(recent)} in the latest 10, ${perTen(dated.slice(0, -RECOMMEND.recentGames))} before.`
}

function fromReviews(data: TrainingData, played: OwnReview[], reviews: Map<string, StoredReview>, now: number): Candidate[] {
  const exercises = mistakeExercises(data.games, data.reviews, data.sessions)
  const total = played.length
  const sample = plural(total, 'reviewed game')
  const out: Candidate[] = []

  /** The parts every finding about a set of mistakes shares. */
  const fromMistakes = (filter: Partial<MistakeFilter>, puzzles?: PlanLink) => {
    const list = exercises.filter((item) => matchesFilter(item, { ...NO_FILTER, ...filter }))
    const perGame = new Map<string, number>()
    for (const { game } of list) perGame.set(game.id, (perGame.get(game.id) ?? 0) + 1)
    const costly = [...list].sort((a, b) => b.move.loss - a.move.loss || a.id.localeCompare(b.id))
    const { due, fresh } = mistakeQueue(list, data.sessions, now)
    const waiting = due.length + fresh.length
    const task = waiting
      ? { label: 'Redo these positions', to: mistakesLink(filter), detail: waiting === list.length ? plural(list.length, 'position') : `${waiting} of ${plural(list.length, 'position')} due` }
      : puzzles
        ? { ...puzzles, detail: 'All of these positions are solved and none is due' }
        : costly[0] && { label: 'Replay the costliest game', to: gameLink(costly[0].game), detail: `${against(costly[0].game)}, ${formatDate(costly[0].game.playedAt)}` }
    return {
      list,
      perGame,
      task,
      positions: new Set(list.map((item) => item.id)),
      examples: costly.slice(0, RECOMMEND.examples).map((item) => example(item, filter)),
      ...(puzzles && waiting ? { also: puzzles } : {}),
    }
  }
  const add = (item: Candidate) => {
    if (item.pointsPerGame! >= RECOMMEND.pointsPerGame) out.push(item)
  }

  for (const kind of Object.keys(FINDINGS) as MistakeKind[]) {
    const { list, perGame, task, ...rest } = fromMistakes({ kind }, PUZZLES[kind])
    if (!task || list.length < RECOMMEND.positions || perGame.size < RECOMMEND.positionGames) continue
    let evidence = `${plural(list.length, 'position')} in ${perGame.size} of ${sample}. ${MISTAKE_KINDS[kind].meaning}`
    if (kind === 'material') {
      const known = played.filter(({ review }) => review.moves.some((move) => move.offered !== undefined)).length
      if (known < total) evidence += ` Older analyses do not record this; ${known} of the ${total} do.`
    }
    if (kind === 'lead') {
      const { winning } = conversion(played.map(({ game }) => game), reviews)
      if (winning.games) evidence += ` You stood that well after move 10 in ${plural(winning.games, 'finished game')} and won ${winning.won}.`
    }
    add({ id: `kind-${kind}`, finding: FINDINGS[kind], evidence, pointsPerGame: list.reduce((sum, item) => sum + item.move.loss, 0) / total, cost: 'total', task, measure: frequency(played, perGame), ...rest })
  }

  const moves = played.flatMap((item) => item.moves)
  const phases = (Object.keys(PHASE_LABELS) as Phase[])
    .map((phase) => ({ phase, ...tally(moves.filter((item) => item.phase === phase)) }))
    .filter((row) => row.moves >= RECOMMEND.phaseMoves)
    .sort((a, b) => b.rate - a.rate)
  const [worst, next] = phases
  if (worst && next && worst.rate >= RECOMMEND.rate && worst.rate >= next.rate * RECOMMEND.rateRatio) {
    const { phase } = worst
    const rest = tally(moves.filter((item) => item.phase !== phase))
    const { task, list: _list, perGame: _perGame, ...shared } = fromMistakes({ phase })
    const lesson = phase === 'endgame' ? nextLesson(data.sessions) : undefined
    if (task) {
      add({
        id: `phase-${phase}`,
        finding: `The ${phase} is your weakest phase`,
        evidence: `${per100(worst.rate)} mistakes, missed chances or blunders per 100 moves there, against ${per100(next.rate)} in the ${next.phase}. ${plural(worst.moves, 'move')} in ${sample}.`,
        pointsPerGame: ((worst.loss - rest.loss) * worst.moves) / total,
        cost: 'excess',
        task,
        ...shared,
        ...(lesson ? { also: { label: `Lesson: ${lesson.name}`, to: lessonLink(lesson.id) } } : {}),
        measure: `Errors per 100 ${phase} moves, now ${per100(worst.rate)}.`,
      })
    }
  }

  const timed = played.filter((item) => item.moves.some(({ short }) => short !== null))
  const hurried = tally(timed.flatMap((item) => item.moves.filter(({ short }) => short === true)))
  const calm = tally(timed.flatMap((item) => item.moves.filter(({ short }) => short === false)))
  if (timed.length >= RECOMMEND.clockGames && hurried.moves >= RECOMMEND.lowTimeMoves && calm.moves >= RECOMMEND.lowTimeMoves && hurried.rate >= RECOMMEND.rate && hurried.rate >= calm.rate * RECOMMEND.rateRatio) {
    const { task, list: _list, perGame, ...shared } = fromMistakes({ shortOfTime: true })
    if (task) {
      add({
        id: 'time',
        finding: 'You make more errors when short of time',
        evidence: `${per100(hurried.rate)} mistakes, missed chances or blunders per 100 moves with under a tenth of the starting time left, against ${per100(calm.rate)} otherwise. ${plural(hurried.moves, 'move')} in ${plural(timed.length, 'reviewed game')} with clock times. The two go together; the clock need not be the cause.`,
        pointsPerGame: ((hurried.loss - calm.loss) * hurried.moves) / total,
        cost: 'excess',
        task,
        ...shared,
        measure: frequency(timed, perGame),
      })
    }
  }

  const opening = worstOpening(played)
  if (opening) {
    const { key, games, expected } = opening
    const side = key[0] === 'w' ? 'w' : 'b'
    const family = key.slice(2)
    const { list, task: redo, positions } = fromMistakes({ opening: key, phase: 'opening' })
    const saved = data.lines.some((line) => line.side === side && openingFamily(line.name) === family)
    const theory = games.map(({ review }) => theoryOf(review)).sort((a, b) => b.length - a.length)[0]!
    add({
      id: `opening-${key}`,
      finding: `The ${openingLabel(key)} leaves you worse`,
      evidence: `Your expected score at the end of the opening is ${percent(expected)} on average, over ${plural(games.length, 'reviewed game')}. Level is 50%.`,
      examples: [...games]
        .sort((a, b) => a.expected - b.expected || a.game.id.localeCompare(b.game.id))
        .slice(0, RECOMMEND.examples)
        .map(({ game, end, expected: value }) => ({ label: `${against(game)}, ${percent(value)}`, to: gameLink(game, end) })),
      pointsPerGame: games.flatMap((item) => item.moves.filter(({ phase }) => phase === 'opening')).reduce((sum, { move }) => sum + move.loss, 0) / total,
      cost: 'total',
      positions,
      task: saved
        ? { label: 'Drill your saved line', to: '/training?section=openings', detail: family }
        : { label: 'Find a line and save it', to: theory.length ? `/openings?moves=${encodeURIComponent(theory.join('_'))}` : '/openings', detail: 'Saved lines come back as an opening drill' },
      ...(list.length && redo ? { also: { label: `Redo ${plural(list.length, 'opening mistake')}`, to: mistakesLink({ opening: key, phase: 'opening' }) } } : {}),
      measure: `Expected score at the end of this opening, now ${percent(expected)}.`,
    })
  }
  return out
}

/** Findings with no cost in points, in a fixed order: what is due today, then puzzles, then lessons. */
function unmeasured(data: TrainingData, played: OwnReview[], endgameListed: boolean, now: number): Candidate[] {
  const out: Candidate[] = []
  const none = { pointsPerGame: null, cost: 'total' as const, positions: new Set<string>(), examples: [] as PlanLink[] }
  const due = data.lines.filter((line) => isDue(line, now)).sort((a, b) => a.dueAt - b.dueAt || a.id.localeCompare(b.id))
  if (due[0]) {
    out.push({
      ...none,
      id: 'lines',
      finding: `${plural(due.length, 'opening line')} due`,
      evidence: `${due.length} of ${plural(data.lines.length, 'saved line')}. The longest wait: ${due[0].name}, due since ${formatDate(due[0].dueAt)}.`,
      task: { label: 'Drill the lines', to: '/training?section=openings', detail: `${plural(due.length, 'line')} from memory` },
      measure: 'Lines played without a mistake move one step up and come back later.',
    })
  }

  const rated = data.attempts.filter((attempt) => attempt.rated)
  if (rated.length >= RECOMMEND.puzzles) {
    const overall = rated.filter((attempt) => attempt.solved && !attempt.usedHint).length / rated.length
    const weak = byTheme(data.attempts).filter((row) => row.attempts >= RECOMMEND.themePuzzles && row.rate <= overall - RECOMMEND.themeGap)
    for (const row of weak.slice(0, 2)) {
      out.push({
        ...none,
        id: `theme-${row.id}`,
        finding: `Weak puzzle theme: ${row.label.toLowerCase()}`,
        evidence: `${row.solved} of ${row.attempts} solved on the first try without a hint (${percent(row.rate)}), against ${percent(overall)} over all ${rated.length} puzzles.`,
        task: { label: `Practise ${row.label.toLowerCase()}`, to: `/puzzles?theme=${row.id}`, detail: 'Puzzles near your level' },
        measure: `First-try rate in this theme, now ${percent(row.rate)}.`,
      })
    }
  }

  const reached = played.filter((item) => item.moves.filter(({ phase }) => phase === 'endgame').length >= RECOMMEND.endgameMoves)
  const lesson = nextLesson(data.sessions)
  if (lesson && !endgameListed && played.length >= RECOMMEND.reviewedGames && reached.length >= RECOMMEND.endgameGames) {
    const open = ENDGAMES.length - finishedLessons(data.sessions).size
    out.push({
      ...none,
      id: 'endgames',
      finding: `${plural(open, 'endgame lesson')} not done yet`,
      evidence: `${reached.length} of your ${plural(played.length, 'reviewed game')} reached an endgame.`,
      examples: reached.slice(-RECOMMEND.examples).reverse().map(({ game }) => ({ label: against(game), to: gameLink(game) })),
      task: { label: lesson.name, to: lessonLink(lesson.id), detail: lesson.goal === 'win' ? 'Win it against Stockfish' : 'Hold the draw against Stockfish' },
      measure: `Lessons complete, now ${ENDGAMES.length - open} of ${ENDGAMES.length}.`,
    })
  }
  return out
}

function missingData(data: TrainingData, played: OwnReview[]): MissingData[] {
  const out: MissingData[] = []
  const own = data.games.filter((game) => game.userSide).length
  if (played.length < RECOMMEND.reviewedGames) {
    const left = RECOMMEND.reviewedGames - played.length
    out.push({
      id: 'reviews',
      need: `Review ${plural(left, 'more game', 'more games')}`,
      reason: `Findings from your games need ${RECOMMEND.reviewedGames} reviewed games with your side known.`,
      have: played.length,
      goal: RECOMMEND.reviewedGames,
      to: own >= RECOMMEND.reviewedGames ? '/library' : '/import',
    })
  } else {
    const timed = played.filter((item) => item.moves.some(({ short }) => short !== null)).length
    if (timed < RECOMMEND.clockGames) {
      out.push({ id: 'clocks', need: 'Review games with clock times', reason: `Time trouble can be compared once ${RECOMMEND.clockGames} reviewed games carry clock times, as games from Lichess and Chess.com do.`, have: timed, goal: RECOMMEND.clockGames, to: '/import' })
    }
  }
  const rated = data.attempts.filter((attempt) => attempt.rated).length
  if (rated < RECOMMEND.puzzles) {
    out.push({ id: 'puzzles', need: `Try ${plural(RECOMMEND.puzzles - rated, 'more puzzle')}`, reason: `Puzzle themes are compared after ${RECOMMEND.puzzles} first tries.`, have: rated, goal: RECOMMEND.puzzles, to: '/puzzles' })
  }
  return out
}

const per100 = (rate: number) => (rate * 100).toFixed(1)
const gameLink = (game: StoredGame, ply?: number) => `/analysis?game=${encodeURIComponent(game.id)}${ply ? `&ply=${ply}` : ''}`
const lessonLink = (id: string) => `/training?section=endgames&id=${id}`
const example = (item: MistakeExercise, filter: Partial<MistakeFilter>): PlanLink => ({ label: `${moveLabel(item.move.fenBefore, item.move.san)} ${against(item.game)}`, to: mistakesLink(filter, item.id) })
const finishedLessons = (sessions: readonly TrainingSession[]) => new Set(sessions.filter((item) => item.kind === 'endgame' && item.success).map((item) => item.refId))
function nextLesson(sessions: readonly TrainingSession[]) {
  const done = finishedLessons(sessions)
  return ENDGAMES.find((item) => !done.has(item.id))
}

function theoryOf(review: StoredReview): string[] {
  const end = review.moves.findIndex((move) => !move.isTheory)
  return review.moves.slice(0, end === -1 ? undefined : end).map((move) => move.san)
}

/** The opening family, by side, with the lowest mean expected score after its last opening move. */
function worstOpening(played: OwnReview[]) {
  const groups = new Map<string, (OwnReview & { expected: number; end: number })[]>()
  for (const item of played) {
    const key = openingKey(item.game)
    const last = item.review.moves.findLast((move) => phaseOf(move.fenBefore, move.ply) === 'opening')
    if (key && last) groups.set(key, [...(groups.get(key) ?? []), { ...item, expected: expectedFor(last.score, item.game.userSide!), end: last.ply }])
  }
  return [...groups]
    .map(([key, games]) => ({ key, games, expected: mean(games.map((game) => game.expected)) }))
    .filter((row) => row.games.length >= RECOMMEND.openingGames && row.expected <= RECOMMEND.openingScore)
    .sort((a, b) => a.expected - b.expected || a.key.localeCompare(b.key))[0]
}

/** What the numbers in the plan mean, for the page that shows it. */
export const PLAN_METHOD = [
  `Points per game: the expected score each of these moves gave away, taken from your saved reviews, added up and divided by all your reviewed games. For a weak phase and for time trouble only the part above your own rate elsewhere counts. It is an estimate from one engine, not a promise of points, and one move can count in several findings, so the figures must not be added together.`,
  `Order: by that estimate. Findings without one (lines due, puzzle themes, endgame lessons) come after. When two findings are mostly about the same moves, only the one that cost more is listed.`,
  `Minimum data: ${RECOMMEND.reviewedGames} reviewed games; ${RECOMMEND.positions} positions from ${RECOMMEND.positionGames} games for one kind of mistake; ${RECOMMEND.phaseMoves} moves for a phase; ${RECOMMEND.lowTimeMoves} moves short of time in ${RECOMMEND.clockGames} games with clock times; ${RECOMMEND.openingGames} games for an opening; ${RECOMMEND.puzzles} puzzles, ${RECOMMEND.themePuzzles} of them in the theme.`,
  `Mistakes here are moves classed as mistake, missed opportunity or blunder. Left material counts pieces worth ${SUMMARY_RULES.hanging} pawns or more, net.`,
] as const
