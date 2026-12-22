import { describe, expect, it } from 'vitest'
import { addWord, endingOf, factsOf, libraryLink, matches, parseQuery, parseRange, PRESETS, rangeFields, rangeValue, readSort, readView, removeWord, setTerm, sortFacts, sortKey, SYNTAX, termValue, viewParams } from '@/features/games/filter'
import type { StoredGame, StoredReview } from '@/types'
import { reviewedMove, storedGame, storedReview } from '../helpers'

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).getTime()
const cp = (value: number) => ({ kind: 'cp' as const, cp: value })

const won = storedGame({ id: 'won', white: 'Anna', black: 'Rival One', whiteRating: 1700, blackRating: 1850, playedAt: at(2026, 4, 30), plies: 81, opening: { eco: 'B90', name: 'Sicilian Defense: Najdorf Variation' }, pgn: '[Termination "Normal"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# { [%clk 0:01:00] } 1-0' })
const lost = storedGame({ id: 'lost', white: 'Carl', black: 'Anna', whiteRating: 1500, blackRating: 1700, result: '1-0', userSide: 'b', source: 'chesscom', speed: 'rapid', playedAt: at(2026, 5, 1), plies: 40, opening: { eco: 'C50', name: 'Italian Game' }, pgn: '[Termination "Carl won on time"]\n\n1. e4 e5 1-0' })
const bare = storedGame({ id: 'bare', source: 'pgn', userSide: null, playedAt: 0, speed: 'untimed', result: '*', plies: 0, pgn: '*' })
const review = storedReview({ gameId: 'lost', whiteAccuracy: 90, blackAccuracy: 65.5, moves: [reviewedMove({ ply: 1, side: 'w', classification: 'brilliant' }), reviewedMove({ ply: 2, side: 'b', classification: 'blunder' }), reviewedMove({ ply: 22, side: 'b', classification: 'best', score: cp(-500) })] })
const all: [StoredGame, StoredReview | undefined][] = [[won, undefined], [lost, review], [bare, undefined]]
const find = (query: string) => all.filter(([game, own]) => matches(factsOf(game, own), parseQuery(query))).map(([game]) => game.id)

describe('library search', () => {
  it.each([
    ['', ['won', 'lost', 'bare']],
    ['najdorf', ['won']],
    ['sicilian rival', ['won']],
    ['"rival one"', ['won']],
    ['"one rival"', []],
    ['vs:rival', ['won']],
    ['vs:anna', []],
    ['vs:"rival one"', ['won']],
    ['player:anna', ['won', 'lost', 'bare']],
    ['eco:B', ['won']],
    ['eco:b90', ['won']],
    ['eco:B95-C60', ['lost']],
    ['opening:italian', ['lost']],
    ['result:loss', ['lost']],
    ['result:win,loss', ['won', 'lost']],
    ['side:black', ['lost']],
    ['acc:<70', ['lost']],
    ['acc:>=65.5', ['lost']],
    ['acc:>65.5', []],
    ['opp:>1800', ['won']],
    ['rating:1700', ['won', 'lost']],
    ['diff:>100', ['won']],
    ['diff:-200', ['lost']],
    ['diff:-300..-100', ['lost']],
    ['moves:>40', ['won']],
    ['moves:20', ['lost']],
    ['before:2026-05', ['won']],
    ['after:2026-04', ['lost']],
    ['date:2026', ['won', 'lost']],
    ['from:2026-04-30 until:2026-04-30', ['won']],
    ['has:blunder', ['lost']],
    ['has:brilliant', []],
    ['errors:1', ['lost']],
    ['is:reviewed', ['lost']],
    ['is:unreviewed', ['won', 'bare']],
    ['is:undated', ['bare']],
    ['is:unfinished', ['bare']],
    ['is:unconverted', ['lost']],
    ['speed:blitz', ['won']],
    ['site:chess.com', ['lost']],
    ['ending:time', ['lost']],
    ['ending:mate', ['won']],
    ['-speed:blitz', ['lost', 'bare']],
    ['-sicilian', ['lost', 'bare']],
  ] as [string, string[]][])('%s', (query, ids) => {
    expect(parseQuery(query).problems).toEqual([])
    expect(find(query)).toEqual(ids)
  })

  it('never lets a game match a question it cannot answer, not even negated', () => {
    for (const query of ['acc:<101', '-acc:<50', 'side:white,black', '-side:white', 'opp:>0', '-diff:>0', 'before:2100', '-before:2000', '-result:win', '-has:blunder']) expect(find(query), query).not.toContain('bare')
  })

  it('reports what it does not understand and applies the rest', () => {
    const query = parseQuery('foo:bar acc:high eco:Z99 before:2026-13 before:2026-02-30 vs: speed:fast has:cheese is:good result:loss')
    expect(query.problems.map((problem) => problem.raw)).toEqual(['foo:bar', 'acc:high', 'eco:Z99', 'before:2026-13', 'before:2026-02-30', 'vs:', 'speed:fast', 'has:cheese', 'is:good'])
    expect(query.problems[0]!.message).toContain('"foo"')
    expect(find('foo:bar result:loss')).toEqual(['lost'])
    expect(parseQuery('is:constructor').problems).toHaveLength(1)
    expect(parseQuery('constructor:x').problems).toHaveLength(1)
  })

  it('takes an opening name with a colon as ordinary text', () => {
    expect(find('Sicilian Defense: Najdorf')).toEqual(['won'])
  })

  it('explains only syntax that works', () => {
    for (const { example } of SYNTAX) expect(parseQuery(example).problems, example).toEqual([])
    for (const { query } of PRESETS) expect(parseQuery(query).problems, query).toEqual([])
  })

  it('reads ranges in every form', () => {
    expect(parseRange('60..70')).toEqual({ min: 60, max: 70 })
    expect(parseRange('70-60')).toEqual({ min: 60, max: 70 })
    expect(parseRange('<70')).toEqual({ max: 70, openMax: true })
    expect(parseRange('-50')).toEqual({ min: -50, max: -50 })
    expect(parseRange('')).toBeNull()
    expect(parseRange('70%')).toBeNull()
  })
})

