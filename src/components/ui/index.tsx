import { CircleAlert, Info, LoaderCircle, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type CSSProperties, type ReactNode, type SelectHTMLAttributes } from 'react'
import { cx } from '@/utils'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'cta font-semibold',
  secondary: 'border border-line-strong bg-raised font-medium hover:border-muted hover:text-text',
  ghost: 'text-muted hover:bg-raised hover:text-text font-medium',
  danger: 'border border-blunder/60 text-blunder hover:bg-blunder/10 font-medium',
}
type Size = 'sm' | 'md' | 'lg'
const SIZES: Record<Size, string> = {
  sm: 'min-h-8 pointer-coarse:min-h-11 px-2.5 text-[0.8125rem] rounded-[10px]',
  md: 'min-h-10 pointer-coarse:min-h-11 px-3.5 text-sm rounded-xl',
  lg: 'min-h-12 px-5 text-[0.9375rem] rounded-xl',
}

export function buttonClass(variant: Variant = 'secondary', size: Size = 'md', extra?: string): string {
  return cx('ui-action inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap select-none', SIZES[size], VARIANTS[variant], extra)
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  icon?: LucideIcon
  busy?: boolean
}

export function Button({ variant, size, icon: Icon, busy, children, className, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button aria-busy={busy} type={type} className={buttonClass(variant, size, className)} disabled={disabled || busy} {...rest}>
      {busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : Icon && <Icon size={size === 'lg' ? 18 : 16} aria-hidden />}
      {children}
    </button>
  )
}

export function IconButton({
  label,
  icon: Icon,
  active,
  className,
  ...rest
}: { label: string; icon: LucideIcon; active?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cx(
        'ui-action inline-flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-35',
        active ? 'bg-accent-soft text-accent-text' : 'text-muted hover:bg-raised hover:text-text',
        className,
      )}
      {...rest}
    >
      <Icon size={18} aria-hidden />
    </button>
  )
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}) {
  const name = useId()
  return (
    <fieldset className={cx('ui-segments flex rounded-lg border border-line bg-well p-0.5', className)}>
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={cx(
            'flex min-h-8 pointer-coarse:min-h-11 flex-1 cursor-pointer items-center justify-center rounded px-2.5 text-center text-[0.8125rem] whitespace-nowrap transition-colors has-focus-visible:outline-2 has-focus-visible:outline-accent',
            option.value === value ? 'bg-raised font-semibold text-text shadow-sm' : 'text-muted hover:text-text',
          )}
        >
          <input type="radio" name={name} className="sr-only" checked={option.value === value} onChange={() => onChange(option.value)} />
          {option.label}
        </label>
      ))}
    </fieldset>
  )
}

export function Select({ label, hideLabel, children, className, ...rest }: { label: string; hideLabel?: boolean } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className={cx('block', className)}>
      <span className={hideLabel ? 'sr-only' : 'mb-1 block text-sm text-muted'}>{label}</span>
      <select className="field min-h-10 pointer-coarse:min-h-11 pr-8 text-sm" {...rest}>
        {children}
      </select>
    </label>
  )
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2.5">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-[0.8125rem] text-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span
        aria-hidden
        className="relative h-6 w-10 shrink-0 ui-switch rounded-full bg-line-strong transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:top-1 after:left-1 after:size-4 after:rounded-full after:bg-white peer-checked:after:bg-on-accent after:transition-transform peer-checked:after:translate-x-4"
      />
    </label>
  )
}

export type Hue = 'play' | 'analysis' | 'train' | 'puzzle' | 'open' | 'report' | 'neutral'

/** Sets --hue to a section colour. Class names built at run time would never reach the stylesheet. */
export const hueStyle = (hue: Hue): CSSProperties => ({ '--hue': `var(--hue-${hue})` }) as CSSProperties

