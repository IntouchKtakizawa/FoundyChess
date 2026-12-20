import type { Commentary } from '@/features/analysis/commentary'
import { isError } from '@/features/analysis/method'
import type { MoveClass, Score, Side } from '@/types'

/**
 * Contract between the app and anything that explains chess in words.
 *
 * A provider receives facts that Stockfish already established and may only
 * rephrase them. `grounding.ts` enforces this for providers that generate text.
 */
export type CoachQuestion = 'why' | 'alternative' | 'sacrifice' | 'plan'

export interface CoachFacts {
  /** Position the question is about. */
  fen: string
  side: Side
  score: Score | null
  /** Engine main line from `fen`, in SAN. */
  mainLine: string[]
  /** Present when the question is about a reviewed move. */
  move?: {
    san: string
    label: string
    fenBefore: string
    fenAfter: string
    classification: MoveClass
    expectedBefore: number
    expectedAfter: number
    bestSan: string | null
    bestLine: string[]
    replyLine: string[]
    isSacrifice: boolean
    missedMateIn: number | null
    /** Explanation written by fixed rules from the board and the engine lines. */
    commentary?: Commentary
  }
}

export interface CoachAnswer {
  text: string[]
  /** Who wrote the words. Shown to the user. */
  origin: 'engine-rules' | 'language-model'
}

export interface CoachProvider {
  id: string
  /** Questions that make sense for these facts. */
  questions(facts: CoachFacts): CoachQuestion[]
  ask(question: CoachQuestion, facts: CoachFacts, signal?: AbortSignal): Promise<CoachAnswer>
}

export const QUESTION_TEXT: Record<CoachQuestion, (facts: CoachFacts) => string> = {
  why: (facts) => `Why was ${facts.move?.san ?? 'this'} ${isPoor(facts) ? 'a problem' : 'a good move'}?`,
  alternative: () => 'What should I have played instead?',
  sacrifice: () => 'Why is this sacrifice good?',
  plan: (facts) => `What is the best plan for ${facts.side === 'w' ? 'White' : 'Black'}?`,
}

export function isPoor(facts: CoachFacts): boolean {
  return facts.move ? isError(facts.move.classification) : false
}
