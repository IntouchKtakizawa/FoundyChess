import { Dumbbell } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { MiniBoard } from '@/components/board/MiniBoard'
import { buttonClass, OutcomeBar } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'
import { useCollection } from '@/contexts/AccountContext'
import { isDue } from '@/features/openings/repertoire'
import { openingFamily, ownGames, results } from '@/features/stats/aggregate'
import type { OpeningBook } from '@/features/openings/book'
import { recentForm } from '@/features/stats/openings'
import type { Side, StoredGame } from '@/types'
import { cx, plural } from '@/utils'
import { theoryLine } from './openings/theory'

interface Card {
  key: string
  name: string
  side: Side
  eco?: string
  games: StoredGame[]
  fen: string
}

/** Cards for the openings you played most, with a still board, a segmented result bar and recent form. */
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
        return { key, name: key.slice(2), side: key[0] as Side, eco: newest[0]!.opening!.eco, games: newest, fen: theoryLine(newest[0]!, book).fen }
      })
      .sort((a, b) => b.games.length - a.games.length)
      .slice(0, limit)
  }, [book, games, limit])
  if (!cards.length) {
    return (
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <EmptyArt kind="openings" className="h-24" />
        <p className="max-w-md text-sm text-muted">No games with a recognised opening in this selection.</p>
      </div>
    )
  }
  return (
    <ul className={cx('grid grid-cols-1 gap-3', !dense && 'sm:grid-cols-2 xl:grid-cols-3')} data-testid="opening-cards">
      {cards.map((card) => {
        const total = results(card.games)
        const form = recentForm(card.games)
        const saved = (lines ?? []).filter((line) => line.side === card.side && openingFamily(line.name) === card.name)
        const due = saved.filter((line) => isDue(line)).length
        const win = total.games ? Math.round((total.win / total.games) * 100) : null
        return (
          <li key={card.key} className="panel flex min-w-0 gap-4 p-3.5 transition-colors hover:border-line-strong">
            <div className="relative w-24 shrink-0 self-start sm:w-28">
              <MiniBoard fen={card.fen} orientation={card.side} className="w-full" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="min-w-0">
                <p className="display truncate text-[0.9375rem]" title={card.name}>
                  {card.name}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[0.75rem] text-muted">
                  <span aria-hidden className={cx('size-2.5 rounded-full border border-line-strong', card.side === 'w' ? 'bg-white' : 'bg-black')} />
                  {card.side === 'w' ? 'White' : 'Black'}
                  {card.eco && <span className="font-mono">· {card.eco}</span>}
                  <span>· {plural(card.games.length, 'game')}</span>
                </p>
              </div>
              <div className="flex items-end justify-between gap-2">
                <p className="stat-num text-[1.75rem]">
                  {win === null ? '–' : `${win}%`} <span className="text-[0.75rem] font-medium tracking-normal text-muted">wins</span>
                </p>
                {form && (
                  <span className="pb-0.5 text-[0.8125rem] text-muted tabular-nums" title="Score in the last five games, and the change against all earlier games with this opening">
                    Last 5: {Math.round(form.recent * 100)}% ({form.change > 0 ? '+' : ''}
                    {Math.round(form.change * 100)})
                  </span>
                )}
              </div>
              <OutcomeBar win={total.win} draw={total.draw} loss={total.loss} className="h-2.5" />
              <p className="flex gap-3 text-[0.8125rem] tabular-nums">
                <span className="text-pos">{total.win}W</span>
                <span className="text-muted">{total.draw}D</span>
                <span className="text-neg">{total.loss}L</span>
              </p>
              <p className="text-[0.75rem] text-muted">{saved.length ? `${plural(saved.length, 'saved line')}, ${due} due` : 'No line saved for training yet'}</p>
              <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-[0.8125rem] font-medium">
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
