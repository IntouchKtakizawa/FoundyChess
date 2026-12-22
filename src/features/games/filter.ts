import { isError } from '@/features/analysis/method'
import { SOURCE_LABELS, SPEED_LABELS, userResult } from '@/features/chess/library'
import { expectedFor } from '@/features/engine/score'
import { userAccuracy, plyOffset } from '@/features/stats/aggregate'
import { CLEAR } from '@/features/stats/reports'
import type { GameSource, MoveClass, Side, Speed, StoredGame, StoredReview } from '@/types'
import { moveCount, opponentOf, userRating } from './view'

/**
 * Search over the library. One line of text holds the whole filter: free words plus typed terms
 * such as "vs:rival acc:<70". The controls, chips and presets edit that text, and the text goes
 * into the address, so there is a single source of truth and every view can be bookmarked.
 */

export type Ending = 'mate' | 'resignation' | 'time' | 'abandoned' | 'draw' | 'normal' | 'other'

export const ENDING_LABELS: Record<Ending, string> = {
  mate: 'Checkmate',
  resignation: 'Resignation',
  time: 'Time ran out',
  abandoned: 'Abandoned',
  draw: 'Draw on the board or agreed',
  normal: 'Normal end without mate',
  other: 'Other reason',
}

/** Everything a filter can ask about one game, worked out once. Null means the game does not say. */
export interface GameFacts {
  game: StoredGame
  review: StoredReview | undefined
  text: string
  opponent: string | null
  opponentRating: number | null
  rating: number | null
  result: 'win' | 'draw' | 'loss' | null
  accuracy: number | null
  moves: number
  ending: Ending | null
  /** The account owner's reviewed moves by class. Null without a review or a known side. */
  classes: Partial<Record<MoveClass, number>> | null
  /** Inaccuracies, mistakes, missed chances and blunders of the account owner. */
  errors: number | null
  /** Stood clearly better after move 10 and did not win. Null when it cannot be told. */
  unconverted: boolean | null
}

/** Only the tag section is read, so this stays cheap for thousands of games. */
const terminationTag = (pgn: string) => /^\[Termination "((?:[^"\\]|\\.)*)"\]/m.exec(pgn)?.[1] ?? null

/** Whether the last main-line move carries the mate sign. */
function endsInMate(pgn: string): boolean {
  if (!pgn.includes('#')) return false
  let moves = pgn.replace(/^\s*\[[^\n]*\]\s*$/gm, '').replace(/\{[^}]*\}/g, ' ')
  for (let before = ''; before !== moves; ) {
    before = moves
    moves = moves.replace(/\([^()]*\)/g, ' ')
  }
  return /#[!?]*\s*(?:\$\d+\s*)*(?:1-0|0-1|1\/2-1\/2|\*)?\s*$/.test(moves)
}

/**
 * How a finished game ended, from its Termination tag and last move. Sites word the tag differently.
 * Lichess writes "Normal" for mate, resignation and agreed draws alike, so without a mate on the
 * board that is all this says.
 */
export function endingOf(game: Pick<StoredGame, 'pgn' | 'result'> & Partial<Pick<StoredGame, 'white' | 'black'>>): Ending | null {
  if (game.result === '*') return null
  // Chess.com names the winner in the tag, and a name can hold words such as "abandon" or "time".
  const tag = [game.white, game.black].reduce<string | null>((text, name) => (text && name ? text.replaceAll(name, ' ').trim() : text), terminationTag(game.pgn) ?? null)
  if (tag && /abandon/i.test(tag)) return 'abandoned'
  if (tag && /\btime\b|timeout/i.test(tag)) return 'time'
  if (endsInMate(game.pgn)) return 'mate'
  if (tag && /resign/i.test(tag)) return 'resignation'
  if (game.result === '1/2-1/2') return 'draw'
  if (!tag) return null
  return /^normal$/i.test(tag) ? 'normal' : 'other'
}

