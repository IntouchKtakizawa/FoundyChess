import { displayKind } from '@/features/analysis/display'
import { isError, CLASS_INFO } from '@/features/analysis/method'
import { parsePgn, toPgn } from '@/features/chess/pgn'
import { addMove, annotate, getNode, mainline, type GameTree, type MoveNode } from '@/features/chess/tree'
import type { MoveClass, ReviewedMove, Score, StoredGame, StoredReview } from '@/types'
import { slicer } from './slices'

/** Standard glyphs: $1 good, $2 mistake, $3 brilliant, $4 blunder, $6 dubious. The other classes have none. */
export const CLASS_NAGS: Partial<Record<MoveClass, number>> = { brilliant: 3, great: 1, inaccuracy: 6, missed: 6, mistake: 2, blunder: 4 }

/** Engine moves written for a better continuation. */
const LINE_PLIES = 8

/** "[%eval 0.31]", or "[%eval #-3]" when Black mates. Nothing once mate is on the board: there is no position left to judge. */
export function evalCommand(score: Score): string | null {
  if (score.kind === 'cp') return `[%eval ${(score.cp / 100).toFixed(2)}]`
  return score.moves === 0 ? null : `[%eval #${score.winner === 'b' ? '-' : ''}${score.moves}]`
}

const patch = (tree: GameTree, id: number, change: Partial<MoveNode>): GameTree => ({ ...tree, nodes: { ...tree.nodes, [id]: { ...getNode(tree, id), ...change } } })

/**
 * The game with its stored review written in: evaluation, glyph and, where the player went wrong,
 * the engine's line as a variation. Only moves the review covers get an evaluation; when the game
 * was changed afterwards, that ends at the first move that differs. Evaluations and main-line glyphs
 * from the source file are left out, so that everything the Annotator tag stands for is the engine's.
 * Comments, clocks and variations stay. Without a usable review this is the plain PGN.
 */
export function annotatedPgn(game: Pick<StoredGame, 'pgn'>, review: StoredReview | undefined): string {
  const source = parsePgn(game.pgn)
  const line = mainline(source)
  const covered: ReviewedMove[] = []
  for (const move of [...(review?.moves ?? [])].sort((a, b) => a.ply - b.ply)) {
    if (move.ply !== covered.length + 1 || line[move.ply]?.uci !== move.uci) break
    covered.push(move)
  }
  if (!review || !covered.length) return toPgn(source)

  let tree = source
  for (const node of Object.values(source.nodes)) {
    const commands = node.commands?.filter((command) => !command.startsWith('[%eval'))
    if (commands?.length !== node.commands?.length) tree = patch(tree, node.id, { commands })
  }
  for (const node of line) {
    if (node.nags) tree = patch(tree, node.id, { nags: node.nags.filter((nag) => nag > 6) })
  }
  for (const move of covered) {
    const { id, parent } = line[move.ply]!
    const { nags = [], commands = [], comment } = getNode(tree, id)
    const kind = displayKind(move)
    const nag = CLASS_NAGS[kind]
    const evaluation = evalCommand(move.score)
    const wrong = isError(kind)
    const better = wrong && move.bestSan && move.bestUci !== move.uci ? move.bestSan : null
    const words = wrong ? `${CLASS_INFO[kind].label}.${better ? ` ${better} was best.` : ''}` : ''
    tree = patch(tree, id, {
      nags: nag ? [nag, ...nags] : nags,
      commands: evaluation ? [evaluation, ...commands] : commands,
    })
    if (words) tree = annotate(tree, id, { comment: comment ? `${words} ${comment}` : words })
    if (!better || parent === null) continue
    // Stored lines start with the best move. A review without a line still names that move.
    let at = parent
    for (const san of (move.bestLine.length ? move.bestLine : [better]).slice(0, LINE_PLIES)) {
      const added = addMove(tree, at, san)
      if (!added) break
      tree = added.tree
      at = added.id
    }
  }
  const annotator = `${review.engine}, depth ${review.depth} (FoundyChess review)`
  const earlier = source.headers.Annotator
  return toPgn({ ...tree, headers: { ...tree.headers, Annotator: earlier && earlier !== annotator ? `${earlier}; ${annotator}` : annotator } })
}

/** One file with many games, a blank line between them. Works in slices because each annotated game has to be parsed. */
export async function exportPgn(
  games: readonly StoredGame[],
  options: { reviews?: ReadonlyMap<string, StoredReview>; onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<string> {
  const { reviews, onProgress, signal } = options
  const out: string[] = []
  const slice = slicer()
  for (const [index, game] of games.entries()) {
    if (signal?.aborted) break
    let text = game.pgn
    const review = reviews?.get(game.id)
    if (review) {
      try {
        text = annotatedPgn(game, review)
      } catch {
        // A stored game that cannot be read any more is still exported as it is.
      }
    }
    out.push(`${text.trim()}\n`)
    if (reviews && (await slice())) onProgress?.(index + 1, games.length)
  }
  return out.join('\n')
}

/** Saves a text as a file. The address is given up a minute later: some browsers start reading it only after the click. */
export function downloadText(name: string, text: string, type = 'application/x-chess-pgn'): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export const pgnFileName = (game: Pick<StoredGame, 'white' | 'black'>): string => `${`${game.white}-vs-${game.black}`.replace(/[^\p{L}\p{N}-]+/gu, '_')}.pgn`
