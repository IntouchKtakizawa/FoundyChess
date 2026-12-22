import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { MoveSheet } from '@/components/analysis/MoveSheet'
import { BoardControls } from '@/components/board/BoardControls'
import { TOUCH } from '@/components/layout/touch'
import { ChessBoard } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { ExplorerPanel } from '@/components/openings/ExplorerPanel'
import { OpeningHeader } from '@/components/openings/OpeningHeader'
import { OpeningSearch } from '@/components/openings/OpeningSearch'
import { RepertoirePanel } from '@/components/openings/RepertoirePanel'
import { OpeningCards } from '@/components/reports/OpeningCards'
import { Button, buttonClass, Notice, PageHeader, Section, Skeleton } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { START_FEN } from '@/features/chess/position'
import { addMove, createTree, ROOT } from '@/features/chess/tree'
import { useBook } from '@/hooks/useBook'
import { useGameTree } from '@/hooks/useGameTree'
import { useShortcuts } from '@/hooks/useShortcuts'
import type { Side } from '@/types'
import { cx, plural } from '@/utils'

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
  const names = useMemo(() => new Map(continuations.flatMap((move) => (move.opening ? [[move.san, move.opening.name] as const] : []))), [continuations])
  const yours = useCollection('games') ?? []
  const sans = game.path.slice(1).map((node) => node.san)
  const flip = () => setOrientation((side) => (side === 'w' ? 'b' : 'w'))
  useShortcuts({ ArrowLeft: game.back, ArrowRight: game.forward, ArrowUp: game.toStart, ArrowDown: game.toEnd, f: flip })

  return (
    <>
      <PageHeader
        title="Openings"
        intro={book ? `Explore ${book.size.toLocaleString('en')} named lines, compare results, and save the ones you want to play.` : undefined}
      />
      {error && (
        <div className="mb-4">
          <Notice tone="error" action={<Button size="sm" onClick={retry}>Retry</Button>}>
            {error}
          </Notice>
        </div>
      )}
      <div className="mb-5 max-w-2xl">
        <OpeningSearch book={book} onPick={open} />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,29rem)]">
        <div className="mx-auto w-full min-w-0 lg:sticky lg:top-4 max-w-[38rem] lg:max-w-[max(22rem,100dvh-15rem)]">
          <OpeningHeader
            name={name}
            steps={game.path.slice(1).map((node) => ({ id: node.id, san: node.san }))}
            current={game.current}
            onGo={game.go}
            turn={game.node.fen.split(' ')[1] === 'b' ? 'b' : 'w'}
          />
          <ChessBoard
            fen={game.node.fen}
            orientation={orientation}
            movable="both"
            onMove={game.play}
            lastMove={game.node.uci ? { from: game.node.uci.slice(0, 2), to: game.node.uci.slice(2, 4) } : null}
            label="Opening board"
          />
          <div className={TOUCH}>
            <BoardControls shortcuts game={game} onFlip={flip} />
          </div>
          <div className={cx('mt-2 flex flex-wrap items-center justify-between gap-3', TOUCH)}>
            <MoveInput onMove={game.play} className="max-lg:[&_input]:min-h-[44px]" />
            <Link to={`/analysis?fen=${encodeURIComponent(game.node.fen)}`} className={buttonClass('secondary', 'sm')}>
              Analyze this position
            </Link>
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <ExplorerPanel fen={game.node.fen} names={names} onPlay={game.play} />

          <Section title="Named continuations">
            {!book && !error ? (
              <Skeleton className="h-32" />
            ) : continuations.length ? (
              <ul className="panel scroll-thin max-h-60 overflow-y-auto" data-testid="continuations">
                {continuations.map((move) => (
                  <li key={move.san} className="border-b border-line last:border-0">
                    <button type="button" onClick={() => game.play(move.san)} className="grid min-h-[44px] w-full grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-raised">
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

          <RepertoirePanel
            sans={sans}
            name={name?.name ?? null}
            eco={name?.eco}
            side={orientation}
            onOpen={(line) => {
              setOrientation(line.side)
              open(line.moves)
            }}
          />
          <Section title="Moves">
            <div className="panel flex max-h-64 flex-col">
              <MoveSheet tree={game.tree} current={game.current} onSelect={game.go} />
            </div>
          </Section>
        </div>
      </div>

      {yours.some((item) => item.opening) && (
        <section aria-label="Your openings" className="mt-8">
          <div className="mb-3">
            <p className="eyebrow mb-0.5">From your games</p>
            <h2 className="display text-xl">Your openings</h2>
          </div>
          <OpeningCards games={yours} book={book} limit={3} />
        </section>
      )}
    </>
  )
}