/** A section icon in a quiet square. `solid` marks the one that is active or matters most. */
export function IconTile({ icon: Icon, hue = 'play', size = 'md', solid, className }: { icon: LucideIcon; hue?: Hue; size?: 'sm' | 'md' | 'lg'; solid?: boolean; className?: string }) {
  const box = { sm: 'size-7 rounded-md', md: 'size-8 rounded-md', lg: 'size-10 rounded-lg' }[size]
  const glyph = { sm: 15, md: 17, lg: 20 }[size]
  return (
    <span
      aria-hidden
      style={hueStyle(hue)}
      className={cx('flex shrink-0 items-center justify-center border', box, solid ? 'border-accent/40 bg-accent-soft text-accent-text' : 'border-line bg-raised text-muted', className)}
    >
      <Icon size={glyph} strokeWidth={1.9} />
    </span>
  )
}

export type BadgeTone = 'neutral' | 'accent' | 'pos' | 'neg' | 'info' | 'gold'
const BADGE: Record<BadgeTone, string> = {
  neutral: 'bg-raised text-muted border-line-strong',
  accent: 'bg-accent-soft text-accent-text border-accent/40',
  pos: 'bg-pos/12 text-pos border-pos/35',
  neg: 'bg-neg/12 text-neg border-neg/35',
  info: 'bg-great/12 text-great border-great/35',
  gold: 'bg-brilliant/12 text-brilliant border-brilliant/35',
}
export function Badge({ tone = 'neutral', icon: Icon, children, className }: { tone?: BadgeTone; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex min-h-6 items-center gap-1 rounded-md border px-2 text-[0.75rem] font-semibold tracking-wide whitespace-nowrap', BADGE[tone], className)}>
      {Icon && <Icon size={12} aria-hidden />}
      {children}
    </span>
  )
}

/** Hover and keyboard-focus hint. The wrapped element must be focusable or hold a focusable child. */
export function Tip({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <span data-tip={label} className={cx('inline-flex', className)}>
      {children}
    </span>
  )
}

/** The feature panel at the top of a page, with artwork on the right. */
export function Hero({ children, art, className }: { children: ReactNode; art?: ReactNode; className?: string }) {
  return (
    <section className={cx('panel-hero p-5 sm:p-7', className)}>
      <div className="relative flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
        <div className="min-w-0 flex-1 basis-80">{children}</div>
        {art && (
          <div aria-hidden className="hidden shrink-0 sm:block">
            {art}
          </div>
        )}
      </div>
    </section>
  )
}

/** Circular progress with the figure inside. */
export function Ring({ value, size = 72, stroke = 8, label, children, tone = 'accent' }: { value: number; size?: number; stroke?: number; label: string; children?: ReactNode; tone?: 'accent' | 'pos' }) {
  const clamped = Math.max(0, Math.min(1, value))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const color = tone === 'pos' ? 'var(--pos)' : 'var(--accent)'
  return (
    <div role="img" aria-label={`${label}: ${Math.round(clamped * 100)}%`} className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--well)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          className="transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <span className="stat-num absolute text-[0.9375rem]">{children}</span>
    </div>
  )
}

