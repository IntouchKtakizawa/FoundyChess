import { describe, expect, it, vi } from 'vitest'
import { engineCoach } from '@/features/coach/engineCoach'
import { unsupportedMoves } from '@/features/coach/grounding'
import { createRemoteCoach } from '@/features/coach/remoteCoach'
import type { CoachFacts } from '@/features/coach/types'
import { START_FEN } from '@/features/chess/position'
import { respond } from '../helpers'

const facts: CoachFacts = {
  fen: 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4',
  side: 'b',
  score: { kind: 'mate', moves: 0, winner: 'w' },
  mainLine: [],
  move: {
    san: 'Nf6',
    label: '3... Nf6',
    fenBefore: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
    fenAfter: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    classification: 'blunder',
    expectedBefore: 0.55,
    expectedAfter: 0,
    bestSan: 'g6',
    bestLine: ['g6', 'Qf3', 'Nf6'],
    replyLine: ['Qxf7#'],
    isSacrifice: false,
    missedMateIn: null,
  },
}

describe('engine coach', () => {
  it('explains a blunder only with moves the engine gave', async () => {
    const answer = await engineCoach.ask('why', facts)
    const text = answer.text.join(' ')
    expect(answer.origin).toBe('engine-rules')
    expect(text).toContain('Qxf7#')
    expect(unsupportedMoves(text, facts)).toEqual([])
  })

  it('names the better move', async () => {
    expect((await engineCoach.ask('alternative', facts)).text.join(' ')).toContain('g6')
  })

  it('offers only questions that fit', () => {
    expect(engineCoach.questions(facts)).toEqual(expect.arrayContaining(['why', 'alternative']))
    expect(engineCoach.questions(facts)).not.toContain('sacrifice')
    expect(engineCoach.questions({ fen: START_FEN, side: 'w', score: null, mainLine: [] })).not.toContain('why')
  })
})

describe('remote coach', () => {
  const ask = (body: unknown, status = 200) => createRemoteCoach('https://coach.example', vi.fn(async () => respond(body, status)) as unknown as typeof fetch).ask('why', facts)

  it('passes grounded text through', async () => {
    expect(await ask({ text: ['After Nf6 comes Qxf7#.'] })).toEqual({ text: ['After Nf6 comes Qxf7#.'], origin: 'language-model' })
  })

  it('falls back when text invents a move, is malformed, or the server fails', async () => {
    for (const reply of [ask({ text: ['Rxh7 wins at once.'] }), ask({ text: 'x' }), ask({}), ask({}, 500)]) expect((await reply).origin).toBe('engine-rules')
  })
})
