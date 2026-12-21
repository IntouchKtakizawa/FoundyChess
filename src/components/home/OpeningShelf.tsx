import { Dumbbell } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { MiniBoard } from '@/components/board/MiniBoard'
import { buttonClass, OutcomeBar } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { parsePgn } from '@/features/chess/pgn'
import { START_FEN } from '@/features/chess/position'
import { mainline } from '@/features/chess/tree'
import type { OpeningBook } from '@/features/openings/book'
import { isDue } from '@/features/openings/repertoire'
import { openingFamily, ownGames, results } from '@/features/stats/aggregate'
import type { Side, StoredGame } from '@/types'
import { cx, plural } from '@/utils'

interface Shelf {
  key: string
  name: string
  side: Side
  eco?: string
  games: StoredGame[]
  fen: string
}

/** Last position that still has an opening name, so the board shows where theory ended. */
function theoryFen(game: StoredGame, book: OpeningBook | null): string {
  try {
    const fens = mainline(parsePgn(game.pgn)).map((node) => node.fen)
    if (!book) return fens[Math.min(8, fens.length - 1)] ?? START_FEN
    for (let i = Math.min(fens.length, 60) - 1; i >= 0; i -= 1) if (book.nameAt(fens[i]!)) return fens[i]!
    return fens[Math.min(8, fens.length - 1)] ?? START_FEN
  } catch {
    return START_FEN
  }
}

/** A row of cover-art cards for the openings you play most: still board, win rate, result bar, one action. */
export function OpeningShelf({ games, book, limit = 6 }: { games: readonly StoredGame[]; book: OpeningBook | null; limit?: number }) {
  const lines = useCollection('repertoire')
  const shelf = useMemo<Shelf[]>(() => {
    const groups = new Map<string, StoredGame[]>()
    for (const game of ownGames(games)) {
      if (!game.opening || !game.userSide) continue
      const key = `${game.userSide}|${openingFamily(game.opening.name)}`
      groups.set(key, [...(groups.get(key) ?? []), game])
    }
    return [...groups]
      .map(([key, list]) => {
        const newest = [...list].sort((a, b) => b.playedAt - a.playedAt)
        return { key, name: key.slice(2), side: key[0] as Side, eco: newest[0]!.opening!.eco, games: newest, fen: theoryFen(newest[0]!, book) }
      })
      .sort((a, b) => b.games.length - a.games.length)
      .slice(0, limit)
  }, [book, games, limit])
  if (!shelf.length) return null
  return (
    <ul className="scroll-thin -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pt-1 pb-3" data-testid="opening-cards">
      {shelf.map((card) => {
        const total = results(card.games)
        const win = total.games ? Math.round((total.win / total.games) * 100) : null
        const saved = (lines ?? []).filter((line) => line.side === card.side && openingFamily(line.name) === card.name)
        const due = saved.filter((line) => isDue(line)).length
        return (
          <li key={card.key} className="panel w-44 shrink-0 snap-start overflow-hidden transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-accent/60">
            <div className="relative">
              <MiniBoard fen={card.fen} orientation={card.side} className="w-full rounded-none" />
              <span className="absolute top-1.5 left-1.5 flex items-center gap-1 rounded-full bg-black/65 px-1.5 py-0.5 text-[0.6875rem] font-medium text-white">
                <span aria-hidden className={cx('size-2 rounded-full border border-white/50', card.side === 'w' ? 'bg-white' : 'bg-black')} />
                {card.side === 'w' ? 'White' : 'Black'}
              </span>
            </div>
            <div className="space-y-1.5 p-3">
              <p className="truncate text-sm font-semibold" title={card.name}>{card.name}</p>
              <p className="text-[0.75rem] text-muted">
                {card.eco && <span className="font-mono">{card.eco} · </span>}
                {plural(card.games.length, 'game')}
              </p>
              <p className="flex items-baseline gap-1.5">
                <span className={cx('stat-num text-2xl', win !== null && win >= 50 ? 'text-pos' : 'text-text')}>{win === null ? '–' : `${win}%`}</span>
                <span className="text-[0.75rem] text-muted">wins</span>
              </p>
              <OutcomeBar win={total.win} draw={total.draw} loss={total.loss} />
              <p className="text-[0.75rem] text-muted">{saved.length ? `${plural(saved.length, 'saved line')}, ${due} due` : 'No line saved yet'}</p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1 text-[0.8125rem] font-medium">
                <Link to={due ? '/training?section=openings' : '/openings'} className={buttonClass('primary', 'sm')}>
                  <Dumbbell size={14} aria-hidden />
                  Train
                </Link>
                <Link to={`/analysis?game=${encodeURIComponent(card.games[0]!.id)}`} className="py-1 text-accent-text underline underline-offset-4">
                  Review
                </Link>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
