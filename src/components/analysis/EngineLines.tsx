import { ChevronDown, ChevronUp, Copy } from 'lucide-react'
import { useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react'
import { MiniBoard } from '@/components/board/MiniBoard'
import { Skeleton } from '@/components/ui'
import { formatScore } from '@/features/engine/score'
import type { EngineLine, Score, Side } from '@/types'
import { cx } from '@/utils'
import { lineSteps, type LineStep } from './lines'

/** Moves worked out for a line of one row, and for an opened one. */
const SHORT = 10
const LONG = 30

interface Props {
  fen: string
  /** Must belong to `fen`. */
  lines: readonly EngineLine[]
  /** Lines the user asked for. Missing ones show as loading while `running`. */
  count: number
  running: boolean
  orientation: Side
  /** Plays moves from this position into the game as a variation. */
  onPlay: (moves: string[]) => void
  onCopy?: (moves: readonly LineStep[]) => void
}

/** White's numbers on a light chip, Black's on a dark one, as on the evaluation bar. */
export function ScoreChip({ score, className }: { score: Score; className?: string }) {
  const white = score.kind === 'cp' ? score.cp >= 0 : score.winner === 'w'
  return (
    <span
      className={cx('rounded px-1 py-0.5 text-center font-mono text-[0.75rem] leading-tight font-bold', className)}
      style={white ? { background: 'var(--eval-white)', color: '#16191f', boxShadow: 'inset 0 0 0 1px var(--line-strong)' } : { background: 'var(--eval-black)', color: '#f8fafc' }}
    >
      {formatScore(score)}
    </span>
  )
}

/**
 * Every move of a line is a button: pointing at it or focusing it shows the position on a small
 * board, and pressing it plays the line up to there. While someone points at the lines they hold
 * still, because Stockfish would otherwise change a move under the pointer.
 */
export function EngineLines({ fen, lines, count, running, orientation, onPlay, onCopy }: Props) {
  const list = useRef<HTMLOListElement>(null)
  const [held, setHeld] = useState<{ fen: string; lines: readonly EngineLine[] } | null>(null)
  const [preview, setPreview] = useState<{ fen: string; step: LineStep } | null>(null)
  const [opened, setOpened] = useState<number | null>(null)
  const shown = held?.fen === fen ? held.lines : lines

  const hold = () => {
    if (held?.fen !== fen && lines.length) setHeld({ fen, lines })
  }
  const release = () => {
    setHeld(null)
    setPreview(null)
  }

  /** Arrow keys walk through the moves, so that each line is one stop for the Tab key. */
  const onKeyDown = (event: KeyboardEvent) => {
    const move = (event.target as HTMLElement).closest<HTMLElement>('[data-step]')
    if (!move) return
    const moves = [...move.parentElement!.querySelectorAll<HTMLElement>('[data-step]')]
    const rows = [...list.current!.querySelectorAll<HTMLElement>('[data-line]')]
    const at = moves.indexOf(move)
    const row = rows.indexOf(move.parentElement!)
    const next = {
      ArrowRight: moves[at + 1],
      ArrowLeft: moves[at - 1],
      Home: moves[0],
      End: moves.at(-1),
      ArrowDown: rows[row + 1]?.querySelector<HTMLElement>('[data-step]'),
      ArrowUp: rows[row - 1]?.querySelector<HTMLElement>('[data-step]'),
    }[event.key]
    if (next === undefined && !event.key.startsWith('Arrow')) return
    event.preventDefault()
    next?.focus()
  }

  return (
    <div
      className="relative"
      onPointerMove={(event) => event.pointerType === 'mouse' && hold()}
      onPointerLeave={release}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && release()}
    >
      <ol ref={list} className="divide-y divide-line/60 border-t border-line" aria-label="Engine lines" data-testid="engine-lines" onKeyDown={onKeyDown}>
        {Array.from({ length: count }, (_, index) => {
          const line = shown[index]
          if (line) {
            return (
              <Line
                key={index}
                fen={fen}
                line={line}
                rank={index + 1}
                open={opened === index}
                onOpen={(value) => setOpened(value ? index : null)}
                onPreview={(step) => {
                  if (step) hold()
                  setPreview(step && { fen, step })
                }}
                onPlay={onPlay}
                onCopy={onCopy}
              />
            )
          }
          return running ? (
            <li key={index} className="flex h-[1.9rem] items-center px-3 pointer-coarse:h-11">
              <Skeleton className="h-3 w-full" />
            </li>
          ) : null
        })}
      </ol>
      {preview?.fen === fen && (
        <div aria-hidden data-testid="line-preview" className="pointer-events-none absolute top-full right-2 z-30 mt-1.5 w-52 rounded-md border border-line-strong bg-raised p-1 shadow-(--shadow)">
          <MiniBoard fen={preview.step.fen} lastMove={preview.step.uci} orientation={orientation} className="rounded" />
        </div>
      )}
    </div>
  )
}

