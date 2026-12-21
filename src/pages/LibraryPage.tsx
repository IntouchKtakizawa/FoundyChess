import { Download, Filter, Import, LayoutList, Library, Rows3, RefreshCw, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar, PlatformBadge } from '@/components/ui/Avatar'
import { Button, Card, EmptyState, IconButton, Loading, OutcomeBar, PageHeader, ResultStrip, Select } from '@/components/ui'
import { DayHeading, GameCard } from '@/components/games/GameCard'
import { ImportDrawer } from '@/components/imports/ImportDrawer'
import { useCollection, useStore } from '@/contexts/AccountContext'
import { useToast } from '@/contexts/ToastContext'
import { SOURCE_LABELS, SPEED_LABELS, userResult } from '@/features/chess/library'
import { groupByDay, recentResults, SORT_LABELS, summarisePlayer, type GameSort } from '@/features/games/view'
import { fetchArchive, fetchArchives } from '@/features/imports/chesscom'
import { fetchLichessGames } from '@/features/imports/lichess'
import { lichessToken } from '@/features/imports/lichessAuth'
import { savedAccounts } from '@/features/imports/accounts'
import { importGames } from '@/features/imports/save'
import type { RemoteGame } from '@/features/imports/types'
import { results, reviewByGame, userAccuracy } from '@/features/stats/aggregate'
import type { GameSource, Side, Speed, StoredGame } from '@/types'
import { cx, errorMessage, plural } from '@/utils'

const PAGE = 50
const VIEW_KEY = 'foundychess:games-view'
type View = 'detailed' | 'compact'

function readView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'compact' ? 'compact' : 'detailed'
  } catch {
    return 'detailed'
  }
}

function dayTally(items: StoredGame[]) {
  const { win, draw, loss } = results(items.filter((game) => game.userSide))
  return { wins: win, draws: draw, losses: loss }
}

