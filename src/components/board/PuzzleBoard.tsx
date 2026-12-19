import { ArrowRight, ChevronLeft, ChevronRight, Lightbulb, RotateCcw, ScanSearch } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button, buttonClass, IconButton } from '@/components/ui'
import { themeLabel, PUZZLE_THEMES, type PuzzleData } from '@/features/puzzles/data'
import { answer, expectedMove, explainPuzzle, solutionPositions, startPuzzle, type PuzzleState } from '@/features/puzzles/session'
import { ChessBoard, type BoardArrow } from './ChessBoard'
import { MoveInput } from './MoveInput'
import { playMove } from '@/features/chess/position'

interface Props {
  puzzle: PuzzleData
  /** Called once, with the result of the first try. */
  onResult: (result: { solved: boolean; usedHint: boolean }) => void
  onNext?: () => void
  nextLabel?: string
  aside?: React.ReactNode
}

export function PuzzleBoard({ puzzle, onResult, onNext, nextLabel = 'Next puzzle', aside }: Props) {
  const [state, setState] = useState<PuzzleState>(() => startPuzzle(puzzle))
  const [reported, setReported] = useState<{ solved: boolean; usedHint: boolean } | null>(null)
  const [step, setStep] = useState<number | null>(null)
  const solution = useMemo(() => solutionPositions(puzzle), [puzzle])
  const report = useRef(onResult)
  useEffect(() => {
    report.current = onResult
  })

  useEffect(() => {
    if (state.status === 'playing' || reported) return
    const result = { solved: state.status === 'solved', usedHint: state.hints > 0 }
    setReported(result)
    report.current(result)
  }, [reported, state.hints, state.status])

  const done = state.status !== 'playing'
  const onMove = (move: string): boolean => {
    const played = playMove(state.fen, move)
    if (!played) return false
    const next = answer(state, played.uci)
    setState(next)
    return next.status !== 'failed'
  }
  const expected = expectedMove(state)
  const hinted = state.status === 'playing' && state.hints > 0 && expected
  const arrows: BoardArrow[] = hinted && state.hints === 2 ? [{ from: expected.slice(0, 2), to: expected.slice(2, 4) }] : []
  const shown = step === null ? null : solution[step]!
  const last = shown?.uci ?? state.lastMove
  const motifs = PUZZLE_THEMES.filter((theme) => puzzle.themes.includes(theme.id))

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,23rem)]">
      <div className="mx-auto w-full min-w-0 lg:max-w-[calc(100dvh-11rem)]">
        <ChessBoard
          fen={shown?.fen ?? state.fen}
          orientation={state.side}
          movable={done ? null : state.side}
          onMove={onMove}
          lastMove={{ from: last.slice(0, 2), to: last.slice(2, 4) }}
          highlights={hinted ? [expected.slice(0, 2)] : []}
          arrows={arrows}
          label="Puzzle board"
        />
        <MoveInput onMove={onMove} disabled={done} className="mt-3" />
      </div>
      <div className="space-y-4">
        <div className="panel p-4" aria-live="polite" data-testid="puzzle-status">
          {state.status === 'playing' && (
            <>
              <p className="display text-xl">{state.side === 'w' ? 'White' : 'Black'} to move</p>
              <p className="mt-1 text-sm text-muted">{state.step > 1 ? 'Correct. Keep going.' : 'Find the best move.'}</p>
              <Button
                className="mt-4"
                icon={Lightbulb}
                disabled={state.hints === 2}
                onClick={() => setState((current) => ({ ...current, hints: Math.min(2, current.hints + 1) as 0 | 1 | 2 }))}
              >
                {state.hints === 0 ? 'Hint' : state.hints === 1 ? 'Show the move' : 'Move shown'}
              </Button>
            </>
          )}
          {done && (
            <>
              <p className={`display text-xl ${state.status === 'solved' ? 'text-best' : 'text-blunder'}`}>{state.status === 'solved' ? 'Solved' : 'Not the best move'}</p>
              <p className="mt-1 text-sm text-muted">
                Puzzle rating {puzzle.rating}
                {motifs.length > 0 && `, ${motifs.map((theme) => themeLabel(theme.id).toLowerCase()).join(', ')}`}
              </p>
              <div className="mt-3 space-y-1.5 text-sm" data-testid="puzzle-explanation">
                {explainPuzzle(puzzle).map((part) => (
                  <p key={part}>{part}</p>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-1 border-t border-line pt-2">
                <span className="mr-auto text-sm text-muted">Step through it</span>
                <IconButton label="Previous solution move" icon={ChevronLeft} disabled={step === 0} onClick={() => setStep((value) => Math.max(0, (value ?? solution.length) - 1))} />
                <IconButton
                  label="Next solution move"
                  icon={ChevronRight}
                  disabled={step === solution.length - 1}
                  onClick={() => setStep((value) => Math.min(solution.length - 1, (value ?? -1) + 1))}
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {onNext && (
                  <Button variant="primary" icon={ArrowRight} onClick={onNext}>
                    {nextLabel}
                  </Button>
                )}
                {state.status === 'failed' && (
                  <Button
                    icon={RotateCcw}
                    onClick={() => {
                      setState(startPuzzle(puzzle))
                      setStep(null)
                    }}
                  >
                    Try again
                  </Button>
                )}
                <Link to={`/analysis?fen=${encodeURIComponent(startPuzzle(puzzle).fen)}`} className={buttonClass('ghost')}>
                  <ScanSearch size={16} aria-hidden />
                  Analyze
                </Link>
              </div>
            </>
          )}
        </div>
        {aside}
      </div>
    </div>
  )
}
