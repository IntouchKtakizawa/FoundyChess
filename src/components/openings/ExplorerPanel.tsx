import { Link } from 'react-router'
import { useEffect, useState } from 'react'
import { Button, buttonClass, Notice, Segmented, Skeleton } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'
import { useCollection } from '@/contexts/AccountContext'
import { ImportError } from '@/features/imports/http'
import { lichessToken } from '@/features/imports/lichessAuth'
import { buildLibraryIndex, DATASETS, fetchExplorer, totalOf, type Dataset, type ExplorerPosition, type LibraryIndex } from '@/features/openings/explorer'
import { cx, errorMessage } from '@/utils'

const LIMIT = 8

const SEGMENTS = [
  { key: 'white', label: 'White wins', background: 'var(--eval-white)', color: 'var(--eval-black)' },
  { key: 'draws', label: 'Draws', background: '#8b93a1', color: '#101216' },
  { key: 'black', label: 'Black wins', background: 'var(--eval-black)', color: 'var(--eval-white)' },
] as const

/** White, draw and Black as three segments of one bar, with the share written inside the wide ones. */
function SplitBar({ item, className }: { item: { white: number; draws: number; black: number }; className?: string }) {
  const sum = totalOf(item)
  const parts = SEGMENTS.map((segment) => (item[segment.key] / sum) * 100)
  return (
    <span
      role="img"
      aria-label={`${SEGMENTS.map((segment, i) => `${Math.round(parts[i]!)}% ${segment.label.toLowerCase()}`).join(', ')}`}
      className={cx('flex h-6 gap-px overflow-hidden rounded-md text-[0.6875rem] font-bold ring-1 ring-line-strong ring-inset', className)}
    >
      {SEGMENTS.map((segment, i) => (
        <span key={segment.key} className="flex items-center justify-center overflow-hidden" style={{ width: `${parts[i]}%`, background: segment.background, color: segment.color }}>
          {parts[i]! >= 16 && `${Math.round(parts[i]!)}%`}
        </span>
      ))}
    </span>
  )
}

