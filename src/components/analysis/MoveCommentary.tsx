import { RotateCcw } from 'lucide-react'
import { CoachCard } from '@/components/analysis/CoachCard'
import { moveLabel, type Commentary } from '@/features/analysis/commentary'
import { DISPLAY_INFO } from '@/features/analysis/display'
import type { AnalysisStatus } from '@/features/analysis/session'
import type { CoachFacts } from '@/features/coach/types'
import { formatScore } from '@/features/engine/score'
import type { MoveJudgement } from '@/types'
import { cx } from '@/utils'
import { ClassIcon } from './ClassIcon'

interface Props {
  facts: CoachFacts
  move: MoveJudgement | null
  commentary: Commentary | null
  status: AnalysisStatus
  analyzing: boolean
  /** True when there is a reliable evaluation of this position. */
  hasLive: boolean
  reviewedGame: boolean
  onReplay?: () => void
  /** Shorter, to leave room for the report above it. */
  compact?: boolean
}

/** Fixed height, so that stepping through a game never moves the rest of the page. Render it with the position as its key. */
export function MoveCommentary({ facts, move, commentary, status, analyzing, hasLive, reviewedGame, onReplay, compact = false }: Props) {
  return (
    <div className={cx('scroll-thin shrink-0 overflow-y-auto border-t border-line', compact ? 'h-28' : 'h-44 xl:h-48')} data-testid="commentary">
      {move ? (
        <div className="animate-rise">
          <MoveHeader move={move} onReplay={onReplay} />
          <CoachCard facts={facts} commentary={commentary} status={status} titled />
        </div>
      ) : commentary || hasLive ? (
        <CoachCard facts={facts} commentary={commentary} status={status} />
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

function MoveHeader({ move, onReplay }: { move: MoveJudgement; onReplay?: () => void }) {
  const info = DISPLAY_INFO[move.classification]
  return (
    <div className="flex items-center gap-2.5 px-3 pt-3 text-sm">
      <ClassIcon kind={move.classification} size={28} />
      <div className="min-w-0 flex-1">
        <p className="font-mono font-bold">{moveLabel(move.fenBefore, move.san)}</p>
        <p className="text-[0.8125rem] font-semibold" style={{ color: info.color }} title={info.meaning}>
          {info.label}
        </p>
      </div>
      <p className="font-mono text-[0.8125rem] whitespace-nowrap">
        <span className="sr-only">Evaluation before and after: </span>
        <span className="text-muted">{move.previousScore ? formatScore(move.previousScore) : '–'}</span>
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
  )
}
