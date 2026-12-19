import { Download, Import, Library, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { GameRow } from '@/components/GameRow'
import { Button, buttonClass, EmptyState, IconButton, Loading, PageHeader, Select } from '@/components/ui'
import { useCollection, useStore } from '@/contexts/AccountContext'
import { useToast } from '@/contexts/ToastContext'
import { SOURCE_LABELS, SPEED_LABELS } from '@/features/chess/library'
import type { GameSource, Speed, StoredGame } from '@/types'
import { plural } from '@/utils'

const PAGE = 50

export default function LibraryPage() {
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const store = useStore()
  const notify = useToast()
  const [query, setQuery] = useState('')
  const [source, setSource] = useState<GameSource | ''>('')
  const [speed, setSpeed] = useState<Speed | ''>('')
  const [reviewed, setReviewed] = useState<'' | 'yes' | 'no'>('')
  const [limit, setLimit] = useState(PAGE)
  const reviewOf = useMemo(() => new Map(reviews?.map((review) => [review.gameId, review])), [reviews])
  const shown = useMemo(() => {
    const text = query.trim().toLowerCase()
    return (games ?? [])
      .filter(
        (game) =>
          (!source || game.source === source) &&
          (!speed || game.speed === speed) &&
          (!reviewed || reviewOf.has(game.id) === (reviewed === 'yes')) &&
          (!text || `${game.white} ${game.black} ${game.opening?.name ?? ''} ${game.opening?.eco ?? ''}`.toLowerCase().includes(text)),
      )
      .sort((a, b) => b.playedAt - a.playedAt)
  }, [games, query, reviewOf, reviewed, source, speed])

  if (!games || !reviews) return <Loading />

  const remove = async (game: StoredGame) => {
    const review = reviewOf.get(game.id)
    await store.remove('games', game.id)
    if (review) await store.remove('reviews', review.id)
    notify('Game deleted', {
      action: {
        label: 'Undo',
        run: () => {
          const updatedAt = Date.now()
          void store.put('games', { ...game, updatedAt })
          if (review) void store.put('reviews', { ...review, updatedAt })
        },
      },
    })
  }
  const exportAll = () => {
    const url = URL.createObjectURL(new Blob([shown.map((game) => game.pgn).join('\n')], { type: 'application/x-chess-pgn' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'foundychess-games.pgn'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <PageHeader
        title="Game library"
        intro={games.length ? `${plural(games.length, 'game')}, ${reviewOf.size} reviewed` : undefined}
        actions={
          <>
            <Button icon={Download} disabled={!shown.length} onClick={exportAll}>
              Export PGN
            </Button>
            <Link to="/import" className={buttonClass('primary')}>
              <Import size={16} aria-hidden />
              Import games
            </Link>
          </>
        }
      />
      {!games.length ? (
        <EmptyState
          icon={Library}
          title="Your library is empty"
          action={
            <Link to="/import" className={buttonClass('secondary')}>
              Import games
            </Link>
          }
        >
          Games you import, play here or save from the analysis board are listed on this page.
        </EmptyState>
      ) : (
        <>
          <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_repeat(3,auto)]">
            <label>
              <span className="sr-only">Search by player or opening</span>
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by player or opening" className="field min-h-10 text-sm" />
            </label>
            <Select label="Source" hideLabel value={source} onChange={(event) => setSource(event.target.value as GameSource | '')}>
              <option value="">All sources</option>
              {Object.entries(SOURCE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
            <Select label="Time control" hideLabel value={speed} onChange={(event) => setSpeed(event.target.value as Speed | '')}>
              <option value="">All time controls</option>
              {Object.entries(SPEED_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
            <Select label="Review state" hideLabel value={reviewed} onChange={(event) => setReviewed(event.target.value as '' | 'yes' | 'no')}>
              <option value="">Reviewed or not</option>
              <option value="yes">Reviewed</option>
              <option value="no">Not reviewed</option>
            </Select>
          </div>
          {shown.length ? (
            <ul className="panel overflow-hidden">
              {shown.slice(0, limit).map((game) => (
                <GameRow key={game.id} game={game} review={reviewOf.get(game.id)}>
                  <IconButton label={`Delete ${game.white} vs ${game.black}`} icon={Trash2} onClick={() => void remove(game)} className="mr-1.5" />
                </GameRow>
              ))}
            </ul>
          ) : (
            <p className="panel p-5 text-sm text-muted">No games match these filters.</p>
          )}
          {shown.length > limit && (
            <Button className="mt-3 w-full" onClick={() => setLimit((value) => value + PAGE)}>
              Show more ({shown.length - limit} left)
            </Button>
          )}
        </>
      )}
    </>
  )
}
