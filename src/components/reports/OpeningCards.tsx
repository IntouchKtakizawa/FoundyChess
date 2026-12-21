import { ArrowDownRight, ArrowRight, ArrowUpRight, Dumbbell } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { MiniBoard } from '@/components/board/MiniBoard'
import { buttonClass, OutcomeBar } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { isDue } from '@/features/openings/repertoire'
import { parsePgn } from '@/features/chess/pgn'
import { mainline } from '@/features/chess/tree'
import { START_FEN } from '@/features/chess/position'
import { openingFamily, ownGames, results } from '@/features/stats/aggregate'
import type { OpeningBook } from '@/features/openings/book'
import type { Side, StoredGame } from '@/types'
import { cx, plural } from '@/utils'

interface Card {
  key: string
  name: string
  side: Side
  eco?: string
  games: StoredGame[]
  fen: string
}

/** Last position in the game that still has an opening name, so the board shows where theory ended. */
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

const MIN_FOR_TREND = 8

/** Cards for the openings you played most, with a still board, a segmented result bar and a trend. */
export function OpeningCards({ games, book, limit = 6, dense = false }: { games: readonly StoredGame[]; book: OpeningBook | null; limit?: number; dense?: boolean }) {
  const lines = useCollection('repertoire')
  const cards = useMemo<Card[]>(() => {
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
  if (!cards.length) return <p className="text-sm text-muted">No games with a recognised opening in this selection.</p>
  return (
    <ul className={cx('grid gap-3', !dense && 'sm:grid-cols-2 xl:grid-cols-3')} data-testid="opening-cards">
      {cards.map((card) => {
        const total = results(card.games)
        const recent = results(card.games.slice(0, 5))
        const trend = total.games >= MIN_FOR_TREND && recent.score !== null && total.score !== null ? recent.score - total.score : null
        const saved = (lines ?? []).filter((line) => line.side === card.side && openingFamily(line.name) === card.name)
        const due = saved.filter((line) => isDue(line)).length
        const win = total.games ? Math.round((total.win / total.games) * 100) : null
        return (
          <li key={card.key} className="panel flex gap-3 p-3 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-accent/60">
            <MiniBoard fen={card.fen} orientation={card.side} className="w-24 shrink-0 self-start shadow-[0_4px_0_rgb(0_0_0/0.4)] sm:w-28" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold" title={card.name}>
                  {card.name}
                </p>
                <p className="flex items-center gap-1.5 text-[0.75rem] text-muted">
                  <span aria-hidden className={cx('size-2.5 rounded-full border border-line-strong', card.side === 'w' ? 'bg-white' : 'bg-black')} />
                  {card.side === 'w' ? 'White' : 'Black'}
                  {card.eco && <span className="font-mono">· {card.eco}</span>}
                  <span>· {plural(card.games.length, 'game')}</span>
                </p>
              </div>
              <OutcomeBar win={total.win} draw={total.draw} loss={total.loss} />
              <p className="flex flex-wrap items-center gap-x-3 text-[0.8125rem]">
                <span className="text-pos">{total.win}W</span>
                <span className="text-muted">{total.draw}D</span>
                <span className="text-neg">{total.loss}L</span>
                <span className="font-semibold">{win === null ? '–' : `${win}% wins`}</span>
                {trend !== null && (
                  <span className={cx('inline-flex items-center gap-0.5', trend > 0.08 ? 'text-pos' : trend < -0.08 ? 'text-neg' : 'text-muted')} title="Score in the last five games against all games with this opening">
                    {trend > 0.08 ? <ArrowUpRight size={14} aria-hidden /> : trend < -0.08 ? <ArrowDownRight size={14} aria-hidden /> : <ArrowRight size={14} aria-hidden />}
                    {trend > 0.08 ? 'Improving' : trend < -0.08 ? 'Slipping' : 'Steady'}
                  </span>
                )}
              </p>
              <p className="text-[0.75rem] text-muted">{saved.length ? `${plural(saved.length, 'saved line')}, ${due} due` : 'No line saved for training yet'}</p>
              <div className="mt-auto flex flex-wrap items-center gap-2 text-[0.8125rem] font-medium">
                <Link to={due ? '/training?section=openings' : '/openings'} className={buttonClass('primary', 'sm')}>
                  <Dumbbell size={14} aria-hidden />
                  Train
                </Link>
                <Link to={`/analysis?game=${encodeURIComponent(card.games[0]!.id)}`} className="text-accent-text underline underline-offset-4">
                  Review latest
                </Link>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
