import { BookMarked, Search, Trash2 } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { MoveSheet } from '@/components/analysis/MoveSheet'
import { BoardControls } from '@/components/board/BoardControls'
import { ChessBoard } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { OpeningCards } from '@/components/reports/OpeningCards'
import { Button, buttonClass, IconButton, Notice, PageHeader, Section, Segmented, Skeleton } from '@/components/ui'
import { useCollection, useStore } from '@/contexts/AccountContext'
import { useToast } from '@/contexts/ToastContext'
import { numberedLine, START_FEN } from '@/features/chess/position'
import { addMove, createTree, ROOT } from '@/features/chess/tree'
import { ImportError } from '@/features/imports/http'
import { lichessToken } from '@/features/imports/lichessAuth'
import { buildLibraryIndex, DATASETS, fetchExplorer, totalOf, type Dataset, type ExplorerPosition, type LibraryIndex } from '@/features/openings/explorer'
import { createLine, isDue, sameLine } from '@/features/openings/repertoire'
import { useBook } from '@/hooks/useBook'
import { useGameTree } from '@/hooks/useGameTree'
import { useShortcuts } from '@/hooks/useShortcuts'
import type { Side } from '@/types'
import { errorMessage, plural } from '@/utils'

function treeFrom(moves: readonly string[]) {
  let tree = createTree(START_FEN)
  let at = ROOT
  for (const san of moves) {
    const added = addMove(tree, at, san)
    if (!added) break
    tree = added.tree
    at = added.id
  }
  return { tree, at }
}