export default function LibraryPage() {
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const store = useStore()
  const notify = useToast()
  const [query, setQuery] = useState('')
  const [source, setSource] = useState<GameSource | ''>('')
  const [speed, setSpeed] = useState<Speed | ''>('')
  const [reviewed, setReviewed] = useState<'' | 'yes' | 'no'>('')
  const [side, setSide] = useState<Side | ''>('')
  const [outcome, setOutcome] = useState<'' | 'win' | 'draw' | 'loss'>('')
  const [sort, setSort] = useState<GameSort>('newest')
  const [view, setView] = useState<View>(readView)
  const [filters, setFilters] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const reviewOf = useMemo(() => reviewByGame(reviews ?? []), [reviews])
  const summary = useMemo(() => summarisePlayer(games ?? []), [games])
  const own = useMemo(() => (games ?? []).filter((game) => game.userSide && (!speed || game.speed === speed)), [games, speed])
  const record = useMemo(() => results(own), [own])
  const strip = useMemo(() => recentResults(own), [own])
  const accounts = savedAccounts()
  const canRefresh = Boolean(accounts.chesscom || (accounts.lichess && lichessToken()))

  const shown = useMemo(() => {
    const text = query.trim().toLowerCase()
    const list = (games ?? []).filter(
      (game) =>
        (!source || game.source === source) &&
        (!speed || game.speed === speed) &&
        (!side || game.userSide === side) &&
        (!outcome || userResult(game) === outcome) &&
        (!reviewed || reviewOf.has(game.id) === (reviewed === 'yes')) &&
        (!text || `${game.white} ${game.black} ${game.opening?.name ?? ''} ${game.opening?.eco ?? ''}`.toLowerCase().includes(text)),
    )
    const accuracy = (game: StoredGame) => userAccuracy(game, reviewOf.get(game.id)) ?? -1
    return list.sort((a, b) => (sort === 'oldest' ? a.playedAt - b.playedAt : sort === 'accuracy' ? accuracy(b) - accuracy(a) || b.playedAt - a.playedAt : sort === 'moves' ? b.plies - a.plies : b.playedAt - a.playedAt))
  }, [games, outcome, query, reviewOf, reviewed, side, sort, source, speed])
  const activeFilters = [source, speed, reviewed, side, outcome].filter(Boolean).length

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
  /** Fetches the newest games of the accounts used before. Games already stored are skipped by importGames. */
  const refresh = async () => {
    setRefreshing(true)
    try {
      const found: RemoteGame[] = []
      if (accounts.chesscom) {
        const [latest] = await fetchArchives(accounts.chesscom)
        if (latest) found.push(...(await fetchArchive(latest, accounts.chesscom)).games)
      }
      if (accounts.lichess && lichessToken()) found.push(...(await fetchLichessGames(accounts.lichess, { max: 30, token: lichessToken() })).games)
      const { added, duplicates } = await importGames(store, found)
      notify(added.length ? `${plural(added.length, 'new game')} added` : `No new games${duplicates ? `, ${duplicates} already in your library` : ''}`)
    } catch (error) {
      notify(errorMessage(error), { tone: 'error' })
    } finally {
      setRefreshing(false)
    }
  }
  const chooseView = (next: View) => {
    setView(next)
    try {
      localStorage.setItem(VIEW_KEY, next)
    } catch {
      // The choice then lasts for this visit only.
    }
  }
  const grouped = sort === 'newest' || sort === 'oldest'
  const page = shown.slice(0, limit)
  const groups = grouped ? groupByDay(page) : [{ heading: 'Games', items: page }]
  const reviewedCount = reviewOf.size

  return (
    <>
      <PageHeader title="Games" intro={games.length ? `${plural(games.length, 'game')}, ${reviewedCount} reviewed` : undefined} />
      {!games.length ? (
        <EmptyState
          icon={Library}
          title="Your library is empty"
          action={
            <Button variant="primary" icon={Import} onClick={() => setDrawer(true)}>
              Import games
            </Button>
          }
        >
          Games you import, play here or save from the analysis board are listed on this page.
        </EmptyState>
      ) : (
        <>
          {summary.name && (
            <Card className="mb-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <Avatar name={summary.name} size={56} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-xl leading-tight font-bold"><span className="truncate">{summary.name}</span>{summary.source && <PlatformBadge source={summary.source} />}</p>
                  <p className="text-[0.8125rem] text-muted">
                    {record.games ? `${record.win}W ${record.draw}D ${record.loss}L${speed ? `, ${SPEED_LABELS[speed].toLowerCase()}` : ''}` : 'no finished games'}
                  </p>
                </div>
                <ul aria-label="Ratings by time control" className="flex flex-wrap gap-2">
                  {summary.ratings.slice(0, 4).map((item) => (
                    <li key={item.speed}>
                      <button
                        type="button"
                        aria-pressed={speed === item.speed}
                        onClick={() => setSpeed(speed === item.speed ? '' : item.speed)}
                        className={cx('tactile min-w-24 rounded-lg border px-3 py-1.5 text-left', speed === item.speed ? 'ring-accent bg-raised' : 'border-line hover:border-line-strong')}
                      >
                        <span className="block text-[0.6875rem] tracking-wide text-muted uppercase">{SPEED_LABELS[item.speed]}</span>
                        <span className="stat-num text-xl">{item.rating}</span>
                        {item.change !== 0 && <span className={cx('ml-1.5 font-mono text-[0.75rem]', item.change > 0 ? 'text-pos' : 'text-neg')}>{item.change > 0 ? '+' : ''}{item.change}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              {strip.length > 0 && (
                <div className="mt-3">
                  <ResultStrip results={strip} />
                  <OutcomeBar win={record.win} draw={record.draw} loss={record.loss} className="mt-2" />
                </div>
              )}
            </Card>
          )}

          <div className="mb-3 flex flex-wrap items-center gap-2">
            <label className="relative min-w-48 flex-1">
              <span className="sr-only">Search by player or opening</span>
              <Search size={15} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
              <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(PAGE) }} placeholder="Search by player or opening" className="field min-h-10 pl-9 text-sm" />
            </label>
            <Select label="Sort" hideLabel value={sort} onChange={(event) => setSort(event.target.value as GameSort)}>
              {Object.entries(SORT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
            <Button icon={Filter} aria-expanded={filters} onClick={() => setFilters((value) => !value)}>
              Filters{activeFilters ? ` (${activeFilters})` : ''}
            </Button>
            <div role="group" aria-label="Layout" className="flex">
              <IconButton label="Detailed cards" icon={Rows3} active={view === 'detailed'} onClick={() => chooseView('detailed')} />
              <IconButton label="Compact list" icon={LayoutList} active={view === 'compact'} onClick={() => chooseView('compact')} />
            </div>
            {canRefresh && (
              <Button icon={RefreshCw} busy={refreshing} onClick={() => void refresh()}>
                Refresh
              </Button>
            )}
            <Button icon={Download} disabled={!shown.length} onClick={exportAll}>
              Export PGN
            </Button>
            <Button variant="primary" icon={Import} onClick={() => setDrawer(true)}>
              Import games
            </Button>
          </div>

          {filters && (
            <div className="panel mb-3 grid gap-3 p-3 sm:grid-cols-3 lg:grid-cols-5">
              <Select label="Source" value={source} onChange={(event) => { setSource(event.target.value as GameSource | ''); setLimit(PAGE) }}>
                <option value="">All sources</option>
                {Object.entries(SOURCE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <Select label="Time control" value={speed} onChange={(event) => { setSpeed(event.target.value as Speed | ''); setLimit(PAGE) }}>
                <option value="">All time controls</option>
                {Object.entries(SPEED_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <Select label="Your colour" value={side} onChange={(event) => { setSide(event.target.value as Side | ''); setLimit(PAGE) }}>
                <option value="">Either</option>
                <option value="w">White</option>
                <option value="b">Black</option>
              </Select>
              <Select label="Result" value={outcome} onChange={(event) => { setOutcome(event.target.value as typeof outcome); setLimit(PAGE) }}>
                <option value="">Any result</option>
                <option value="win">Won</option>
                <option value="draw">Drawn</option>
                <option value="loss">Lost</option>
              </Select>
              <Select label="Review state" value={reviewed} onChange={(event) => { setReviewed(event.target.value as '' | 'yes' | 'no'); setLimit(PAGE) }}>
                <option value="">Reviewed or not</option>
                <option value="yes">Reviewed</option>
                <option value="no">Not reviewed</option>
              </Select>
            </div>
          )}

          {shown.length ? (
            <div data-testid="game-list">
              {groups.map((group) => (
                <section key={group.heading} aria-label={group.heading} className="mt-4 first:mt-0">
                  {grouped && <DayHeading count={group.items.length} {...dayTally(group.items)}>{group.heading}</DayHeading>}
                  <ul className={cx('grid gap-2', view === 'compact' && 'gap-1.5')}>
                    {group.items.map((game) => (
                      <GameCard
                        key={game.id}
                        game={game}
                        review={reviewOf.get(game.id)}
                        detailed={view === 'detailed'}
                        actions={<IconButton label={`Delete ${game.white} vs ${game.black}`} icon={Trash2} onClick={() => void remove(game)} />}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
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
      <ImportDrawer open={drawer} onClose={() => setDrawer(false)} />
    </>
  )
}
