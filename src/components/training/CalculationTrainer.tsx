import { Brain, Check, Minus, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EnginePanel } from '@/components/analysis/EnginePanel'
import { ChessBoard } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { Button, Notice } from '@/components/ui'
import { useCollection } from '@/contexts/AccountContext'
import { ENDING_TEXT, numberedLine, opposite, positionStatus } from '@/features/chess/position'
import { puzzleLibrary, type PuzzleData } from '@/features/puzzles/data'
import { puzzleProgress } from '@/features/puzzles/level'
import { solutionPositions, startPuzzle } from '@/features/puzzles/session'
import { checkCalculation, extendLine } from '@/features/training/calculation'
import { useSettings } from '@/contexts/SettingsContext'
import { useAnalysis } from '@/hooks/useAnalysis'
import { useTrainingLog } from '@/hooks/useTrainingLog'
import { clamp, errorMessage } from '@/utils'
import { Actions, ExerciseLayout, ExerciseSkeleton, StatusPanel, TaskHeader, Verdict } from './Layout'

const MIN_OWN_MOVES = 2

export function CalculationTrainer() {
  const attempts = useCollection('attempts')
  const sessions = useCollection('sessions')
  const [puzzle, setPuzzle] = useState<PuzzleData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [round, setRound] = useState(0)
  const ready = attempts !== undefined && sessions !== undefined
  const latest = useRef({ attempts, sessions })
  useEffect(() => {
    latest.current = { attempts, sessions }
  })
  useEffect(() => {
    if (!ready) return
    let live = true
    setPuzzle(null)
    setError(null)
    const progress = puzzleProgress(latest.current.attempts ?? [])
    const seen = new Set([...progress.seen, ...(latest.current.sessions ?? []).filter((item) => item.kind === 'calculation').map((item) => item.refId)])
    const find = async (): Promise<PuzzleData | null> => {
      for (let tries = 0; tries < 60; tries += 1) {
        const found = await puzzleLibrary.pick({ target: clamp(progress.level, 400, 2900), seen })
        if (!found || found.moves.length >= MIN_OWN_MOVES * 2) return found
        seen.add(found.id)
      }
      return null
    }
    find().then(
      (found) => live && (found ? setPuzzle(found) : setError('No unseen position is left at your level.')),
      (reason: unknown) => live && setError(errorMessage(reason)),
    )
    return () => {
      live = false
    }
  }, [ready, round])
  const next = useCallback(() => setRound((value) => value + 1), [])
  if (error) {
    return (
      <Notice tone="error" action={<Button size="sm" onClick={next}>Retry</Button>}>
        {error}
      </Notice>
    )
  }
  if (!puzzle) return <ExerciseSkeleton label="Loading position" />
  return <Exercise key={puzzle.id} puzzle={puzzle} onNext={next} />
}