export default function OpeningsPage() {
  const [params] = useSearchParams()
  const [initial] = useState(() => treeFrom((params.get('moves') ?? '').split('_').filter(Boolean)))
  const game = useGameTree(initial.tree)
  const { book, error, retry } = useBook()
  const [orientation, setOrientation] = useState<Side>('w')
  const [query, setQuery] = useState('')
  const deferred = useDeferredValue(query)
  const results = useMemo(() => book?.search(deferred) ?? [], [book, deferred])
  const { go, load } = game
  useEffect(() => {
    if (initial.at !== ROOT) go(initial.at)
  }, [go, initial.at])

  const open = (moves: readonly string[]) => {
    const next = treeFrom(moves)
    load(next.tree, next.at)
  }
  const name = useMemo(() => book?.classify(game.fens) ?? null, [book, game.fens])
  const continuations = useMemo(() => book?.continuations(game.node.fen) ?? [], [book, game.node.fen])
  const yours = useCollection('games') ?? []
  const sans = game.path.slice(1).map((node) => node.san)
  const flip = () => setOrientation((side) => (side === 'w' ? 'b' : 'w'))
  useShortcuts({ ArrowLeft: game.back, ArrowRight: game.forward, ArrowUp: game.toStart, ArrowDown: game.toEnd, f: flip })

  return (
    <>
      <PageHeader title="Openings" intro={book ? `Explore ${book.size.toLocaleString('en')} named lines, compare results, and save the ones you want to play.` : undefined} />
      {error && (
        <div className="mb-4">
          <Notice tone="error" action={<Button size="sm" onClick={retry}>Retry</Button>}>
            {error}
          </Notice>
        </div>
      )}
      {yours.some((game) => game.opening) && (
        <section aria-label="Your openings" className="mb-5">
          <h2 className="mb-2.5 text-base font-semibold">Your openings</h2>
          <OpeningCards games={yours} book={book} limit={3} />
        </section>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(21rem,27rem)]">
        <div className="mx-auto w-full min-w-0 lg:max-w-[calc(100dvh-13rem)]">
          <div className="mb-2 min-h-12" aria-live="polite" data-testid="opening-name">
            <p className="font-semibold">{name?.name ?? (sans.length ? 'No name for this move order' : 'Starting position')}</p>
            <p className="font-mono text-[0.8125rem] text-muted">{[name?.eco, numberedLine(START_FEN, sans)].filter(Boolean).join('  ')}</p>
          </div>
          <ChessBoard
            fen={game.node.fen}
            orientation={orientation}
            movable="both"
            onMove={game.play}
            lastMove={game.node.uci ? { from: game.node.uci.slice(0, 2), to: game.node.uci.slice(2, 4) } : null}
            label="Opening board"
          />
          <BoardControls game={game} onFlip={flip} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <MoveInput onMove={game.play} />
            <Link to={`/analysis?fen=${encodeURIComponent(game.node.fen)}`} className={buttonClass('ghost', 'sm')}>
              Analyze this position
            </Link>
          </div>
        </div>

        <div className="min-w-0 space-y-6">
          <div className="relative">
            <Search size={16} aria-hidden className="absolute top-3 left-3 text-muted" />
            <input
              type="search"
              aria-label="Search openings by name or ECO code"
              placeholder="Search by name or ECO code"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="field min-h-10 pl-9 text-sm"
            />
            {deferred.trim() && (
              <ul className="panel scroll-thin mt-2 max-h-72 overflow-y-auto" data-testid="opening-results">
                {results.map((item) => (
                  <li key={`${item.eco}${item.name}${item.moves}`} className="border-b border-line last:border-0">
                    <button
                      type="button"
                      className="grid w-full grid-cols-[2.6rem_minmax(0,1fr)] gap-2 px-3 py-2 text-left hover:bg-raised"
                      onClick={() => {
                        open(item.moves.split(' '))
                        setQuery('')
                      }}
                    >
                      <span className="font-mono text-[0.8125rem] text-muted">{item.eco}</span>
                      <span className="min-w-0">
                        <span className="block text-sm">{item.name}</span>
                        <span className="block truncate font-mono text-[0.75rem] text-faint">{numberedLine(START_FEN, item.moves.split(' '))}</span>
                      </span>
                    </button>
                  </li>
                ))}
                {!results.length && <li className="p-3 text-sm text-muted">{book ? 'No opening matches this search.' : 'Loading opening names…'}</li>}
              </ul>
            )}
          </div>

          <Section title="Named continuations">
            {!book && !error ? (
              <Skeleton className="h-32" />
            ) : continuations.length ? (
              <ul className="panel scroll-thin max-h-60 overflow-y-auto" data-testid="continuations">
                {continuations.map((move) => (
                  <li key={move.san} className="border-b border-line last:border-0">
                    <button type="button" onClick={() => game.play(move.san)} className="grid w-full grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-raised">
                      <span className="font-mono font-semibold">{move.san}</span>
                      <span className="truncate text-muted">{move.opening?.name ?? ''}</span>
                      <span className="text-[0.75rem] text-faint">{plural(move.lines, 'line')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">This position is past the named opening lines.</p>
            )}
          </Section>

          <Statistics fen={game.node.fen} onPlay={game.play} />
          <Repertoire sans={sans} name={name?.name ?? null} eco={name?.eco} side={orientation} onOpen={(line) => {
            setOrientation(line.side)
            open(line.moves)
          }} />
          <Section title="Moves">
            <div className="panel flex max-h-64 flex-col">
              <MoveSheet tree={game.tree} current={game.current} onSelect={game.go} />
            </div>
          </Section>
        </div>
      </div>
    </>
  )
}

function Statistics({ fen, onPlay }: { fen: string; onPlay: (san: string) => boolean }) {
  const games = useCollection('games')
  const [dataset, setDataset] = useState<Dataset>('masters')
  const [remote, setRemote] = useState<{ fen: string; dataset: Dataset; data: ExplorerPosition } | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [index, setIndex] = useState<LibraryIndex | null>(null)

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
  return (
    <Section title="Results by move">
      <Segmented<Dataset>
        label="Dataset"
        value={dataset}
        onChange={setDataset}
        options={(Object.keys(DATASETS) as Dataset[]).map((value) => ({ value, label: DATASETS[value].label }))}
      />
      <p className="mt-1.5 mb-2.5 text-[0.8125rem] text-muted">{DATASETS[dataset].about}</p>
      {error ? (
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
      ) : !data ? (
        <Skeleton className="h-36" />
      ) : !data.moves.length ? (
        <p className="text-sm text-muted">No games in this dataset reached this position.</p>
      ) : (
        <div className="panel overflow-hidden">
          <table className="w-full text-sm" data-testid="explorer">
            <caption className="sr-only">Moves played from this position and their results</caption>
            <thead>
              <tr className="border-b border-line text-left text-[0.75rem] text-muted">
                <th className="px-3 py-1.5 font-medium">Move</th>
                <th className="py-1.5 text-right font-medium">Games</th>
                <th className="px-3 py-1.5 font-medium">White won, draw, Black won</th>
              </tr>
            </thead>
            <tbody>
              {data.moves.map((move) => {
                const sum = totalOf(move)
                const parts = [move.white, move.draws, move.black].map((value) => (value / sum) * 100)
                return (
                  <tr key={move.san} className="border-b border-line last:border-0 hover:bg-raised">
                    <td className="px-3 py-1">
                      <button type="button" onClick={() => onPlay(move.san)} className="min-h-7 font-mono font-semibold underline decoration-line-strong underline-offset-4 hover:decoration-accent">
                        {move.san}
                      </button>
                    </td>
                    <td className="py-1 text-right font-mono text-[0.8125rem] whitespace-nowrap">
                      {sum.toLocaleString('en')}
                      <span className="ml-1.5 inline-block w-8 text-faint">{Math.round((sum / total) * 100)}%</span>
                    </td>
                    <td className="w-1/2 px-3 py-1">
                      <span className="flex h-5 gap-px overflow-hidden rounded-sm text-[0.6875rem] font-semibold" aria-label={parts.map((part) => `${Math.round(part)}%`).join(', ')}>
                        {[
                          ['var(--eval-white)', '#16191f'],
                          ['#8b93a1', '#101216'],
                          ['var(--eval-black)', '#f8fafc'],
                        ].map(([background, color], at) => (
                          <span key={background} className="flex items-center justify-center overflow-hidden" style={{ width: `${parts[at]}%`, background, color }}>
                            {parts[at]! >= 18 && `${Math.round(parts[at]!)}%`}
                          </span>
                        ))}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  )
}

function Repertoire({ sans, name, eco, side, onOpen }: { sans: string[]; name: string | null; eco?: string; side: Side; onOpen: (line: { side: Side; moves: string[] }) => void }) {
  const lines = useCollection('repertoire')
  const store = useStore()
  const notify = useToast()
  const saved = lines?.some((line) => sameLine(line, { side, moves: sans })) ?? false
  const due = lines?.filter((line) => isDue(line)).length ?? 0
  return (
    <Section
      title="My repertoire"
      action={
        due > 0 ? (
          <Link to="/training?section=openings" className="text-sm font-medium text-accent-text underline underline-offset-4">
            Drill {due} due
          </Link>
        ) : undefined
      }
    >
      <Button
        icon={BookMarked}
        className="w-full"
        disabled={sans.length < 2 || saved || !lines}
        onClick={async () => {
          await store.put('repertoire', createLine(side, name ?? numberedLine(START_FEN, sans.slice(0, 6)), sans, eco))
          notify(`Line saved for ${side === 'w' ? 'White' : 'Black'}`)
        }}
      >
        {saved ? 'This line is saved' : `Save this line for ${side === 'w' ? 'White' : 'Black'}`}
      </Button>
      <p className="mt-1.5 text-[0.8125rem] text-muted">Flip the board to save a line for the other side.</p>
      {lines && lines.length > 0 && (
        <ul className="panel mt-3 divide-y divide-line" data-testid="repertoire">
          {[...lines]
            .sort((a, b) => a.side.localeCompare(b.side) * -1 || a.name.localeCompare(b.name))
            .map((line) => (
              <li key={line.id} className="flex items-center">
                <button type="button" onClick={() => onOpen(line)} className="min-w-0 flex-1 px-3 py-2 text-left hover:bg-raised">
                  <span className="block truncate text-sm">{line.name}</span>
                  <span className="block truncate font-mono text-[0.75rem] text-faint">
                    {line.side === 'w' ? 'White' : 'Black'}, {numberedLine(START_FEN, line.moves)}
                  </span>
                </button>
                <IconButton
                  label={`Delete ${line.name}`}
                  icon={Trash2}
                  onClick={async () => {
                    await store.remove('repertoire', line.id)
                    notify('Line deleted', { action: { label: 'Undo', run: () => void store.put('repertoire', { ...line, updatedAt: Date.now() }) } })
                  }}
                />
              </li>
            ))}
        </ul>
      )}
    </Section>
  )
}
