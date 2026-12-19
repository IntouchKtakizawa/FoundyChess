import { readFileSync } from 'node:fs'
import { Store } from '@/services/store'
import type { PuzzleAttempt, ReviewedMove, StoredGame, StoredReview } from '@/types'

let profile = 0
/** A fresh, empty database per test. */
export const freshStore = (name = 'test') => new Store(`${name}-${(profile += 1)}`)

export const readData = <T>(path: string): T => JSON.parse(readFileSync(`public/${path}`, 'utf8')) as T

export const respond = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers })

export function storedGame(change: Partial<StoredGame> = {}): StoredGame {
  return { id: 'g1', updatedAt: 1000, source: 'lichess', pgn: '1. e4 e5 1-0', white: 'Anna', black: 'Ben', result: '1-0', playedAt: 1000, speed: 'blitz', userSide: 'w', plies: 2, ...change }
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export function reviewedMove(change: Partial<ReviewedMove> = {}): ReviewedMove {
  return { ply: 1, side: 'w', san: 'f3', uci: 'f2f3', fenBefore: START, fenAfter: START, score: { kind: 'cp', cp: -60 }, bestUci: 'e2e4', bestSan: 'e4', bestLine: ['e4'], replyLine: ['e5'], loss: 0.12, gap: 0, weight: 1, accuracy: 62, classification: 'mistake', isTheory: false, isSacrifice: false, missedMateIn: null, missedOpportunity: false, ...change }
}

export function storedReview(change: Partial<StoredReview> = {}): StoredReview {
  return { id: 'r1', updatedAt: 1000, gameId: 'g1', engine: 'Stockfish', preset: 'standard', depth: 13, methodVersion: 1, whiteAccuracy: 80, blackAccuracy: 70, startScore: { kind: 'cp', cp: 30 }, moves: [], critical: [], ...change }
}

let attempts = 0
export function attempt(change: Partial<PuzzleAttempt> = {}): PuzzleAttempt {
  attempts += 1
  return { id: `a${attempts}`, updatedAt: attempts, puzzleId: `p${attempts}`, puzzleRating: 1000, themes: [], solved: true, usedHint: false, rated: true, levelAfter: 1000, mode: 'random', attemptedAt: attempts, ...change }
}
