import { Check, Target } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChessBoard } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { Badge, Button, buttonClass, EmptyState, Notice, Select } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'
import { useCollection } from '@/contexts/AccountContext'
import { CLASS_INFO, expectedLoss } from '@/features/analysis/method'
import { numberedLine, playMove } from '@/features/chess/position'
import { expectedFor } from '@/features/engine/score'
import { SearchCancelled } from '@/features/engine/client'
import { engine } from '@/features/engine/service'
import { PHASE_LABELS, type Phase } from '@/features/stats/aggregate'
import { KIND_IDS, matchesFilter, MISTAKE_KINDS, mistakeExercises, mistakeQueue, mistakeRecall, mistakesLink, NO_FILTER, openingLabel, readFilter, type MistakeExercise, type MistakeFilter, type MistakeKind } from '@/features/training/mistakes'
import { useTrainingLog } from '@/hooks/useTrainingLog'
import type { TrainingSession } from '@/types'
import { errorMessage, formatDate } from '@/utils'
import { Actions, ExerciseLayout, ExerciseSkeleton, StatusPanel, TaskHeader, Verdict } from './Layout'

export function MistakeReview() {
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const sessions = useCollection('sessions')
  const [params] = useSearchParams()
  const all = useMemo(() => (games && reviews && sessions ? mistakeExercises(games, reviews, sessions) : null), [games, reviews, sessions])
  if (!all || !sessions) return <ExerciseSkeleton label="Loading your mistakes" />
  if (!all.length) {
    return (
      <EmptyState
        icon={Target}
        art={<EmptyArt kind="analysis" />}
        title="No mistakes collected yet"
        action={
          <Link to="/library" className={buttonClass('primary', 'md', 'max-lg:min-h-[44px]')}>
            Choose a game to review
          </Link>
        }
      >
        Run a game review on your own games. The mistakes and blunders you made come here as exercises.
      </EmptyState>
    )
  }
  const filter = readFilter(params)
  const at = params.get('at')
  return (
    <div className="space-y-4">
      <Filters all={all} filter={filter} />
      <Queue key={mistakesLink(filter, at ?? undefined)} list={all.filter((item) => matchesFilter(item, filter))} sessions={sessions} at={at} />
    </div>
  )
}

/** Each choice shows how many positions it would leave with the other filters as they are. */
function Filters({ all, filter }: { all: MistakeExercise[]; filter: MistakeFilter }) {
  const [, setParams] = useSearchParams()
  const set = (change: Partial<MistakeFilter>) => setParams(new URLSearchParams(mistakesLink({ ...filter, ...change }).split('?')[1]), { replace: true })
  const count = (change: Partial<MistakeFilter>) => all.filter((item) => matchesFilter(item, { ...filter, ...change })).length
  const openings = [...new Set([...all.flatMap((item) => item.opening ?? []), ...(filter.opening ? [filter.opening] : [])])].sort((a, b) => a.slice(2).localeCompare(b.slice(2)) || a.localeCompare(b))
  const timed = all.some((item) => item.shortOfTime !== null)
  const filtered = Object.values(filter).some(Boolean)
  return (
    <div role="group" aria-label="Filter mistakes" className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
      <Select label="Kind of mistake" hideLabel value={filter.kind ?? ''} onChange={(event) => set({ kind: (event.target.value || null) as MistakeKind | null })}>
        <option value="">Every kind ({count({ kind: null })})</option>
        {KIND_IDS.map((kind) => (
          <option key={kind} value={kind}>
            {MISTAKE_KINDS[kind].label} ({count({ kind })})
          </option>
        ))}
      </Select>
      <Select label="Phase" hideLabel value={filter.phase ?? ''} onChange={(event) => set({ phase: (event.target.value || null) as Phase | null })}>
        <option value="">Every phase</option>
        {(Object.keys(PHASE_LABELS) as Phase[]).map((phase) => (
          <option key={phase} value={phase}>
            {PHASE_LABELS[phase]} ({count({ phase })})
          </option>
        ))}
      </Select>
      {openings.length > 0 && (
        <Select label="Opening" hideLabel className="min-w-0 sm:max-w-60" value={filter.opening ?? ''} onChange={(event) => set({ opening: event.target.value || null })}>
          <option value="">Every opening</option>
          {openings.map((opening) => (
            <option key={opening} value={opening}>
              {openingLabel(opening)} ({count({ opening })})
            </option>
          ))}
        </Select>
      )}
      {(timed || filter.shortOfTime) && (
        <Button aria-pressed={filter.shortOfTime} className={filter.shortOfTime ? 'border-accent! text-accent-text' : undefined} onClick={() => set({ shortOfTime: !filter.shortOfTime })}>
          {filter.shortOfTime && <Check size={14} aria-hidden />}
          Short of time ({count({ shortOfTime: true })})
        </Button>
      )}
      {filtered && (
        <Button variant="ghost" onClick={() => set(NO_FILTER)}>
          Clear
        </Button>
      )}
      {filter.kind && <p className="col-span-2 text-[0.8125rem] text-muted sm:basis-full">{MISTAKE_KINDS[filter.kind].meaning}</p>}
    </div>
  )
}

