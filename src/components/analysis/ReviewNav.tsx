import { ChevronDown, ChevronUp, CornerUpLeft, Lightbulb, Swords } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui'
import { moveLabel } from '@/features/analysis/commentary'
import { DISPLAY_INFO, displayKind } from '@/features/analysis/display'
import { numberedLine } from '@/features/chess/position'
import type { ReviewedMove } from '@/types'
import { ClassIcon } from './ClassIcon'
import { NO_FILTER, stepMoment, type MomentFilter } from './moments'
import { canRetry, type Trial, type Verdict } from './retry'

interface Props {
  moments: readonly ReviewedMove[]
  filter: MomentFilter
  /** Position on the main line. Inside a variation, the move it branches off. */
  ply: number
  inVariation: boolean
  /** The reviewed move on the board. */
  move: ReviewedMove | null
  onGo: (ply: number) => void
  onBest: () => void
  onTry: () => void
  onReturn: () => void
}

/** One row that walks through the moments that decided the game and offers what can be done about the one shown. */
export function ReviewNav({ moments, filter, ply, inVariation, move, onGo, onBest, onTry, onReturn }: Props) {
  const retry = move !== null && canRetry(move)
  const at = inVariation ? -1 : moments.findIndex((moment) => moment.ply === ply)
  const previous = stepMoment(moments, ply, -1)
  const next = stepMoment(moments, ply, 1)
  const filtered = filter.side !== NO_FILTER.side || filter.kind !== NO_FILTER.kind
  return (
    <div role="group" aria-label="Key moments" data-testid="review-nav" className="flex min-h-10 shrink-0 items-center gap-1.5 border-t border-line px-2 py-1">
      {inVariation ? (
        <Button size="sm" icon={CornerUpLeft} onClick={onReturn}>
          Back to the game
        </Button>
      ) : retry ? (
        <>
          <Button size="sm" icon={Lightbulb} onClick={onBest} title="Play the engine's line on the board as a variation" className="min-w-0">
            Best move
          </Button>
          <Button size="sm" icon={Swords} onClick={onTry} title="Go back one move and look for something better" className="min-w-0">
            Try it yourself
          </Button>
        </>
      ) : (
        <p className="min-w-0 truncate px-1 text-[0.8125rem] text-muted">{moments.length ? 'Go through the moves that mattered' : filtered ? 'No key moment matches the filter' : 'No key moments in this game'}</p>
      )}
      <span className="ml-auto shrink-0 font-mono text-[0.75rem] text-muted" title={filtered ? 'Key moments that match the filter' : 'Key moments'}>
        {at >= 0 ? `${at + 1}/${moments.length}` : moments.length || ''}
      </span>
      <NavButton label="Previous key moment" keys="p" icon={ChevronUp} to={previous} onGo={onGo} />
      <NavButton label="Next key moment" keys="n" icon={ChevronDown} to={next} onGo={onGo} />
    </div>
  )
}

function NavButton({ label, keys, icon: Icon, to, onGo }: { label: string; keys: string; icon: typeof ChevronUp; to: number | null; onGo: (ply: number) => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={`${label} (${keys.toUpperCase()})`}
      aria-keyshortcuts={keys}
      disabled={to === null}
      onClick={() => to !== null && onGo(to)}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-line text-muted hover:bg-raised hover:text-text disabled:opacity-35 pointer-coarse:size-11"
    >
      <Icon size={17} aria-hidden />
    </button>
  )
}

const percent = (loss: number) => `${Math.round(loss * 100)}%`

/** Replaces the explanation while the user looks for a better move, because the explanation names it. */
export function TrialCard({ trial, verdict, engineOn, onAgain, onAnswer, onLeave, onEngine }: { trial: Trial; verdict: Verdict | null; engineOn: boolean; onAgain: () => void; onAnswer: () => void; onLeave: () => void; onEngine: () => void }) {
  const card = useRef<HTMLElement>(null)
  // The button that opened this is gone, and the focus should not fall back to the top of the page.
  useEffect(() => card.current?.focus({ preventScroll: true }), [])
  const { move, attempt } = trial
  const kind = displayKind(move)
  const solved = verdict?.state === 'best' || verdict?.state === 'sound'
  const side = move.side === 'w' ? 'White' : 'Black'
  return (
    <section ref={card} tabIndex={-1} aria-label="Try it yourself" data-testid="trial" data-state={verdict?.state ?? 'open'} className="flex min-h-full flex-col p-3 text-sm outline-none">
      <div role="status" className="space-y-1">
        <p className="flex items-center gap-2 font-semibold">
          {verdict === null && `Find a better move for ${side}`}
          {verdict?.state === 'checking' && `Stockfish is checking ${attempt!.san}…`}
          {verdict?.state === 'best' && (
            <>
              <ClassIcon kind="best" size={20} /> {attempt!.san} is the best move
            </>
          )}
          {verdict?.state === 'sound' && (
            <>
              <ClassIcon kind={verdict.kind} size={20} /> {attempt!.san} works
            </>
          )}
          {verdict?.state === 'poor' && (
            <>
              <ClassIcon kind={verdict.kind} size={20} /> {attempt!.san} is not enough
            </>
          )}
          {verdict?.state === 'same' && `${attempt!.san} is the move from the game`}
          {verdict?.state === 'unknown' && `${attempt!.san} is not the stored best move`}
        </p>
        <p className="text-muted">
          {verdict === null && (
            <>
              The game went <span className="font-mono text-text">{moveLabel(move.fenBefore, move.san)}</span> ({DISPLAY_INFO[kind].label.toLowerCase()}), which gave away {percent(move.loss)} of the expected score. Play your move on the board.
            </>
          )}
          {verdict?.state === 'best' && 'It is the first choice of the engine in the review.'}
          {verdict?.state === 'sound' && (verdict.loss > 0.005 ? `It gives away only ${percent(verdict.loss)} of the expected score. The game move gave away ${percent(move.loss)}.` : 'It keeps the full expected score.')}
          {verdict?.state === 'poor' && `It gives away ${percent(verdict.loss)} of the expected score. The game move gave away ${percent(move.loss)}.`}
          {verdict?.state === 'same' && `It gave away ${percent(move.loss)} of the expected score.`}
          {verdict?.state === 'unknown' && (verdict.reason === 'off' ? 'That does not make it wrong. Turn on the engine to have it evaluated.' : 'Stockfish stopped before it could judge this move, so its value is unknown.')}
        </p>
        {solved && move.bestLine.length > 0 && (
          <p>
            <span className="text-muted">Best line: </span>
            <span className="font-mono text-[0.8125rem]">{numberedLine(move.fenBefore, move.bestLine.slice(0, 6))}</span>
          </p>
        )}
      </div>
      <div className="mt-auto flex flex-wrap gap-1.5 pt-2.5">
        {attempt && !solved && (
          <Button size="sm" variant="primary" onClick={onAgain}>
            Try again
          </Button>
        )}
        {verdict?.state === 'unknown' && !engineOn && (
          <Button size="sm" onClick={onEngine}>
            Turn on the engine
          </Button>
        )}
        <Button size="sm" onClick={onAnswer}>
          {solved ? 'Show the best line' : 'Show the answer'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onLeave}>
          Back to the game
        </Button>
      </div>
    </section>
  )
}
