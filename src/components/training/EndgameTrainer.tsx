import { Check, ChevronRight, RotateCcw, Trophy, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ChessBoard } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { MiniBoard } from '@/components/board/MiniBoard'
import { Badge, Button, Notice, ProgressBar, Section } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { numberedLine, sideToMove } from '@/features/chess/position'
import { SearchCancelled } from '@/features/engine/client'
import { engine } from '@/features/engine/service'
import { endgameFen, judgeEndgame, playEndgame, retryLastMove, startEndgame, type EndgameState } from '@/features/training/endgameGame'
import { ENDGAME_GROUPS, ENDGAMES, endgameById, HOLD_MOVES, type Endgame, type EndgameGroup } from '@/features/training/endgames'
import { tablebaseVerdict } from '@/features/training/tablebase'
import { useTrainingLog } from '@/hooks/useTrainingLog'
import { errorMessage } from '@/utils'
import { Actions, ExerciseLayout, StatusPanel, TaskHeader, Verdict } from './Layout'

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
    <div className="space-y-7" data-testid="endgame-list">
      <div className="panel flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
        <p className="stat-num text-2xl">
          {done.size}
          <span className="ml-1 text-base text-faint">/ {ENDGAMES.length}</span>
        </p>
        <div className="min-w-48 flex-1">
          <p className="mb-1.5 text-sm text-muted">lessons complete. Win or hold each position against Stockfish.</p>
          <ProgressBar value={done.size / ENDGAMES.length} label="Endgame lessons complete" />
        </div>
      </div>
      {(Object.keys(ENDGAME_GROUPS) as EndgameGroup[]).map((group) => (
        <Section key={group} title={ENDGAME_GROUPS[group]}>
          <ul className="grid grid-cols-2 gap-2.5 min-[480px]:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {ENDGAMES.filter((item) => item.group === group).map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => open(item.id)} className="panel card-link group relative flex h-full w-full flex-col gap-2 p-2 text-left">
                  <span className="relative block">
                    <MiniBoard fen={item.fen} orientation={item.side} className="w-full" />
                    {done.has(item.id) && (
                      <span aria-hidden className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-pos text-on-accent shadow-md">
                        <Check size={14} strokeWidth={3.5} />
                      </span>
                    )}
                  </span>
                  <span className="px-0.5 pb-0.5">
                    <span className="block text-sm leading-snug font-semibold">{item.name}</span>
                    <span className="mt-1.5 flex items-center gap-1.5">
                      <Badge tone={item.goal === 'win' ? 'accent' : 'info'}>{item.goal === 'win' ? 'Win' : 'Draw'}</Badge>
                      {done.has(item.id) && (
                        <span className="text-[0.75rem] font-medium text-pos">
                          <span className="sr-only">Completed</span>
                          <span aria-hidden>Done</span>
                        </span>
                      )}
                    </span>
                  </span>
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
          <MoveInput onMove={onMove} disabled={Boolean(state.outcome) || !yourTurn} className="mt-3 max-lg:[&_input]:min-h-[44px]" />
        </>
      }
    >
      <TaskHeader icon={Trophy} hue="train" eyebrow={ENDGAME_GROUPS[endgame.group]} title={endgame.name} side={endgame.side}>
        <p className="text-sm font-semibold text-accent-text">{endgame.goal === 'win' ? 'Win this position.' : `Hold the draw for ${HOLD_MOVES} moves.`}</p>
        <p className="text-sm text-muted">{endgame.idea}</p>
      </TaskHeader>
      <StatusPanel testId="endgame-status" hue="train" tone={state.outcome ? (state.outcome.success ? 'pos' : 'neg') : 'neutral'} stage={state.outcome ? (state.outcome.success ? 'won' : 'lost') : 'play'}>
        {state.outcome ? (
          <>
            <Verdict success={state.outcome.success}>{state.outcome.success ? 'Lesson complete' : 'Not this time'}</Verdict>
            <p className="mt-1 text-sm text-muted">{state.outcome.text.replace(' Lesson complete.', '')}</p>
          </>
        ) : (
          <p className="display text-lg">{yourTurn ? (own ? `Move ${own + 1}. Your turn.` : 'Your turn.') : 'Stockfish is thinking…'}</p>
        )}
        {state.moves.length > 0 && <p className="mt-2 font-mono text-[0.8125rem] leading-relaxed text-muted">{numberedLine(endgame.fen, state.moves.map((move) => move.san))}</p>}
        <Actions>
          {state.outcome?.success && onNext && (
            <Button variant="primary" icon={ChevronRight} onClick={onNext}>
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
        </Actions>
      </StatusPanel>
      {error && (
        <Notice tone="error" action={<Button size="sm" onClick={() => setAttempt((value) => value + 1)}>Retry</Button>}>
          {error}
        </Notice>
      )}
      <p className="text-[0.8125rem] text-faint">Each of your moves is checked against the Lichess endgame tablebase when you are online. Offline, only the final result counts.</p>
    </ExerciseLayout>
  )
}