function makeFacts(game: StoredGame, review: StoredReview | undefined): GameFacts {
  const opponent = opponentOf(game)
  const result = userResult(game)
  let classes: GameFacts['classes'] = null
  let unconverted: boolean | null = null
  let errors: number | null = null
  if (review && game.userSide) {
    classes = {}
    errors = 0
    let clear = false
    const offset = plyOffset(review)
    for (const move of review.moves) {
      // The same definition of "clearly better" as the conversion figures in Statistics.
      if (move.ply + offset > 20 && expectedFor(move.score, game.userSide) >= CLEAR) clear = true
      if (move.side !== game.userSide) continue
      classes[move.classification] = (classes[move.classification] ?? 0) + 1
      if (isError(move.classification)) errors += 1
    }
    unconverted = result ? clear && result !== 'win' : null
  }
  return {
    game,
    review,
    text: `${game.white} ${game.black} ${game.opening?.name ?? ''} ${game.opening?.eco ?? ''}`.toLowerCase(),
    opponent: opponent?.name.toLowerCase() ?? null,
    opponentRating: opponent?.rating ?? null,
    rating: userRating(game),
    result,
    accuracy: userAccuracy(game, review),
    moves: moveCount(game),
    ending: endingOf(game),
    classes,
    errors,
    unconverted,
  }
}

const known = new WeakMap<StoredGame, GameFacts>()
/** Stored records are replaced and never edited in place, so identity is enough to reuse the facts. */
export function factsOf(game: StoredGame, review?: StoredReview): GameFacts {
  const cached = known.get(game)
  if (cached && cached.review === review) return cached
  const facts = makeFacts(game, review)
  known.set(game, facts)
  return facts
}

// ---- the language ---------------------------------------------------------

/** True or false when the game can answer, null when it cannot. Null never matches, negated or not. */
type Test = (facts: GameFacts) => boolean | null
type Read = { test: Test; label: string } | string

export interface Term {
  /** Exactly what was typed. */
  raw: string
  /** Name of the typed term, or null for a free word. */
  key: string | null
  value: string
  negated: boolean
  /** Plain words for the chip. */
  label: string
  test: Test
}

export interface Query {
  terms: Term[]
  /** Terms that were not understood. They are reported and not applied. */
  problems: { raw: string; message: string }[]
}

const RESULT_VALUES = { win: 'win', won: 'win', draw: 'draw', drawn: 'draw', loss: 'loss', lost: 'loss' } as const
const SIDE_VALUES: Record<string, Side> = { white: 'w', w: 'w', black: 'b', b: 'b' }
const SITE_VALUES: Record<string, GameSource> = { lichess: 'lichess', 'chess.com': 'chesscom', chesscom: 'chesscom', pgn: 'pgn', local: 'local', computer: 'computer' }
const ENDING_VALUES: Record<string, Ending> = { mate: 'mate', checkmate: 'mate', resignation: 'resignation', resign: 'resignation', time: 'time', abandoned: 'abandoned', draw: 'draw', normal: 'normal', other: 'other' }
const CLASS_VALUES: Record<string, { label: string; count: (classes: NonNullable<GameFacts['classes']>) => number }> = {
  brilliant: { label: 'a brilliant move', count: (c) => c.brilliant ?? 0 },
  great: { label: 'a great move', count: (c) => c.great ?? 0 },
  inaccuracy: { label: 'an inaccuracy', count: (c) => c.inaccuracy ?? 0 },
  mistake: { label: 'a mistake', count: (c) => c.mistake ?? 0 },
  missed: { label: 'a missed opportunity', count: (c) => c.missed ?? 0 },
  blunder: { label: 'a blunder', count: (c) => c.blunder ?? 0 },
}

/** Reads "a,b" as either value. Returns a message naming the first value that is not allowed. */
function choices<T extends string>(value: string, allowed: Record<string, T>, labels: Record<T, string>, pick: (facts: GameFacts) => T | null): Read {
  const wanted = new Set<T>()
  for (const part of value.toLowerCase().split(',').filter(Boolean)) {
    if (!Object.hasOwn(allowed, part)) return `Use one of: ${[...new Set(Object.keys(allowed))].join(', ')}.`
    wanted.add(allowed[part]!)
  }
  if (!wanted.size) return `Use one of: ${Object.keys(allowed).join(', ')}.`
  return {
    label: [...wanted].map((item) => labels[item]).join(' or '),
    test: (facts) => {
      const actual = pick(facts)
      return actual === null ? null : wanted.has(actual)
    },
  }
}

export interface NumberRange {
  min?: number
  max?: number
  /** True when the bound itself is left out, as in ">70". */
  openMin?: boolean
  openMax?: boolean
}

