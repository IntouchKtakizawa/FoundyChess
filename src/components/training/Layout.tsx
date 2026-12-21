import { CircleCheck, CircleX, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge, hueStyle, IconTile, type Hue } from '@/components/ui'
import type { Side } from '@/types'
import { cx } from '@/utils'

/**
 * Board in a lit frame on the left, the task and its controls on the right.
 * Every exercise (mistakes, openings, endgames, calculation, puzzles) shares it.
 */
export function ExerciseLayout({ board, children, size = 13 }: { board: ReactNode; children: ReactNode; size?: number }) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)]">
      <div className="mx-auto w-full min-w-0" style={{ maxWidth: `min(100%, calc(100dvh - ${size}rem))` }}>
        <BoardFrame>{board}</BoardFrame>
      </div>
      <div className="stagger space-y-4 lg:sticky lg:top-4">{children}</div>
    </div>
  )
}

/** A recessed frame with an ember glow under it: the board is the hero of every exercise. */
export function BoardFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        'rounded-[20px] border border-line-strong bg-[linear-gradient(180deg,var(--raised),var(--well))] p-2 shadow-[0_1px_0_rgb(255_255_255/0.05)_inset,0_26px_50px_-28px_rgb(255_140_50/0.35)] sm:p-3',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** Which side the player has, as a small swatch plus words. */
export function SideSwatch({ side, className }: { side: Side; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx('inline-block size-3.5 shrink-0 rounded-[4px] border', side === 'w' ? 'border-line-strong bg-[#f1e9d6]' : 'border-line-strong bg-[#1c1c1c]', className)}
    />
  )
}

/** The head of the right column: what this exercise is, in the colour of its section. */
export function TaskHeader({ icon, hue, eyebrow, title, side, children }: { icon: LucideIcon; hue: Hue; eyebrow: string; title: string; side?: Side; children?: ReactNode }) {
  return (
    <div className="panel p-4">
      <div className="flex items-center gap-3">
        <IconTile icon={icon} hue={hue} size="lg" solid />
        <div className="min-w-0">
          <p className="eyebrow">{eyebrow}</p>
          <p className="display truncate text-xl">{title}</p>
        </div>
      </div>
      {(side || children) && (
        <div className="mt-3 space-y-2">
          {side && (
            <Badge tone="accent" className="gap-1.5">
              <SideSwatch side={side} />
              You play {side === 'w' ? 'White' : 'Black'}
            </Badge>
          )}
          {children}
        </div>
      )}
    </div>
  )
}

export type StatusTone = 'neutral' | 'pos' | 'neg'
const TINT: Record<StatusTone, string> = { neutral: '', pos: 'bg-pos/10', neg: 'bg-neg/10' }
const EDGE: Record<StatusTone, string> = { neutral: 'bg-(--hue)', pos: 'bg-pos', neg: 'bg-neg' }

/**
 * The live status of an exercise. The tone tints the panel and puts a coloured edge on it;
 * the content is keyed by `stage` so each new state rises in.
 */
export function StatusPanel({ tone = 'neutral', hue = 'train', stage, testId, live = true, children }: { tone?: StatusTone; hue?: Hue; stage: string; testId: string; live?: boolean; children: ReactNode }) {
  return (
    <div className="panel relative overflow-hidden p-4 pl-5" style={hueStyle(hue)} aria-live={live ? 'polite' : undefined} data-testid={testId}>
      <span aria-hidden className={cx('pointer-events-none absolute inset-0', TINT[tone])} />
      <span aria-hidden className={cx('absolute inset-y-0 left-0 w-1', EDGE[tone])} />
      <div key={stage} className="relative animate-[rise_0.34s_cubic-bezier(0.2,0.7,0.3,1)]">
        {children}
      </div>
    </div>
  )
}

/** The headline of a finished or checked step. */
export function Verdict({ success, children }: { success: boolean; children: ReactNode }) {
  const Icon = success ? CircleCheck : CircleX
  return (
    <p className={cx('display flex items-center gap-2 text-xl', success ? 'text-best' : 'text-blunder')}>
      <Icon size={22} aria-hidden className="shrink-0" />
      <span>{children}</span>
    </p>
  )
}

/** A row of action buttons that sits under the status text. */
export function Actions({ children }: { children: ReactNode }) {
  return <div className="mt-4 flex flex-wrap gap-2">{children}</div>
}