function Exercise({ puzzle, onNext }: { puzzle: PuzzleData; onNext: () => void }) {
  const start = useMemo(() => startPuzzle(puzzle), [puzzle])
  const [line, setLine] = useState<string[]>([])
  const [revealed, setRevealed] = useState(false)
  const [step, setStep] = useState(0)
  const log = useTrainingLog()
  const check = useMemo(() => checkCalculation(puzzle, line), [line, puzzle])
  const positions = useMemo(() => solutionPositions(puzzle), [puzzle])
  const turn = line.length % 2 === 0 ? start.side : opposite(start.side)
  const shown = revealed ? positions[step] : null
  const add = (move: string) => {
    const next = extendLine(start.fen, line, move)
    if (next) setLine(next)
    return Boolean(next)
  }
  return (
    <ExerciseLayout
      board={
        <ChessBoard
          fen={shown?.fen ?? start.fen}
          orientation={start.side}
          lastMove={{ from: (shown?.uci ?? start.lastMove).slice(0, 2), to: (shown?.uci ?? start.lastMove).slice(2, 4) }}
          label="Calculation board"
        />
      }
    >
      <TaskHeader icon={Brain} hue="analysis" eyebrow="Calculation" title={`${start.side === 'w' ? 'White' : 'Black'} to move`} side={start.side}>
        <p className="text-sm text-muted">Work out the line in your head. The board stays still. Type every move, yours and the replies, then reveal the solution.</p>
      </TaskHeader>
      <StatusPanel testId="calculation" hue="analysis" live={false} tone={revealed ? (check.success ? 'pos' : 'neg') : 'neutral'} stage={revealed ? 'revealed' : 'open'}>
        {!revealed ? (
          <>
            <p className="sr-only">{start.side === 'w' ? 'White' : 'Black'} to move</p>
            <p className="eyebrow mb-1.5">Your line</p>
            <p className="min-h-12 rounded-xl border border-line bg-well px-3 py-2 font-mono text-sm leading-relaxed shadow-[inset_0_2px_6px_rgb(0_0_0/0.25)]" aria-live="polite" data-testid="calculated-line">
              {line.length ? numberedLine(start.fen, line) : <span className="text-muted">Your line appears here</span>}
            </p>
            <MoveInput onMove={add} className="mt-3 max-lg:[&_input]:min-h-[44px]" />
            <p className="mt-2 text-[0.8125rem] text-muted">Next: {turn === start.side ? 'your move' : 'the reply'}.</p>
            <Actions>
              <Button
                variant="primary"
                disabled={!line.length}
                onClick={() => {
                  setRevealed(true)
                  void log('calculation', puzzle.id, check.success)
                }}
              >
                Reveal and compare
              </Button>
              <Button disabled={!line.length} onClick={() => setLine(line.slice(0, -1))}>
                Remove last move
              </Button>
              <Button variant="ghost" onClick={onNext}>
                Skip
              </Button>
            </Actions>
          </>
        ) : (
          <>
            <Verdict success={check.success}>{check.success ? 'Calculated to the end' : `${check.matched} of ${check.own} moves found`}</Verdict>
            <p className="mt-1 text-sm text-muted">Select a move to see the position. The engine evaluates it below.</p>
            <ol className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-well/60 text-sm">
              {check.steps.map((item, index) => (
                <li key={index}>
                  <button
                    type="button"
                    aria-current={step === index + 1}
                    onClick={() => setStep(index + 1)}
                    className="grid w-full grid-cols-[1.25rem_5rem_minmax(0,1fr)] items-center gap-2 px-3 py-1.5 text-left hover:bg-raised aria-[current=true]:bg-raised"
                  >
                    {item.correct ? (
                      <Check size={15} className="text-best" aria-label="Matches" />
                    ) : item.given ? (
                      <X size={15} className="text-blunder" aria-label="Different" />
                    ) : (
                      <Minus size={15} className="text-faint" aria-label="Not given" />
                    )}
                    <span className="font-mono font-semibold">{item.expected}</span>
                    <span className="truncate text-muted">{item.given && !item.correct ? `you wrote ${item.given}` : item.own ? 'your move' : 'reply'}</span>
                  </button>
                </li>
              ))}
            </ol>
            <Button variant="primary" className="mt-4" onClick={onNext}>
              Next position
            </Button>
          </>
        )}
      </StatusPanel>
      {revealed && <EngineAfter fen={shown?.fen ?? start.fen} />}
    </ExerciseLayout>
  )
}

function EngineAfter({ fen }: { fen: string }) {
  const { settings } = useSettings()
  const [enabled, setEnabled] = useState(true)
  const status = positionStatus([fen])
  const path = useMemo(() => [{ fen, uci: '', san: '' }], [fen])
  const analysis = useAnalysis(
    { path, game: 0 },
    { enabled, depth: settings.engineDepth, seconds: settings.engineSeconds, lines: settings.engineLines, hash: settings.engineHash },
  )
  return (
    <div className="panel overflow-hidden">
      <EnginePanel
        fen={fen}
        enabled={enabled}
        onToggle={setEnabled}
        analysis={analysis}
        onRetry={() => analysis.session.retry()}
        onPlay={() => {}}
        blocked={status.over ? ENDING_TEXT[status.reason] : null}
      />
    </div>
  )
}