/** "<70", ">=1800", "1800..2000", "1800-2000" or a single number. Null when it is none of these. */
export function parseRange(value: string): NumberRange | null {
  const span = /^(-?\d+(?:\.\d+)?)(?:\.\.|-)(-?\d+(?:\.\d+)?)$/.exec(value)
  if (span) {
    const [a, b] = [Number(span[1]), Number(span[2])]
    return { min: Math.min(a, b), max: Math.max(a, b) }
  }
  const one = /^(<=|>=|<|>|=)?([+-]?\d+(?:\.\d+)?)$/.exec(value)
  if (!one) return null
  const bound = Number(one[2])
  switch (one[1]) {
    case '<':
      return { max: bound, openMax: true }
    case '<=':
      return { max: bound }
    case '>':
      return { min: bound, openMin: true }
    case '>=':
      return { min: bound }
    default:
      return { min: bound, max: bound }
  }
}

const inRange = (value: number, { min, max, openMin, openMax }: NumberRange) =>
  (min === undefined || (openMin ? value > min : value >= min)) && (max === undefined || (openMax ? value < max : value <= max))

export function rangeText({ min, max, openMin, openMax }: NumberRange, unit = ''): string {
  if (min !== undefined && max !== undefined) return min === max ? `${min}${unit}` : `${min} to ${max}${unit}`
  return min !== undefined ? `${openMin ? 'above' : 'at least'} ${min}${unit}` : `${openMax ? 'below' : 'at most'} ${max}${unit}`
}

const numeric = (name: string, pick: (facts: GameFacts) => number | null, unit = '') => (value: string): Read => {
  const range = parseRange(value)
  if (!range) return 'Write a number, as in >70, <=70 or 60..70.'
  return {
    label: `${name} ${rangeText(range, unit)}`,
    test: (facts) => {
      const actual = pick(facts)
      return actual === null ? null : inRange(actual, range)
    },
  }
}

/** The span of a year, month or day in local time: from its first moment to the first moment after it. */
export function dateSpan(value: string): { start: number; end: number } | null {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), match[2] ? Number(match[2]) - 1 : 0, match[3] ? Number(match[3]) : 1]
  const start = new Date(year, month, day)
  if (start.getFullYear() !== year || start.getMonth() !== month || start.getDate() !== day) return null
  const end = match[3] ? new Date(year, month, day + 1) : match[2] ? new Date(year, month + 1, 1) : new Date(year + 1, 0, 1)
  return { start: start.getTime(), end: end.getTime() }
}

/** An undated game is on no side of any date. */
const dated = (words: string, test: (time: number, span: { start: number; end: number }) => boolean) => (value: string): Read => {
  const span = dateSpan(value)
  if (!span) return 'Write a date as 2026, 2026-05 or 2026-05-17.'
  return {
    label: `${words} ${value}`,
    test: ({ game: { playedAt } }) => (playedAt === 0 || !Number.isFinite(playedAt) ? null : test(playedAt, span)),
  }
}

/** "B90", a prefix such as "B" or "B9", or a span such as "B90-B99". */
function ecoTest(value: string): Read {
  const text = value.toUpperCase()
  const span = /^([A-E]\d{2})-([A-E]\d{2})$/.exec(text)
  if (!span && !/^[A-E]\d{0,2}$/.test(text)) return 'Write a code as B90, B9 or B90-B99.'
  return {
    label: `ECO ${text}`,
    test: ({ game }) => {
      const eco = game.opening?.eco
      if (!eco) return null
      return span ? eco >= span[1]! && eco <= span[2]! : eco.startsWith(text)
    },
  }
}

const IS_VALUES: Record<string, { label: string; test: Test }> = {
  reviewed: { label: 'Reviewed', test: (facts) => Boolean(facts.review) },
  unreviewed: { label: 'Not reviewed', test: (facts) => !facts.review },
  unfinished: { label: 'Unfinished', test: (facts) => facts.game.result === '*' },
  undated: { label: 'No date', test: (facts) => facts.game.playedAt === 0 },
  mine: { label: 'Your side known', test: (facts) => facts.game.userSide !== null },
  unconverted: { label: 'Winning position not won', test: (facts) => facts.unconverted },
}

