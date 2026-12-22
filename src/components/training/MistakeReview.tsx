import { Target } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ChessBoard } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { Badge, Button, buttonClass, EmptyState, Loading, Notice } from '@/components/ui'
import { EmptyArt } from '@/components/ui/ChessArt'
import { useCollection } from '@/contexts/AccountContext'
import { CLASS_INFO, expectedLoss } from '@/features/analysis/method'
import { numberedLine, playMove } from '@/features/chess/position'
import { expectedFor } from '@/features/engine/score'
import { SearchCancelled } from '@/features/engine/client'
import { engine } from '@/features/engine/service'
import { mistakeExercises, type MistakeExercise } from '@/features/training/mistakes'
import { useTrainingLog } from '@/hooks/useTrainingLog'
import { errorMessage, formatDate } from '@/utils'
import { Actions, ExerciseLayout, StatusPanel, TaskHeader, Verdict } from './Layout'

export function MistakeReview() {
  const games = useCollection('games')
  const reviews = useCollection('reviews')
  const sessions = useCollection('sessions')
  const [index, setIndex] = useState(0)
  const ready = games && reviews && sessions
  // The order is fixed on arrival: solving one must not reshuffle the list underfoot.
  const order = useRef<MistakeExercise[] | null>(null)
  const list = useMemo(() => {
    if (!ready) return null
    const fresh = mistakeExercises(games, reviews, sessions)
    if (!order.current || order.current.length !== fresh.length) order.current = fresh
    return order.current
  }, [games, ready, reviews, sessions])
  if (!list) return <Loading />
  const exercise = list[index % Math.max(1, list.length)]
  if (!exercise) {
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
  return <Exercise key={exercise.id} exercise={exercise} position={`${(index % list.length) + 1} of ${list.length}`} onNext={() => setIndex((value) => value + 1)} />
}

type Answer = { status: 'open' } | { status: 'checking'; san: string } | { status: 'right' | 'wrong'; san: string; text: string } | { status: 'shown' }

function Exercise({ exercise, position, onNext }: { exercise: MistakeExercise; position: string; onNext: () => void }) {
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
    },
    [exercise.id, log],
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
      <p className="text-[0.8125rem] text-faint">Your first answer to each position is saved. Any move that keeps the evaluation counts as right.</p>
    </ExerciseLayout>
  )
}
