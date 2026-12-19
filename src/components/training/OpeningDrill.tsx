import { BookMarked } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ChessBoard } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { Button, buttonClass, EmptyState, Loading } from '@/components/ui'
import { useCollection, useStore } from '@/contexts/AccountContext'
import { numberedLine, playMove, START_FEN } from '@/features/chess/position'
import { BOX_DAYS, isDue, linePositions, scheduleLine } from '@/features/openings/repertoire'
import { useTrainingLog } from '@/hooks/useTrainingLog'
import type { RepertoireLine } from '@/types'
import { formatDate, plural } from '@/utils'
import { ExerciseLayout, Verdict } from './Layout'

export function OpeningDrill() {
  const lines = useCollection('repertoire')
  const [current, setCurrent] = useState<RepertoireLine | null>(null)
  const [round, setRound] = useState(0)
  const sorted = useMemo(() => [...(lines ?? [])].sort((a, b) => a.dueAt - b.dueAt), [lines])
  if (!lines) return <Loading />
  if (!lines.length) {
    return (
      <EmptyState
        icon={BookMarked}
        title="No lines to practice yet"
        action={
          <Link to="/openings" className={buttonClass('primary')}>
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
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{due.length ? `${plural(due.length, 'line')} due today.` : `Nothing due. The next line comes up on ${formatDate(sorted[0]!.dueAt)}.`}</p>
        <Button variant="primary" onClick={() => setCurrent(due[0] ?? sorted[0]!)}>
          {due.length ? 'Start drill' : 'Practice early'}
        </Button>
      </div>
      <ul className="panel divide-y divide-line">
        {sorted.map((line) => (
          <li key={line.id}>
            <button type="button" onClick={() => setCurrent(line)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-4 px-4 py-2.5 text-left hover:bg-raised">
              <span className="truncate text-sm">{line.name}</span>
              <span className={`text-[0.8125rem] ${isDue(line) ? 'font-medium text-accent-text' : 'text-muted'}`}>{isDue(line) ? 'Due' : formatDate(line.dueAt)}</span>
              <span className="truncate font-mono text-[0.75rem] text-faint">
                {line.side === 'w' ? 'White' : 'Black'}, {numberedLine(START_FEN, line.moves)}
              </span>
              <span className="text-[0.75rem] text-faint">
                Step {line.box + 1} of {BOX_DAYS.length}
              </span>
            </button>
          </li>
        ))}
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
          <MoveInput onMove={onMove} disabled={!own} className="mt-3" />
        </>
      }
    >
      <div className="panel p-4" aria-live="polite" data-testid="drill-status">
        <p className="text-sm text-muted">
          {line.name}, {line.side === 'w' ? 'White' : 'Black'}
        </p>
        {finished ? (
          <>
            <div className="mt-1">
              <Verdict success={errors === 0}>{errors === 0 ? 'No mistakes' : plural(errors, 'mistake')}</Verdict>
            </div>
            <p className="mt-1 text-sm text-muted">{errors ? 'This line goes back to the first step.' : counts ? 'This line moves one step up and comes back later.' : 'This line was not due yet, so its next date stays the same.'}</p>
          </>
        ) : (
          <p className="mt-1 display text-xl">{wrong ? `${line.moves[at]} is your line` : own ? 'Your move' : 'Reply…'}</p>
        )}
        {wrong && !finished && <p className="mt-1 text-sm text-muted">You played {wrong}. Play the saved move to go on.</p>}
        {at > 0 && <p className="mt-3 font-mono text-[0.8125rem] leading-relaxed text-muted">{numberedLine(START_FEN, line.moves.slice(0, at))}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {finished && onNext && (
            <Button variant="primary" onClick={onNext}>
              Next line
            </Button>
          )}
          {finished && <Button onClick={onAgain}>Again</Button>}
          <Button variant="ghost" onClick={onClose}>
            All lines
          </Button>
        </div>
      </div>
    </ExerciseLayout>
  )
}