/** One pass through a set. Its order is fixed on arrival: solving one must not reshuffle it underfoot. */
function Queue({ list, sessions, at }: { list: MistakeExercise[]; sessions: readonly TrainingSession[]; at: string | null }) {
  const [start] = useState(() => mistakeQueue(list, sessions))
  const [order, setOrder] = useState(() => {
    const asked = list.filter((item) => item.id === at)
    return [...asked, ...[...start.due, ...start.fresh].filter((item) => item.id !== at)]
  })
  const [index, setIndex] = useState(0)
  const [right, setRight] = useState(0)
  const recall = useMemo(() => mistakeRecall(sessions), [sessions])
  const again = (items: MistakeExercise[]) => {
    setOrder(items)
    setIndex(0)
    setRight(0)
  }

  if (!list.length) {
    return (
      <EmptyState icon={Target} title="No mistake matches these filters" action={<Link to="/training?section=mistakes" className={buttonClass('secondary')}>Show all mistakes</Link>}>
        Remove a filter, or review more games to collect positions of this kind.
      </EmptyState>
    )
  }
  if (!order.length) {
    return (
      <EmptyState icon={Target} title="Nothing due in this set" action={<Button variant="primary" onClick={() => again(start.later)}>Practise early</Button>}>
        You solved {list.length === 1 ? 'the only position' : `all ${list.length} positions`}. The next one comes back on {formatDate(start.nextAt ?? Date.now())}. A right answer before that date does not move it further away.
      </EmptyState>
    )
  }
  const exercise = order[index]
  if (!exercise) {
    return (
      <EmptyState
        icon={Target}
        title={`Set finished, ${right} of ${order.length} right first try`}
        action={
          <>
            <Button variant="primary" onClick={() => again(order)}>
              Go through it again
            </Button>
            <Link to="/training" className={buttonClass('secondary')}>
              Back to training
            </Link>
          </>
        }
      >
        Positions you missed or skipped are first in line next time. The others come back later, at growing intervals.
      </EmptyState>
    )
  }
  return (
    <Exercise
      key={exercise.id}
      exercise={exercise}
      position={`${index + 1} of ${order.length}`}
      standing={`${start.due.length} due again, ${start.fresh.length} new, ${start.later.length} known for now`}
      dueAt={recall.get(exercise.id)?.dueAt}
      onAnswer={(success) => success && setRight((value) => value + 1)}
      onNext={() => setIndex((value) => value + 1)}
    />
  )
}

type Answer = { status: 'open' } | { status: 'checking'; san: string } | { status: 'right' | 'wrong'; san: string; text: string } | { status: 'shown' }

interface ExerciseProps {
  exercise: MistakeExercise
  position: string
  standing: string
  /** When this position comes back, from the answers saved so far. */
  dueAt?: number
  onAnswer: (success: boolean) => void
  onNext: () => void
}

