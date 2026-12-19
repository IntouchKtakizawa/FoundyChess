import { CircleCheck, RotateCcw, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ChessBoard } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { Button, Notice, Section } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { numberedLine, sideToMove } from '@/features/chess/position'
import { SearchCancelled } from '@/features/engine/client'
import { engine } from '@/features/engine/service'
import { endgameFen, judgeEndgame, playEndgame, retryLastMove, startEndgame, type EndgameState } from '@/features/training/endgameGame'
import { ENDGAME_GROUPS, ENDGAMES, endgameById, HOLD_MOVES, type Endgame, type EndgameGroup } from '@/features/training/endgames'
import { tablebaseVerdict } from '@/features/training/tablebase'
import { useTrainingLog } from '@/hooks/useTrainingLog'
import { errorMessage } from '@/utils'
import { ExerciseLayout, Verdict } from './Layout'

export function EndgameTrainer() {
  const [params, setParams] = useSearchParams()
  const sessions = useCollection('sessions')
  const done = useMemo(() => new Set(sessions?.filter((item) => item.kind === 'endgame' && item.success).map((item) => item.refId)), [sessions])
  const open = (id: string | null) => setParams(id ? { section: 'endgames', id } : { section: 'endgames' })
  const lesson = endgameById(params.get('id'))
  if (lesson) {
    const next = ENDGAMES[ENDGAMES.indexOf(lesson) + 1]
    return <Lesson key={lesson.id} endgame={lesson} onClose={() => open(null)} onNext={next ? () => open(next.id) : undefined} />
  }
  return (
    <div className="gap-x-8 md:columns-2 xl:columns-3" data-testid="endgame-list">
      {(Object.keys(ENDGAME_GROUPS) as EndgameGroup[]).map((group) => (
        <Section key={group} title={ENDGAME_GROUPS[group]} className="mb-6 break-inside-avoid">
          <ul className="panel divide-y divide-line">
            {ENDGAMES.filter((item) => item.group === group).map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => open(item.id)} className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-raised">
                  <span className="min-w-0 flex-1">{item.name}</span>
                  <span className="text-[0.8125rem] text-muted">{item.goal === 'win' ? 'Win' : 'Draw'}</span>
                  {done.has(item.id) ? <CircleCheck size={16} className="text-best" aria-label="Completed" /> : <span className="size-4" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </div>
  )
}

function Lesson({ endgame, onClose, onNext }: { endgame: Endgame; onClose: () => void; onNext?: () => void }) {
  const [state, setState] = useState<EndgameState>(() => startEndgame(endgame))
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const log = useTrainingLog()
  const logged = useRef(false)
  const fen = endgameFen(state)
  const yourTurn = sideToMove(fen) === endgame.side

  // The exact verdict and the reply are fetched together after each move of the player.
  useEffect(() => {
    if (state.outcome || yourTurn) return
    const controller = new AbortController()
    setError(null)
    void (async () => {
      try {
        const [verdict, reply] = await Promise.all([
          tablebaseVerdict(fen, endgame.side, controller.signal),
          engine.search({ fen, depth: 18, moveTimeMs: 900 }, undefined, controller.signal),
        ])
        if (controller.signal.aborted) return
        const judged = judgeEndgame(state, verdict)
        setState(judged.outcome || !reply.bestMove ? judged : (playEndgame(judged, reply.bestMove) ?? judged))
      } catch (reason) {
        if (!controller.signal.aborted && !(reason instanceof SearchCancelled)) setError(errorMessage(reason))
      }
    })()
    return () => controller.abort()
  }, [attempt, endgame.side, fen, state, yourTurn])

  useEffect(() => {
    if (!state.outcome || logged.current) return
    logged.current = true
    void log('endgame', endgame.id, state.outcome.success)
  }, [endgame.id, log, state.outcome])

  const onMove = (move: string) => {
    if (!yourTurn) return false
    const next = playEndgame(state, move)
    if (next) setState(next)
    return Boolean(next)
  }
  const last = state.moves.at(-1)
  const restart = (next: EndgameState) => {
    logged.current = false
    setState(next)
  }
  const own = Math.ceil(state.moves.length / 2)
  return (
    <ExerciseLayout
      board={
        <>
          <ChessBoard
            fen={fen}
            orientation={endgame.side}
            movable={state.outcome || !yourTurn ? null : endgame.side}
            onMove={onMove}
            lastMove={last ? { from: last.uci.slice(0, 2), to: last.uci.slice(2, 4) } : null}
            label={`${endgame.name} board`}
          />
          <MoveInput onMove={onMove} disabled={Boolean(state.outcome) || !yourTurn} className="mt-3" />
        </>
      }
    >
      <div className="panel p-4">
        <p className="display text-xl">{endgame.name}</p>
        <p className="mt-1 text-sm font-medium text-accent-text">
          You play {endgame.side === 'w' ? 'White' : 'Black'}. {endgame.goal === 'win' ? 'Win this position.' : `Hold the draw for ${HOLD_MOVES} moves.`}
        </p>
        <p className="mt-3 text-sm text-muted">{endgame.idea}</p>
      </div>
      <div className="panel p-4" aria-live="polite" data-testid="endgame-status">
        {state.outcome ? (
          <>
            <Verdict success={state.outcome.success}>{state.outcome.success ? 'Lesson complete' : 'Not this time'}</Verdict>
            <p className="mt-1 text-sm text-muted">{state.outcome.text.replace(' Lesson complete.', '')}</p>
          </>
        ) : (
          <p className="text-sm">{yourTurn ? (own ? `Move ${own + 1}. Your turn.` : 'Your turn.') : 'Stockfish is thinking…'}</p>
        )}
        {state.moves.length > 0 && <p className="mt-2 font-mono text-[0.8125rem] leading-relaxed text-muted">{numberedLine(endgame.fen, state.moves.map((move) => move.san))}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {state.outcome?.success && onNext && (
            <Button variant="primary" onClick={onNext}>
              Next lesson
            </Button>
          )}
          {state.outcome && !state.outcome.success && (
            <Button variant="primary" icon={Undo2} onClick={() => restart(retryLastMove(state))}>
              Take back that move
            </Button>
          )}
          <Button icon={RotateCcw} disabled={!state.moves.length} onClick={() => restart(startEndgame(endgame))}>
            Start over
          </Button>
          <Button variant="ghost" onClick={onClose}>
            All endgames
          </Button>
        </div>
      </div>
      {error && (
        <Notice tone="error" action={<Button size="sm" onClick={() => setAttempt((value) => value + 1)}>Retry</Button>}>
          {error}
        </Notice>
      )}
      <p className="text-[0.8125rem] text-faint">Each of your moves is checked against the Lichess endgame tablebase when you are online. Offline, only the final result counts.</p>
    </ExerciseLayout>
  )
}