const TERMS: Record<string, (value: string) => Read> = {
  vs: (value) => ({ label: `Against ${value}`, test: ({ opponent }) => (opponent === null ? null : opponent.includes(value.toLowerCase())) }),
  player: (value) => ({ label: `Player ${value}`, test: ({ game }) => `${game.white}\n${game.black}`.toLowerCase().includes(value.toLowerCase()) }),
  opening: (value) => ({ label: `Opening ${value}`, test: ({ game }) => (game.opening ? game.opening.name.toLowerCase().includes(value.toLowerCase()) : null) }),
  eco: ecoTest,
  result: (value) => choices(value, RESULT_VALUES, { win: 'Won', draw: 'Drawn', loss: 'Lost' }, (facts) => facts.result),
  side: (value) => choices(value, SIDE_VALUES, { w: 'Playing White', b: 'Playing Black' }, (facts) => facts.game.userSide),
  speed: (value) => choices(value, Object.fromEntries(Object.keys(SPEED_LABELS).map((key) => [key, key as Speed])), SPEED_LABELS, (facts) => facts.game.speed),
  site: (value) => choices(value, SITE_VALUES, SOURCE_LABELS, (facts) => facts.game.source),
  ending: (value) => choices(value, ENDING_VALUES, ENDING_LABELS, (facts) => facts.ending),
  acc: numeric('Accuracy', (facts) => facts.accuracy, '%'),
  opp: numeric('Opponent rated', (facts) => facts.opponentRating),
  rating: numeric('Your rating', (facts) => facts.rating),
  diff: numeric('Rating difference', (facts) => (facts.opponentRating === null || facts.rating === null ? null : facts.opponentRating - facts.rating)),
  moves: numeric('Moves', (facts) => facts.moves),
  errors: numeric('Errors', (facts) => facts.errors),
  before: dated('Before', (time, span) => time < span.start),
  after: dated('After', (time, span) => time >= span.end),
  from: dated('From', (time, span) => time >= span.start),
  until: dated('Until', (time, span) => time < span.end),
  date: dated('Played in', (time, span) => time >= span.start && time < span.end),
  has: (value) => {
    const wanted = value.toLowerCase()
    if (!Object.hasOwn(CLASS_VALUES, wanted)) return `Use one of: ${Object.keys(CLASS_VALUES).join(', ')}.`
    const kind = CLASS_VALUES[wanted]!
    return { label: `Has ${kind.label}`, test: ({ classes }) => (classes ? kind.count(classes) > 0 : null) }
  },
  is: (value) => {
    const wanted = value.toLowerCase()
    return Object.hasOwn(IS_VALUES, wanted) ? IS_VALUES[wanted]! : `Use one of: ${Object.keys(IS_VALUES).join(', ')}.`
  },
}
const ALIASES: Record<string, string> = { opponent: 'vs', accuracy: 'acc', source: 'site', end: 'ending', since: 'from', to: 'until', color: 'side', colour: 'side', control: 'speed' }

/** The syntax as shown to the user. Every example is a term that parses. */
export const SYNTAX: readonly { example: string; meaning: string }[] = [
  { example: 'najdorf', meaning: 'Any word in a player name, opening name or ECO code' },
  { example: 'vs:rival', meaning: 'Opponent. Use quotes for spaces: vs:"Anna B"' },
  { example: 'opening:sicilian', meaning: 'Part of the opening name' },
  { example: 'eco:B90', meaning: 'ECO code, its beginning (eco:B9) or a span (eco:B90-B99)' },
  { example: 'result:loss', meaning: 'win, draw or loss. A comma means either: result:draw,loss' },
  { example: 'side:black', meaning: 'Your colour' },
  { example: 'acc:<70', meaning: 'Your accuracy in reviewed games. Also acc:>=90 and acc:60..70' },
  { example: 'opp:>1800', meaning: 'Rating of the opponent. rating: is your own' },
  { example: 'diff:>100', meaning: 'Opponent rating minus yours. diff:<0 means a lower-rated opponent' },
  { example: 'moves:>40', meaning: 'Length in full moves' },
  { example: 'errors:>=3', meaning: 'Your inaccuracies, mistakes, missed chances and blunders together' },
  { example: 'before:2026-05', meaning: 'Dates: before, after, from, until and date, with a year, month or day' },
  { example: 'has:blunder', meaning: 'Your moves in a reviewed game: brilliant, great, inaccuracy, mistake, missed, blunder' },
  { example: 'is:reviewed', meaning: 'reviewed, unreviewed, unfinished, undated, mine or unconverted' },
  { example: 'speed:blitz', meaning: 'bullet, blitz, rapid, classical, correspondence or untimed' },
  { example: 'site:lichess', meaning: 'lichess, chess.com, pgn, local or computer' },
  { example: 'ending:time', meaning: 'mate, resignation, time, abandoned, draw, normal or other' },
  { example: '-speed:bullet', meaning: 'A minus sign leaves out what follows' },
]

/** Splits at spaces outside quotes. A quote may start a word or follow the colon of a term. */
const wordsOf = (text: string): string[] => text.match(/-?(?:[a-z]+:)?"[^"]*"?|\S+/gi) ?? []

