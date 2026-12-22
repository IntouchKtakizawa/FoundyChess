import { BookMarked, BookOpen, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ChessBoard } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { MiniBoard } from '@/components/board/MiniBoard'
import { TOUCH } from '@/components/layout/touch'
import { Badge, Button, buttonClass, EmptyState, ProgressBar, Skeleton } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'
import { useCollection, useStore } from '@/contexts/AccountContext'
import { numberedLine, playMove, START_FEN } from '@/features/chess/position'
import { BOX_DAYS, isDue, linePositions, scheduleLine } from '@/features/openings/repertoire'
import { useTrainingLog } from '@/hooks/useTrainingLog'
import type { RepertoireLine } from '@/types'
import { cx, formatDate, plural } from '@/utils'
import { Actions, ExerciseLayout, SideSwatch, StatusPanel, TaskHeader, Verdict } from './Layout'

function LinesSkeleton() {
  return (
    <div role="status" className="space-y-5">
      <span className="sr-only">Loading your lines</span>
      <Skeleton className="h-20" />
      <div className="grid gap-3 md:grid-cols-2">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-28" />
        ))}
      </div>
    </div>
  )
}

export function OpeningDrill() {
  const lines = useCollection('repertoire')
  const [current, setCurrent] = useState<RepertoireLine | null>(null)
  const [round, setRound] = useState(0)
  const sorted = useMemo(() => [...(lines ?? [])].sort((a, b) => a.dueAt - b.dueAt), [lines])
  if (!lines) return <LinesSkeleton />
  if (!lines.length) {
    return (
      <EmptyState
        icon={BookMarked}
        art={<EmptyArt kind="openings" />}
        title="No lines to practice yet"
        action={
          <Link to="/openings" className={buttonClass('primary', 'md', 'max-lg:min-h-[44px]')}>
            Open the explorer
          </Link>
        }
      >
        Save a line in the opening explorer. It comes back here for practice, more often while it is new.
      </EmptyState>
    )
  }
  const due = sorted.filter((line) => isDue(line))
  if (current) {
    const next = due.find((line) => line.id !== current.id)
    return (
      <Drill
        key={`${current.id}-${round}`}
        line={lines.find((line) => line.id === current.id) ?? current}
        onClose={() => setCurrent(null)}
        onAgain={() => setRound((value) => value + 1)}
        onNext={next ? () => setCurrent(next) : undefined}
      />
    )
  }
  return (
    <div className="space-y-5">
      <div className={cx('panel flex flex-wrap items-center justify-between gap-x-8 gap-y-4 p-4 sm:p-5', TOUCH)}>
        <div className="flex min-w-0 items-center gap-4">
          <p className="stat-num text-[1.75rem]">{due.length}</p>
          <div>
            <p className="display text-lg">{due.length === 1 ? 'line due today' : 'lines due today'}</p>
            <p className="text-sm text-muted">{due.length ? `${plural(due.length, 'line')} due today.` : `Nothing due. The next line comes up on ${formatDate(sorted[0]!.dueAt)}.`}</p>
          </div>
        </div>
        <Button variant="primary" icon={Play} onClick={() => setCurrent(due[0] ?? sorted[0]!)}>
          {due.length ? 'Start drill' : 'Practice early'}
        </Button>
      </div>
      <ul className="grid gap-3 md:grid-cols-2" data-testid="drill-lines">
        {sorted.map((line) => {
          const fens = linePositions(line.moves)
          const ready = isDue(line)
          return (
            <li key={line.id}>
              <button type="button" onClick={() => setCurrent(line)} className="panel card-link flex w-full items-center gap-4 p-3 text-left">
                <MiniBoard fen={fens[fens.length - 1]!} orientation={line.side} className="w-20 shrink-0 sm:w-24" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-semibold">{line.name}</span>
                    {ready && <Badge tone="accent">Due</Badge>}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[0.8125rem] text-muted">
                    <SideSwatch side={line.side} />
                    {line.side === 'w' ? 'White' : 'Black'}
                    {!ready && <span>, next {formatDate(line.dueAt)}</span>}
                  </span>
                  <span className="mt-1 block truncate font-mono text-[0.75rem] text-faint">{numberedLine(START_FEN, line.moves)}</span>
                  <span className="mt-2 flex items-center gap-2 text-[0.75rem] text-faint">
                    <span aria-hidden className="flex gap-1">
                      {BOX_DAYS.map((_, index) => (
                        <span key={index} className={cx('h-1.5 w-4 rounded-full', index <= line.box ? 'bg-accent' : 'bg-well')} />
                      ))}
                    </span>
                    Step {line.box + 1} of {BOX_DAYS.length}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Drill({ line: latest, onClose, onAgain, onNext }: { line: RepertoireLine; onClose: () => void; onAgain: () => void; onNext?: () => void }) {
  const store = useStore()
  const log = useTrainingLog()
  // The line as it was when this round started. Finishing the round changes the stored one.
  const [line] = useState(latest)
  const [counts] = useState(() => isDue(latest))
  const fens = useMemo(() => linePositions(line.moves), [line.moves])
  const [at, setAt] = useState(0)
  const [errors, setErrors] = useState(0)
  const [wrong, setWrong] = useState<string | null>(null)
  const finished = at >= line.moves.length
  const own = !finished && (at % 2 === 0) === (line.side === 'w')
  const saved = useRef(false)

  useEffect(() => {
    if (finished || own) return
    const timer = setTimeout(() => setAt((value) => value + 1), 350)
    return () => clearTimeout(timer)
  }, [finished, own, at])

  useEffect(() => {
    if (!finished || saved.current) return
    saved.current = true
    const success = errors === 0
    // Repeating a line that is not due yet does not move it further into the future.
    if (counts || !success) void store.put('repertoire', scheduleLine(line, success))
    void log('opening', line.id, success)
  }, [counts, errors, finished, line, log, store])

  const onMove = (move: string) => {
    if (!own) return false
    const made = playMove(fens[at]!, move)
    if (!made) return false
    if (made.fen === fens[at + 1]) {
      setAt(at + 1)
      setWrong(null)
      return true
    }
    setErrors((value) => value + 1)
    setWrong(made.san)
    return false
  }
  const previous = at > 0 ? playMove(fens[at - 1]!, line.moves[at - 1]!) : null
  const expected = own && wrong ? playMove(fens[at]!, line.moves[at]!) : null
  return (
    <ExerciseLayout
      board={
        <>
          <ChessBoard
            fen={fens[at]!}
            orientation={line.side}
            movable={own ? line.side : null}
            onMove={onMove}
            lastMove={previous ? { from: previous.from, to: previous.to } : null}
            arrows={expected ? [{ from: expected.from, to: expected.to }] : []}
            label="Opening drill board"
          />
          <MoveInput onMove={onMove} disabled={!own} className="mt-3 max-lg:[&_input]:min-h-[44px]" />
        </>
      }
    >
      <TaskHeader icon={BookOpen} hue="open" eyebrow="Opening drill" title={line.name} side={line.side}>
        <div className="flex items-center gap-2.5">
          <div className="min-w-0 flex-1">
            <ProgressBar value={Math.min(1, at / line.moves.length)} label="Line progress" />
          </div>
          <span className="text-[0.75rem] text-muted tabular-nums">
            {Math.min(at, line.moves.length)} / {line.moves.length}
          </span>
        </div>
      </TaskHeader>
      <StatusPanel testId="drill-status" hue="open" tone={finished ? (errors === 0 ? 'pos' : 'neg') : wrong ? 'neg' : 'neutral'} stage={finished ? 'done' : wrong ? `wrong-${at}-${errors}` : own ? 'own' : 'reply'}>
        {finished ? (
          <>
            <div>
              <Verdict success={errors === 0}>{errors === 0 ? 'No mistakes' : plural(errors, 'mistake')}</Verdict>
            </div>
            <p className="mt-1 text-sm text-muted">{errors ? 'This line goes back to the first step.' : counts ? 'This line moves one step up and comes back later.' : 'This line was not due yet, so its next date stays the same.'}</p>
          </>
        ) : (
          <p className="display text-xl">{wrong ? `${line.moves[at]} is your line` : own ? 'Your move' : 'Reply…'}</p>
        )}
        {wrong && !finished && <p className="mt-1 text-sm text-muted">You played {wrong}. Play the saved move to go on.</p>}
        {at > 0 && <p className="mt-3 font-mono text-[0.8125rem] leading-relaxed text-muted">{numberedLine(START_FEN, line.moves.slice(0, at))}</p>}
        <Actions>
          {finished && onNext && (
            <Button variant="primary" onClick={onNext}>
              Next line
            </Button>
          )}
          {finished && <Button onClick={onAgain}>Again</Button>}
          <Button variant="ghost" onClick={onClose}>
            All lines
          </Button>
        </Actions>
      </StatusPanel>
    </ExerciseLayout>
  )
}