function Exercise({ exercise, position, standing, dueAt, onAnswer, onNext }: ExerciseProps) {
  const { move, game, scoreBefore } = exercise
  const [answer, setAnswer] = useState<Answer>({ status: 'open' })
  const [tried, setTried] = useState<{ fen: string; from: string; to: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const log = useTrainingLog()
  const logged = useRef(false)
  const check = useRef<AbortController | null>(null)
  useEffect(() => () => check.current?.abort(), [])

  const finish = useCallback(
    (success: boolean) => {
      if (logged.current) return
      logged.current = true
      void log('mistake', exercise.id, success)
      onAnswer(success)
    },
    [exercise.id, log, onAnswer],
  )

  const onMove = (input: string) => {
    if (answer.status !== 'open') return false
    const made = playMove(move.fenBefore, input)
    if (!made) return false
    setError(null)
    setTried({ fen: made.fen, from: made.from, to: made.to })
    if (made.uci === move.bestUci) {
      setAnswer({ status: 'right', san: made.san, text: 'That is the engine’s first choice.' })
      finish(true)
      return true
    }
    if (made.uci === move.uci) {
      setAnswer({ status: 'wrong', san: made.san, text: 'That is the move you played in the game.' })
      finish(false)
      return true
    }
    setAnswer({ status: 'checking', san: made.san })
    const controller = new AbortController()
    check.current = controller
    engine.search({ fen: made.fen, depth: 14 }, undefined, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return
        const score = result.lines[0]?.score
        // A finished game has no engine line: the move mated or stalemated.
        const after = score ? expectedFor(score, move.side) : made.san.endsWith('#') ? 1 : 0.5
        const loss = expectedLoss({ before: expectedFor(scoreBefore, move.side), after, isEngineChoice: false })
        const good = loss <= 0.05
        setAnswer({
          status: good ? 'right' : 'wrong',
          san: made.san,
          text: good ? 'A good alternative. It keeps the evaluation.' : `It gives away about ${Math.round(loss * 100)}% of the expected score.`,
        })
        finish(good)
      },
      (reason: unknown) => {
        if (controller.signal.aborted || reason instanceof SearchCancelled) return
        setError(errorMessage(reason))
        setAnswer({ status: 'open' })
        setTried(null)
      },
    )
    return true
  }
  const closed = answer.status === 'right' || answer.status === 'wrong' || answer.status === 'shown'
  const best = { from: move.bestUci!.slice(0, 2), to: move.bestUci!.slice(2, 4) }
  return (
    <ExerciseLayout
      board={
        <>
          <ChessBoard
            fen={tried?.fen ?? move.fenBefore}
            orientation={move.side}
            movable={answer.status === 'open' ? move.side : null}
            onMove={onMove}
            lastMove={tried}
            arrows={closed && !tried ? [best] : []}
            label="Mistake review board"
          />
          <MoveInput onMove={onMove} disabled={answer.status !== 'open'} className="mt-3 max-lg:[&_input]:min-h-[44px]" />
        </>
      }
    >
      <TaskHeader icon={Target} hue="report" eyebrow={`Mistake ${position}`} title="Your own position" side={move.side}>
        <p className="text-sm text-muted">
          {game.white} against {game.black}, {formatDate(game.playedAt)}. You played <span className="font-mono text-text">{move.san}</span>, a{' '}
          <Badge tone="neg" className="align-middle">
            {CLASS_INFO[move.classification].label.toLowerCase()}
          </Badge>
          .
        </p>
      </TaskHeader>
      <StatusPanel testId="mistake-status" hue="report" tone={answer.status === 'right' ? 'pos' : answer.status === 'wrong' ? 'neg' : 'neutral'} stage={`${answer.status}-${tried?.fen ?? ''}`}>
        {answer.status === 'open' && <p className="display text-xl">Find a better move</p>}
        {answer.status === 'checking' && <p className="display text-xl">Checking {answer.san}…</p>}
        {(answer.status === 'right' || answer.status === 'wrong') && (
          <div>
            <Verdict success={answer.status === 'right'}>
              {answer.san} {answer.status === 'right' ? 'works' : 'is not enough'}
            </Verdict>
            <p className="mt-1 text-sm text-muted">{answer.text}</p>
          </div>
        )}
        {answer.status === 'shown' && <p className="display text-xl">The best move is {move.bestSan}</p>}
        {closed && (
          <p className="mt-3 text-sm">
            <span className="text-muted">Best line: </span>
            <span className="font-mono text-[0.8125rem]">{numberedLine(move.fenBefore, move.bestLine.slice(0, 6))}</span>
          </p>
        )}
        {closed && (
          <p className="mt-2 text-[0.8125rem] text-muted">
            {[...exercise.kinds.map((kind) => MISTAKE_KINDS[kind].label), PHASE_LABELS[exercise.phase], exercise.shortOfTime && 'Short of time'].filter(Boolean).join(', ')}
            {dueAt !== undefined && (dueAt > Date.now() ? `. Comes back on ${formatDate(dueAt)}` : '. Comes back next time')}
          </p>
        )}
        {error && (
          <div className="mt-3">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
        <Actions>
          {closed && (
            <Button variant="primary" onClick={onNext}>
              Next mistake
            </Button>
          )}
          {answer.status === 'wrong' && (
            <Button
              onClick={() => {
                setTried(null)
                setAnswer({ status: 'open' })
              }}
            >
              Try again
            </Button>
          )}
          {answer.status === 'open' && (
            <>
              <Button
                onClick={() => {
                  setTried(null)
                  setAnswer({ status: 'shown' })
                  finish(false)
                }}
              >
                Show the best move
              </Button>
              <Button variant="ghost" onClick={onNext}>
                Skip
              </Button>
            </>
          )}
          <Link to={`/analysis?game=${encodeURIComponent(game.id)}`} className={buttonClass('ghost')}>
            Open the game
          </Link>
        </Actions>
      </StatusPanel>
      <p className="text-[0.8125rem] text-muted">{standing}. Your first answer to each position is saved. Any move that keeps the evaluation counts as right.</p>
    </ExerciseLayout>
  )
}
