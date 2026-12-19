import type { CoachFacts } from './types'

const MOVE_TOKEN = /\b(?:O-O(?:-O)?|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8]=[QRBN])[+#]?/g

const bare = (san: string) => san.replace(/[+#]/g, '')

/**
 * Moves named in generated text that the engine never mentioned. Plain pawn moves
 * such as "e4" are skipped because the same letters also name squares.
 */
export function unsupportedMoves(text: string, facts: CoachFacts): string[] {
  const allowed = new Set(
    [...facts.mainLine, facts.move?.san, facts.move?.bestSan, ...(facts.move?.bestLine ?? []), ...(facts.move?.replyLine ?? [])]
      .filter((san): san is string => Boolean(san))
      .map(bare),
  )
  return [...new Set((text.match(MOVE_TOKEN) ?? []).map(bare))].filter((san) => !allowed.has(san))
}