/** Results of every move played from the position, from masters, Lichess players or the user's own library. */
export function ExplorerPanel({ fen, names, onPlay }: { fen: string; names: ReadonlyMap<string, string>; onPlay: (san: string) => boolean }) {
  const games = useCollection('games')
  const [dataset, setDataset] = useState<Dataset>('masters')
  const [remote, setRemote] = useState<{ fen: string; dataset: Dataset; data: ExplorerPosition } | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [index, setIndex] = useState<LibraryIndex | null>(null)
  const [all, setAll] = useState(false)

  useEffect(() => {
    setError(null)
    if (dataset === 'mine') return
    const controller = new AbortController()
    // Waiting a moment avoids a request for every move while stepping through a line.
    const timer = setTimeout(() => {
      fetchExplorer(dataset, fen, lichessToken(), controller.signal).then(
        (data) => setRemote({ fen, dataset, data }),
        (reason: unknown) => !controller.signal.aborted && setError(reason instanceof Error ? reason : new Error(errorMessage(reason))),
      )
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [attempt, dataset, fen])

  useEffect(() => {
    if (dataset !== 'mine' || !games) return
    const controller = new AbortController()
    void buildLibraryIndex(games, controller.signal).then((value) => value && setIndex(value))
    return () => controller.abort()
  }, [dataset, games])

  const data = dataset === 'mine' ? index?.lookup(fen) : remote?.fen === fen && remote.dataset === dataset ? remote.data : undefined
  const total = data ? totalOf(data) : 0
  const top = data ? Math.max(1, ...data.moves.map(totalOf)) : 1
  return (
    <section aria-labelledby="explorer-title" className="panel p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow mb-0.5">Opening explorer</p>
          <h2 id="explorer-title" className="display text-[1.0625rem]">
            Results by move
          </h2>
        </div>
      </div>
      <Segmented<Dataset>
        className="max-lg:[&_label]:min-h-[44px]"
        label="Dataset"
        value={dataset}
        onChange={setDataset}
        options={(Object.keys(DATASETS) as Dataset[]).map((value) => ({ value, label: DATASETS[value].label }))}
      />
      <p className="mt-2 mb-3 text-[0.8125rem] text-muted">{DATASETS[dataset].about}</p>
      {error ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-6 text-center">
          <EmptyArt kind="openings" className="h-20" />
          <Notice
            tone="error"
            action={
              error instanceof ImportError && error.code === 'sign-in' ? (
                <Link to="/import" className={buttonClass('secondary', 'sm')}>
                  Connect Lichess
                </Link>
              ) : (
                <Button size="sm" onClick={() => setAttempt((value) => value + 1)}>
                  Retry
                </Button>
              )
            }
          >
            {error.message}
          </Notice>
          <p className="text-[0.8125rem] text-muted">
            The other datasets still work: try{' '}
            <button type="button" className="font-medium text-accent-text underline underline-offset-4" onClick={() => setDataset(dataset === 'masters' ? 'mine' : 'masters')}>
              {dataset === 'masters' ? 'My library' : 'Masters'}
            </button>
            .
          </p>
        </div>
      ) : !data ? (
        <div role="status" className="space-y-2">
          <span className="sr-only">Loading results</span>
          <Skeleton className="h-12" />
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </div>
      ) : !data.moves.length ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-dashed border-line-strong px-4 py-5">
          <EmptyArt kind="openings" className="h-20" />
          <p className="max-w-xs text-sm text-muted">No games in this dataset reached this position.</p>
        </div>
      ) : (
        <>
          <div className="panel-well mb-3 p-3">
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <p className="stat-num text-[1.5rem]">{total.toLocaleString('en')}</p>
              <p className="text-[0.8125rem] text-muted">games reached this position</p>
            </div>
            <SplitBar item={data} />
          </div>
          <div className="mb-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[0.75rem] text-muted" aria-hidden>
            {SEGMENTS.map((segment) => (
              <span key={segment.key} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm ring-1 ring-line-strong ring-inset" style={{ background: segment.background }} />
                {segment.label}
              </span>
            ))}
          </div>
          <table className="w-full text-sm" data-testid="explorer">
            <caption className="sr-only">Moves played from this position and their results</caption>
            <thead className="sr-only">
              <tr>
                <th>Move</th>
                <th>Games</th>
                <th>White won, draw, Black won</th>
              </tr>
            </thead>
            <tbody>
              {(all ? data.moves : data.moves.slice(0, LIMIT)).map((move) => {
                const sum = totalOf(move)
                return (
                  <tr key={move.san} className="group border-t border-line">
                    <td className="py-1.5 pr-2 align-middle">
                      <button
                        type="button"
                        onClick={() => onPlay(move.san)}
                        className="tactile min-h-9 min-w-14 rounded-md max-lg:min-h-[44px] border border-line-strong bg-raised px-2.5 font-mono font-bold hover:border-accent/60 hover:text-accent-text"
                      >
                        {move.san}
                      </button>
                    </td>
                    <td className="w-[7.5rem] px-2 py-1.5 align-middle">
                      <p className="font-mono text-[0.8125rem] font-semibold tabular-nums">{sum.toLocaleString('en')}</p>
                      <div aria-hidden className="mt-1 h-1 overflow-hidden rounded-full bg-well">
                        <div className="h-full rounded-full bg-accent" style={{ width: `${(sum / top) * 100}%` }} />
                      </div>
                      <p className="mt-0.5 text-[0.6875rem] text-faint tabular-nums">{Math.round((sum / total) * 100)}% of games</p>
                    </td>
                    <td className="py-1.5 pl-2 align-middle">
                      <SplitBar item={move} />
                      {names.get(move.san) && <p className="mt-1 truncate text-[0.75rem] text-muted">{names.get(move.san)}</p>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {data.moves.length > LIMIT && (
            <button type="button" className={buttonClass('ghost', 'sm', 'mt-2 w-full max-lg:min-h-[44px]')} onClick={() => setAll((value) => !value)}>
              {all ? 'Show fewer moves' : `Show all ${data.moves.length} moves`}
            </button>
          )}
        </>
      )}
    </section>
  )
}
