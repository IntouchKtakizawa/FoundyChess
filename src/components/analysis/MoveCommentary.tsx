import { RotateCcw } from 'lucide-react'
import { CoachCard } from '@/components/analysis/CoachCard'
import { DISPLAY_INFO, displayKind } from '@/features/analysis/display'
import type { CoachFacts } from '@/features/coach/types'
import { formatScore } from '@/features/engine/score'
import type { ReviewedMove, Score } from '@/types'
import { ClassIcon } from './ClassIcon'

interface Props {
  facts: CoachFacts
  move: ReviewedMove | null
  /** Evaluation before the move. */
  previous: Score | null
  analyzing: boolean
  /** True when the live engine has lines for this position. */
  hasLive: boolean
  reviewedGame: boolean
  onReplay?: () => void
}

const numbered = (move: ReviewedMove) => `${move.fenBefore.split(' ')[5]}${move.side === 'w' ? '.' : '…'} ${move.san}`

function notes(move: ReviewedMove): string[] {
  const out: string[] = []
  if (move.isSacrifice) out.push('Offers material and keeps at least equality.')
  if (move.missedMateIn !== null) out.push(`A forced mate in ${move.missedMateIn} was available.`)
  if (move.missedOpportunity) out.push('The opponent’s previous error went unpunished.')
  return out
}

/** Fixed height, so that stepping through a game never moves the rest of the page. */
export function MoveCommentary({ facts, move, previous, analyzing, hasLive, reviewedGame, onReplay }: Props) {
  return (
    <div className="scroll-thin h-64 shrink-0 overflow-y-auto border-t border-line" data-testid="commentary">
      {move ? (
        <div key={move.ply} className="animate-rise">
          <MoveDetails move={move} previous={previous} onReplay={onReplay} />
          <CoachCard facts={facts} />
        </div>
      ) : hasLive ? (
        <div className="animate-rise">
          <CoachCard facts={facts} />
        </div>
      ) : analyzing ? (
        <div role="status" className="space-y-2.5 p-3">
          <p className="text-sm text-muted">Stockfish is analyzing…</p>
          <div aria-hidden className="skeleton h-4 w-2/3" />
          <div aria-hidden className="skeleton h-4 w-full" />
          <div aria-hidden className="skeleton h-4 w-4/5" />
        </div>
      ) : (
        <p className="p-3 text-sm text-muted">{reviewedGame ? 'Choose a move to see its grade.' : 'Run a game review to grade each move, or turn on Analyze for this position.'}</p>
      )}
    </div>
  )
}

function MoveDetails({ move, previous, onReplay }: { move: ReviewedMove; previous: Score | null; onReplay?: () => void }) {
  const kind = displayKind(move)
  const info = DISPLAY_INFO[kind]
  return (
    <div className="space-y-2.5 px-3 pt-3 pb-3 text-sm">
      <div className="flex items-center gap-2.5">
        <ClassIcon kind={kind} size={28} />
        <div className="min-w-0 flex-1">
          <p className="font-mono font-bold">{numbered(move)}</p>
          <p className="text-[0.8125rem] font-semibold" style={{ color: info.color }}>
            {info.label}
          </p>
        </div>
        <p className="font-mono text-[0.8125rem] whitespace-nowrap">
          <span className="sr-only">Evaluation before and after: </span>
          <span className="text-muted">{previous ? formatScore(previous) : '–'}</span>
          <span aria-hidden className="px-1 text-faint">
            →
          </span>
          <span className="font-bold">{formatScore(move.score)}</span>
        </p>
        {onReplay && (
          <button type="button" onClick={onReplay} aria-label="Replay celebration" title="Replay celebration" className="rounded-md border border-line-strong p-1.5 text-muted hover:text-text">
            <RotateCcw size={14} aria-hidden />
          </button>
        )}
      </div>
      <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-[0.8125rem]">
        {move.bestSan && move.bestUci !== move.uci && (
          <>
            <dt className="text-muted">Best instead</dt>
            <dd className="font-mono">{move.bestLine.slice(0, 5).join(' ') || move.bestSan}</dd>
          </>
        )}
        {move.replyLine.length > 0 && (
          <>
            <dt className="text-muted">Continuation</dt>
            <dd className="font-mono">{move.replyLine.slice(0, 5).join(' ')}</dd>
          </>
        )}
      </dl>
      {notes(move).map((note) => (
        <p key={note} className="text-[0.8125rem] text-muted">
          {note}
        </p>
      ))}
    </div>
  )
}