function Line({ fen, line, rank, open, onOpen, onPreview, onPlay, onCopy }: { fen: string; line: EngineLine; rank: number; open: boolean; onOpen: (value: boolean) => void; onPreview: (step: LineStep | null) => void } & Pick<Props, 'onPlay' | 'onCopy'>) {
  const moves = line.pv.join(' ')
  const steps = useMemo(() => lineSteps(fen, moves.split(' ').filter(Boolean), open ? LONG : SHORT), [fen, moves, open])
  const [stop, setStop] = useState(0)
  const active = Math.min(stop, steps.length - 1)

  const onFocus = (event: SyntheticEvent<HTMLElement>, index: number) => {
    setStop(index)
    if (!event.currentTarget.matches(':focus-visible')) return
    onPreview(steps[index]!)
    // The arrow keys can reach a move that the single row cuts off.
    if (!open && event.currentTarget.offsetTop > 10) onOpen(true)
  }
  return (
    <li className="flex items-start gap-1.5 pr-1 pl-2.5">
      <ScoreChip score={line.score} className="mt-[0.35rem] w-11 shrink-0 pointer-coarse:mt-3" />
      <div
        role="toolbar"
        aria-label={`Line ${rank}, ${formatScore(line.score)}. Play the moves up to the chosen one.`}
        data-line={rank}
        className={cx('relative flex min-w-0 flex-1 flex-wrap items-center overflow-hidden py-0.5', !open && 'h-[1.9rem] pointer-coarse:h-11 pointer-coarse:py-0')}
      >
        {steps.map((step, index) => (
          <button
            key={index}
            type="button"
            data-step={index}
            tabIndex={index === active ? 0 : -1}
            onClick={(event) => {
              // After a mouse click the arrow keys should step through the game again.
              if (event.detail > 0) event.currentTarget.blur()
              onPlay(steps.slice(0, index + 1).map((entry) => entry.uci))
            }}
            onPointerEnter={(event) => event.pointerType === 'mouse' && onPreview(step)}
            onPointerLeave={() => onPreview(null)}
            onFocus={(event) => onFocus(event, index)}
            onBlur={() => onPreview(null)}
            className={cx(
              'h-[1.65rem] rounded px-1 font-mono text-[0.8125rem] whitespace-nowrap hover:bg-raised hover:text-text focus-visible:-outline-offset-2 pointer-coarse:h-11 pointer-coarse:min-w-11 pointer-coarse:px-1.5',
              index === 0 ? 'font-bold text-text' : 'text-muted',
            )}
          >
            {step.prefix && <span className="mr-0.5 font-normal text-faint">{step.prefix}</span>}
            {step.san}
          </button>
        ))}
      </div>
      {open && onCopy && <RowButton label={`Copy line ${rank}`} icon={Copy} onClick={() => onCopy(steps)} />}
      <RowButton label={open ? `Shorten line ${rank}` : `Show all of line ${rank}`} icon={open ? ChevronUp : ChevronDown} expanded={open} onClick={() => onOpen(!open)} />
    </li>
  )
}

function RowButton({ label, icon: Icon, expanded, onClick }: { label: string; icon: typeof Copy; expanded?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} aria-expanded={expanded} onClick={onClick} className="mt-[0.2rem] inline-flex size-6 shrink-0 items-center justify-center rounded text-faint hover:bg-raised hover:text-text pointer-coarse:mt-0 pointer-coarse:size-11">
      <Icon size={14} aria-hidden />
    </button>
  )
}