/** A line with no axes, for a trend inside a card. Values are drawn as given. */
export function Sparkline({ values, label, className, height = 40 }: { values: readonly number[]; label: string; className?: string; height?: number }) {
  if (values.length < 2) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const w = 160
  const points = values.map((v, i) => [(i / (values.length - 1)) * w, 4 + (1 - (v - min) / span) * (height - 8)] as const)
  const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const [lx, ly] = points[points.length - 1]!
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className={cx('block w-full overflow-visible', className)} style={{ height }}>
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={lx} cy={ly} r="3" fill="var(--accent)" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** One slim row: the title, what the page holds, and its actions. */
export function PageHeader({ title, intro, actions }: { title: string; intro?: ReactNode; actions?: ReactNode; eyebrow?: string; icon?: LucideIcon; hue?: Hue }) {
  useEffect(() => {
    const before = document.title
    document.title = `${title} | FoundyChess`
    return () => {
      document.title = before
    }
  }, [title])
  return (
    <header className="ui-header mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
      <div className="min-w-0 max-w-3xl">
        <h1 className="display text-[1.375rem] sm:text-2xl">{title}</h1>
        {intro && <p className="mt-0.5 text-sm text-muted">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={className}>
      <div className="mb-2.5 flex min-h-8 items-center justify-between gap-3">
        <h2 id={id} className="text-base font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function EmptyState({ icon: Icon, title, children, action, art, className }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode; art?: ReactNode; className?: string }) {
  return (
    <div className={cx('relative isolate flex flex-col items-center gap-4 overflow-hidden rounded-xl border border-line bg-surface px-5 py-9 text-center sm:py-11', className)}>
      {art ? <div aria-hidden>{art}</div> : <IconTile icon={Icon} hue="neutral" size="lg" />}
      <div>
        <p className="display text-lg">{title}</p>
        {children && <div className="mx-auto mt-1.5 max-w-prose text-sm text-muted">{children}</div>}
      </div>
      {action && <div className="flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx('skeleton', className)} />
}

export type LoadingShape = 'page' | 'board' | 'table'

/** A page outline in the shape of what is coming, so nothing jumps when it arrives. */
export function Loading({ label = 'Loading', shape = 'page' }: { label?: string; shape?: LoadingShape }) {
  return (
    <div role="status" data-shape={shape} className="space-y-4">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-7 w-44" />
      {shape === 'board' ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]">
          <Skeleton className="mx-auto aspect-square w-full max-w-[calc(100dvh-14rem)]" />
          <div className="space-y-3">
            <Skeleton className="h-12" />
            {[0, 1, 2].map((row) => (
              <Skeleton key={row} className="h-8" />
            ))}
            <Skeleton className="h-64 max-lg:hidden" />
          </div>
        </div>
      ) : shape === 'table' ? (
        <>
          <Skeleton className="h-11" />
          <div className="panel divide-y divide-line">
            {Array.from({ length: 9 }, (_, row) => (
              <div key={row} className="flex h-12 items-center gap-4 px-4">
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-3.5 flex-1" />
                <Skeleton className="h-3.5 w-16" />
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <Skeleton className="h-24" />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
          </div>
        </>
      )}
    </div>
  )
}

export function Notice({ tone = 'info', children, action }: { tone?: 'info' | 'error'; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx(
        'flex flex-wrap items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 text-sm',
        tone === 'error' ? 'border-blunder/50 bg-blunder/8' : 'border-line bg-raised text-muted',
      )}
    >
      <div className="flex min-w-0 flex-1 basis-48 gap-2">
        {tone === 'error' ? <CircleAlert size={16} className="mt-0.5 shrink-0 text-blunder" aria-hidden /> : <Info size={16} className="mt-0.5 shrink-0" aria-hidden />}
        <div className="min-w-0 wrap-anywhere">{children}</div>
      </div>
      {action}
    </div>
  )
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const percent = Math.round(Math.max(0, Math.min(1, value)) * 100)
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-well">
      <div className="h-full origin-left rounded-full bg-accent transition-transform duration-200" style={{ transform: `scaleX(${percent / 100})` }} />
    </div>
  )
}

/** Native dialog: focus trapping, Escape and inert background come from the browser. */
export function Modal({ open, title, onClose, children, footer }: { open: boolean; title: string; onClose: () => void; children?: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
      className="ui-modal m-auto w-[min(30rem,calc(100vw-2rem))] rounded-xl border border-line-strong bg-surface p-0 text-text shadow-(--shadow)"
    >
      <div className="p-5">
        <div className="mb-3 flex items-start justify-between gap-4">
          <h2 id={id} className="display text-lg">
            {title}
          </h2>
          <IconButton label="Close" icon={X} onClick={onClose} className="-mt-2 -mr-2" />
        </div>
        {children}
        {footer && <div className="-mx-5 -mb-5 mt-5 flex flex-wrap justify-end gap-2 border-t bg-bg px-5 py-3">{footer}</div>}
      </div>
    </dialog>
  )
}

export function ConfirmModal({
  open,
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm text-muted">{children}</div>
    </Modal>
  )
}

/** A short label above a large figure. Shows a dash when the value cannot be computed. */
export function Stat({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'pos' | 'neg' | 'accent' }) {
  return (
    <div className="min-w-0">
      <dt className="eyebrow">{label}</dt>
      <dd className={cx('stat-num mt-2 text-[1.75rem]', tone === 'pos' && 'text-pos', tone === 'neg' && 'text-neg', tone === 'accent' && 'heat-text')}>{value}</dd>
      {note && <dd className="mt-0.5 text-[0.8125rem] text-muted">{note}</dd>}
    </div>
  )
}

/** Card with an optional heading row. */
export function Card({ title, action, children, className, eyebrow }: { title?: string; action?: ReactNode; children: ReactNode; className?: string; eyebrow?: string }) {
  const id = useId()
  return (
    <section aria-labelledby={title ? id : undefined} className={cx('panel p-4 sm:p-5', className)}>
      {(title || action) && (
        <div className="mb-3.5 flex min-h-7 items-center justify-between gap-3">
          <div>
            {eyebrow && <p className="eyebrow mb-0.5">{eyebrow}</p>}
            {title && (
              <h2 id={id} className="display text-[1.0625rem]">
                {title}
              </h2>
            )}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

/** Win, draw and loss as one segmented bar. Segments with no games take no space. */
export function OutcomeBar({ win, draw, loss, className }: { win: number; draw: number; loss: number; className?: string }) {
  const total = win + draw + loss
  if (!total) return <div aria-hidden className={cx('h-2 rounded-full bg-raised', className)} />
  const parts = [
    { key: 'win', n: win, color: 'bg-pos', label: 'won' },
    { key: 'draw', n: draw, color: 'bg-line-strong', label: 'drawn' },
    { key: 'loss', n: loss, color: 'bg-neg', label: 'lost' },
  ]
  return (
    <div role="img" aria-label={`${win} won, ${draw} drawn, ${loss} lost`} className={cx('flex h-2 gap-px overflow-hidden rounded-full', className)}>
      {parts
        .filter((part) => part.n > 0)
        .map((part) => (
          <span key={part.key} className={cx('transition-[flex-grow] duration-200', part.color)} style={{ flexGrow: part.n, flexBasis: 0 }} />
        ))}
    </div>
  )
}

/** Tabs that switch what is shown below. Controlled, with arrow-key movement. */
export function Tabs<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: readonly { value: T; label: string; icon?: LucideIcon }[]; onChange: (value: T) => void; className?: string }) {
  const uid = useId()
  const move = (index: number, step: number) => {
    const next = options[(index + step + options.length) % options.length]!
    onChange(next.value)
    document.getElementById(`${uid}-${next.value}`)?.focus()
  }
  return (
    <div role="tablist" aria-label={label} className={cx('ui-tabs scroll-thin flex gap-1.5 overflow-x-auto border-b', className)}>
      {options.map((option, index) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            id={`${uid}-${option.value}`}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') move(index, 1)
              else if (event.key === 'ArrowLeft') move(index, -1)
              else if (event.key === 'Home') move(index, -index)
              else if (event.key === 'End') move(index, options.length - index - 1)
              else return
              event.preventDefault()
            }}
            className={cx(
              'relative inline-flex min-h-11 shrink-0 items-center gap-2 px-3 text-sm font-medium',
              active ? 'text-text' : 'text-muted hover:text-text',
            )}
          >
            {option.icon && <option.icon size={16} aria-hidden className={active ? 'text-accent-text' : undefined} />}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

/** One coloured block per game, oldest to newest. */
export function ResultStrip({ results, className }: { results: readonly ('win' | 'draw' | 'loss')[]; className?: string }) {
  const color = { win: 'bg-pos', draw: 'bg-line-strong', loss: 'bg-neg' } as const
  const word = { win: 'Won', draw: 'Drawn', loss: 'Lost' } as const
  return (
    <ol aria-label="Recent results, oldest first" className={cx('flex gap-1', className)}>
      {results.map((result, index) => (
        <li key={index} title={word[result]} className={cx('h-5 min-w-0 flex-1 rounded-[5px]', color[result])}>
          <span className="sr-only">{word[result]}</span>
        </li>
      ))}
    </ol>
  )
}