function parseWord(raw: string): Term | { raw: string; message: string } {
  const negated = /^-./.test(raw)
  const body = negated ? raw.slice(1) : raw
  const pair = /^([a-z]+):(.*)$/is.exec(body)
  const name = pair?.[1]!.toLowerCase()
  const value = (pair?.[2] ?? '').replace(/^"|"$/g, '').trim()
  const key = name === undefined ? undefined : (ALIASES[name] ?? name)
  const typed = key !== undefined && Object.hasOwn(TERMS, key)
  // "Sicilian Defense: Najdorf" is ordinary text: a term has its value right after the colon.
  if (pair && !value && typed) return { raw, message: 'Add a value right after the colon.' }
  if (pair && value) {
    if (!typed) return { raw, message: `There is no filter called "${name}".` }
    const read = TERMS[key!]!(value)
    if (typeof read === 'string') return { raw, message: read }
    return { raw, key: key!, value, negated, label: negated ? `Not: ${read.label}` : read.label, test: read.test }
  }
  const word = body.replace(/^"|"$/g, '').toLowerCase()
  return { raw, key: null, value: word, negated, label: negated ? `Without "${word}"` : `"${word}"`, test: (facts) => facts.text.includes(word) }
}

export function parseQuery(text: string): Query {
  const query: Query = { terms: [], problems: [] }
  for (const raw of wordsOf(text)) {
    const read = parseWord(raw)
    if ('message' in read) query.problems.push(read)
    else query.terms.push(read)
  }
  return query
}

export const matches = (facts: GameFacts, query: Query): boolean =>
  query.terms.every((term) => {
    const answer = term.test(facts)
    return answer !== null && answer !== term.negated
  })

// ---- editing the text -----------------------------------------------------

const keyOf = (raw: string): string | null => {
  const name = /^([a-z]+):/i.exec(raw)?.[1]!.toLowerCase()
  return name ? (ALIASES[name] ?? name) : null
}

/** The value a control should show, or an empty string. Negated terms belong to the text only. */
export function termValue(text: string, key: string): string {
  const raw = wordsOf(text).find((word) => keyOf(word) === key)
  return raw ? raw.slice(raw.indexOf(':') + 1).replace(/^"|"$/g, '') : ''
}

/** The words of a text, with a quote that was left open closed: it would swallow whatever comes after it. */
const closedWords = (text: string) => wordsOf(text).map((word) => (/^-?(?:[a-z]+:)?"[^"]*$/i.test(word) ? `${word}"` : word))

/** Adds a word at the end. */
export const addWord = (text: string, word: string): string => [...closedWords(text), word].join(' ')