describe('ending of a game', () => {
  const ending = (termination: string | null, result: StoredGame['result'] = '1-0', moves = '1. e4 e5') => endingOf({ pgn: `[Event "x"]\n${termination ? `[Termination "${termination}"]\n` : ''}\n${moves} ${result}`, result })
  it('reads the wording of each site', () => {
    expect(ending('Time forfeit')).toBe('time')
    expect(ending('Anna won by resignation')).toBe('resignation')
    expect(ending('White wins on time')).toBe('time')
    expect(ending('Anna won - game abandoned')).toBe('abandoned')
    expect(ending('Game drawn by timeout vs insufficient material', '1/2-1/2')).toBe('time')
    expect(ending('Game drawn by agreement', '1/2-1/2')).toBe('draw')
    expect(ending(null, '1/2-1/2')).toBe('draw')
    expect(ending('Rules infraction')).toBe('other')
  })
  it('does not take a word inside a player name for the ending', () => {
    const won = (white: string, how: string) => endingOf({ white, black: 'Ben', result: '1-0', pgn: `[Termination "${white} won ${how}"]\n\n1. e4 e5 1-0` })
    expect(won('Abandoner99', 'by resignation')).toBe('resignation')
    expect(won('time-lord', 'by resignation')).toBe('resignation')
    expect(won('time-lord', 'on time')).toBe('time')
  })

  it('does not guess a resignation', () => {
    expect(ending('Normal')).toBe('normal')
    expect(ending(null)).toBeNull()
    expect(ending('Normal', '*')).toBeNull()
  })
  it('sees mate in the last main-line move only', () => {
    expect(ending('Normal', '1-0', '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# $1 {done}')).toBe('mate')
    expect(ending('Normal', '1-0', '1. e4 e5 2. Qh5 (2. Qf3 Nc6 (2... d6) 3. Qxf7#) 2... Nc6')).toBe('normal')
    expect(ending('Normal', '1-0', '1. e4 {missed Qxf7# 1-0} e5')).toBe('normal')
  })
})

describe('editing the search text', () => {
  it('replaces one term and keeps everything else', () => {
    expect(setTerm('anna speed:blitz acc:<70', 'speed', 'rapid')).toBe('anna speed:rapid acc:<70')
    expect(setTerm('anna speed:blitz', 'speed', '')).toBe('anna')
    expect(setTerm('anna', 'vs', 'Ben B')).toBe('anna vs:"Ben B"')
    expect(setTerm('source:pgn', 'site', 'lichess')).toBe('site:lichess')
    expect(setTerm('-speed:blitz', 'speed', 'rapid')).toBe('-speed:blitz speed:rapid')
    expect(termValue('anna vs:"Ben B" -speed:blitz', 'vs')).toBe('Ben B')
    expect(termValue('-speed:blitz', 'speed')).toBe('')
    expect(removeWord('a vs:"Ben B" c', 'vs:"Ben B"')).toBe('a c')
  })
  it('keeps both fields while the second number is being typed', () => {
    let text = 'opp:>=1800'
    for (const typed of ['2', '20', '200', '2000']) text = setTerm(text, 'opp', rangeValue(rangeFields(termValue(text, 'opp')).min, typed))
    expect(text).toBe('opp:1800..2000')
  })

  it('closes a quote that was left open before adding a term', () => {
    expect(setTerm('vs:"Anna', 'speed', 'blitz')).toBe('vs:"Anna" speed:blitz')
    expect(addWord('vs:"Anna B', 'has:review')).toBe('vs:"Anna B" has:review')
  })

  it('turns two fields into a range and back', () => {
    for (const [min, max] of [['60', '70'], ['60', ''], ['', '70'], ['', '']] as const) expect(rangeFields(rangeValue(min, max))).toEqual({ min, max })
    expect(rangeFields('<70')).toEqual({ min: '', max: '70' })
  })
  it('puts a view into an address and reads it back', () => {
    const view = { query: 'result:loss vs:"Ben B"', sort: readSort('accuracy-asc') }
    expect(readView(viewParams(view))).toEqual(view)
    expect(viewParams({ query: '', sort: readSort(null) }).toString()).toBe('')
    expect(sortKey(readSort('nonsense-desc'))).toBe('date-desc')
    expect(libraryLink('diff:<0')).toBe('/library?q=diff%3A%3C0')
  })
})

describe('sorting', () => {
  const ids = (value: string) => sortFacts(all.map(([game, own]) => factsOf(game, own)), readSort(value)).map((facts) => facts.game.id)
  it('sorts both ways with unknown values last', () => {
    expect(ids('date-desc')).toEqual(['lost', 'won', 'bare'])
    expect(ids('date-asc')).toEqual(['won', 'lost', 'bare'])
    expect(ids('rating-asc')).toEqual(['lost', 'won', 'bare'])
    expect(ids('accuracy-asc')).toEqual(['lost', 'won', 'bare'])
    expect(ids('moves-desc')).toEqual(['won', 'lost', 'bare'])
    expect(ids('opening-asc')).toEqual(['lost', 'won', 'bare'])
  })
  it('works facts out again when a review arrives', () => {
    expect(factsOf(won).accuracy).toBeNull()
    expect(factsOf(won, storedReview({ gameId: 'won', whiteAccuracy: 88 })).accuracy).toBe(88)
  })
})
