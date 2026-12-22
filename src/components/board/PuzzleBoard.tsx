import { ArrowRight, ChevronLeft, ChevronRight, Lightbulb, RotateCcw, ScanSearch, SkipForward } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { TOUCH } from '@/components/layout/touch'
import { Actions, ExerciseLayout, SideSwatch, StatusPanel, Verdict } from '@/components/training/Layout'
import { Badge, Button, buttonClass, IconButton } from '@/components/ui'
import { themeLabel, PUZZLE_THEMES, type PuzzleData } from '@/features/puzzles/data'
import { answer, expectedMove, explainPuzzle, solutionPositions, startPuzzle, type PuzzleState } from '@/features/puzzles/session'
import { ChessBoard, type BoardArrow } from './ChessBoard'
import { MoveInput } from './MoveInput'
import { playMove } from '@/features/chess/position'
import { cx } from '@/utils'

interface Props {
  puzzle: PuzzleData
  /** Called once, with the result of the first try. */
  onResult: (result: { solved: boolean; usedHint: boolean }) => void
  onNext?: () => void
  nextLabel?: string
  aside?: React.ReactNode
  /** Offers a Skip button while the puzzle is open. Skipping records nothing. */
  canSkip?: boolean
}

export function PuzzleBoard({ puzzle, onResult, onNext, nextLabel = 'Next puzzle', aside, canSkip }: Props) {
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

  const total = Math.ceil((puzzle.moves.length - 1) / 2)
  const found = Math.min(total, Math.floor(state.step / 2))
  const side = state.side === 'w' ? 'White' : 'Black'

  return (
    <ExerciseLayout
      size={11}
      board={
        <>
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
          <MoveInput onMove={onMove} disabled={done} className="mt-3 max-lg:[&_input]:min-h-[44px]" />
        </>
      }
    >
      <StatusPanel testId="puzzle-status" hue="puzzle" tone={state.status === 'solved' ? 'pos' : state.status === 'failed' ? 'neg' : 'neutral'} stage={`${state.status}-${state.step}`}>
        {state.status === 'playing' && (
          <>
            <p className="eyebrow">{state.step > 1 ? 'Correct. Keep going.' : 'Find the best move'}</p>
            <p className="display mt-1.5 flex items-center gap-2.5 text-xl">
              <SideSwatch side={state.side} className="size-5 rounded-md" />
              {side} to move
            </p>
            {total > 1 && (
              <div className="mt-3 flex items-center gap-2.5 text-[0.8125rem] text-muted">
                <span aria-hidden className="flex min-w-0 flex-1 gap-1">
                  {Array.from({ length: total }, (_, index) => (
                    <span key={index} className={`h-1.5 flex-1 rounded-full transition-colors ${index < found ? 'bg-pos' : 'bg-line-strong'}`} />
                  ))}
                </span>
                <span className="shrink-0 font-mono text-xs">
                  Move {Math.min(total, found + 1)} of {total}
                </span>
              </div>
            )}
            <Actions>
              <Button
                icon={Lightbulb}
                disabled={state.hints === 2}
                onClick={() => setState((current) => ({ ...current, hints: Math.min(2, current.hints + 1) as 0 | 1 | 2 }))}
              >
                {state.hints === 0 ? 'Hint' : state.hints === 1 ? 'Show the move' : 'Move shown'}
              </Button>
              {canSkip && onNext && (
                <Button variant="ghost" icon={SkipForward} onClick={onNext}>
                  Skip
                </Button>
              )}
            </Actions>
          </>
        )}
        {done && (
          <>
            <Verdict success={state.status === 'solved'}>{state.status === 'solved' ? 'Solved' : 'Not the best move'}</Verdict>
            <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-muted">
              Puzzle rating {puzzle.rating}
              {motifs.map((theme) => (
                <Badge key={theme.id} tone="neutral">
                  {themeLabel(theme.id)}
                </Badge>
              ))}
            </p>
            <div className="mt-3 space-y-2 rounded-md border border-line bg-well/60 p-3 text-sm leading-relaxed" data-testid="puzzle-explanation">
              {explainPuzzle(puzzle).map((part) => (
                <p key={part}>{part}</p>
              ))}
            </div>
            <div className={cx('mt-3 flex items-center gap-1 border-t border-line pt-2', TOUCH)}>
              <span className="mr-auto text-sm text-muted">Step through it</span>
              <IconButton label="Previous solution move" icon={ChevronLeft} disabled={step === 0} onClick={() => setStep((value) => Math.max(0, (value ?? solution.length) - 1))} />
              <IconButton
                label="Next solution move"
                icon={ChevronRight}
                disabled={step === solution.length - 1}
                onClick={() => setStep((value) => Math.min(solution.length - 1, (value ?? -1) + 1))}
              />
            </div>
            <Actions>
              {onNext && (
                <Button variant="primary" size="lg" icon={ArrowRight} onClick={onNext}>
                  {nextLabel}
                </Button>
              )}
              {state.status === 'failed' && (
                <Button
                  size="lg"
                  icon={RotateCcw}
                  onClick={() => {
                    setState(startPuzzle(puzzle))
                    setStep(null)
                  }}
                >
                  Try again
                </Button>
              )}
              <Link to={`/analysis?fen=${encodeURIComponent(startPuzzle(puzzle).fen)}`} className={buttonClass('ghost', 'lg')}>
                <ScanSearch size={18} aria-hidden />
                Analyze
              </Link>
            </Actions>
          </>
        )}
      </StatusPanel>
      {aside}
    </ExerciseLayout>
  )
}