/** Sets, replaces or (with an empty value) removes one typed term. The rest of the text stays. */
export function setTerm(text: string, key: string, value: string): string {
  const clean = value.replace(/"/g, '').trim()
  const next = clean ? `${key}:${/\s/.test(clean) ? `"${clean}"` : clean}` : null
  const words = closedWords(text)
  const at = words.findIndex((word) => keyOf(word) === key)
  const rest = words.filter((word) => keyOf(word) !== key)
  if (next) rest.splice(at < 0 ? rest.length : Math.min(at, rest.length), 0, next)
  return rest.join(' ')
}

/** Removes one word, as typed. */
export function removeWord(text: string, raw: string): string {
  const words = wordsOf(text)
  const at = words.indexOf(raw)
  return words.filter((_, index) => index !== at).join(' ')
}

/** Two number fields as one range value: "60..70", ">=60", "<=70", or empty. */
export function rangeValue(min: string, max: string): string {
  const [a, b] = [min.trim(), max.trim()]
  return a && b ? `${a}..${b}` : a ? `>=${a}` : b ? `<=${b}` : ''
}

/** The two fields for a range value. "<70" and "<=70" both show 70; the text keeps the difference. */
export function rangeFields(value: string): { min: string; max: string } {
  // Read as written: while "2000" is being typed after "1800", the text says "1800..2".
  const span = /^(-?\d+(?:\.\d+)?)\.\.(-?\d+(?:\.\d+)?)$/.exec(value)
  if (span) return { min: span[1]!, max: span[2]! }
  const range = parseRange(value)
  return { min: range?.min === undefined ? '' : String(range.min), max: range?.max === undefined ? '' : String(range.max) }
}

export interface Preset {
  label: string
  query: string
  about: string
}

export const PRESETS: readonly Preset[] = [
  { label: 'Not reviewed', query: 'is:unreviewed', about: 'Games without an engine review' },
  { label: 'Losses to lower rated', query: 'result:loss diff:<0', about: 'You lost and the opponent had the lower rating' },
  { label: 'Unconverted wins', query: 'is:unconverted', about: `Reviewed games you did not win although the engine gave you an expected score of ${CLEAR} or more after move 10` },
  { label: 'Lost on time', query: 'result:loss ending:time', about: 'You lost and the PGN says the time ran out' },
  { label: 'Accuracy under 70', query: 'acc:<70', about: 'Reviewed games in which your accuracy was below 70%' },
]

// ---- sorting --------------------------------------------------------------

export type SortColumn = 'date' | 'opponent' | 'rating' | 'result' | 'opening' | 'control' | 'accuracy' | 'errors' | 'moves'
export interface Sort {
  column: SortColumn
  descending: boolean
}
export const DEFAULT_SORT: Sort = { column: 'date', descending: true }

/** Offered in the menu, also where there are no table headers. */
export const SORT_CHOICES: readonly { value: string; label: string }[] = [
  { value: 'date-desc', label: 'Newest first' },
  { value: 'date-asc', label: 'Oldest first' },
  { value: 'accuracy-desc', label: 'Highest accuracy' },
  { value: 'accuracy-asc', label: 'Lowest accuracy' },
  { value: 'rating-desc', label: 'Strongest opponent' },
  { value: 'rating-asc', label: 'Weakest opponent' },
  { value: 'moves-desc', label: 'Longest game' },
  { value: 'moves-asc', label: 'Shortest game' },
  { value: 'errors-desc', label: 'Most errors' },
  { value: 'errors-asc', label: 'Fewest errors' },
]
const COLUMNS: readonly SortColumn[] = ['date', 'opponent', 'rating', 'result', 'opening', 'control', 'accuracy', 'errors', 'moves']

export const sortKey = (sort: Sort): string => `${sort.column}-${sort.descending ? 'desc' : 'asc'}`
export function readSort(value: string | null): Sort {
  const [column, direction] = (value ?? '').split('-')
  return COLUMNS.includes(column as SortColumn) && (direction === 'asc' || direction === 'desc') ? { column: column as SortColumn, descending: direction === 'desc' } : DEFAULT_SORT
}

const SPEED_ORDER = Object.keys(SPEED_LABELS)
const RESULT_ORDER = { loss: 0, draw: 1, win: 2 }
const sortValue: Record<SortColumn, (facts: GameFacts) => number | string | null> = {
  date: ({ game }) => (game.playedAt === 0 ? null : game.playedAt),
  opponent: ({ opponent, game }) => opponent ?? game.white.toLowerCase(),
  rating: (facts) => facts.opponentRating,
  result: ({ result }) => (result ? RESULT_ORDER[result] : null),
  opening: ({ game }) => game.opening?.name ?? null,
  control: ({ game }) => SPEED_ORDER.indexOf(game.speed),
  accuracy: (facts) => facts.accuracy,
  errors: (facts) => facts.errors,
  moves: (facts) => facts.moves,
}

/** Games without a value come last in both directions. Ties are in order of date, newest first. */
export function sortFacts(list: readonly GameFacts[], { column, descending }: Sort): GameFacts[] {
  const read = sortValue[column]
  const factor = descending ? -1 : 1
  return list
    .map((facts) => ({ facts, value: read(facts) }))
    .sort((a, b) => {
      const newest = b.facts.game.playedAt - a.facts.game.playedAt
      if (a.value === b.value) return newest
      if (a.value === null) return 1
      if (b.value === null) return -1
      return (a.value < b.value ? -1 : 1) * factor || newest
    })
    .map((entry) => entry.facts)
}

export interface LibraryView {
  query: string
  sort: Sort
}

/** The part of the address that describes a library view. Settings left at their default are left out. */
export function viewParams({ query, sort }: LibraryView): URLSearchParams {
  const params = new URLSearchParams()
  if (query.trim()) params.set('q', query.trim())
  if (sortKey(sort) !== sortKey(DEFAULT_SORT)) params.set('sort', sortKey(sort))
  return params
}

/** A link to the library with a filter applied, for other pages: libraryLink('result:loss opening:sicilian'). */
export function libraryLink(query: string, sort: Sort = DEFAULT_SORT): string {
  const params = viewParams({ query, sort }).toString()
  return `/library${params ? `?${params}` : ''}`
}

export const readView = (params: URLSearchParams): LibraryView => ({ query: params.get('q') ?? '', sort: readSort(params.get('sort')) })
