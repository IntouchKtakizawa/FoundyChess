import { LoaderCircle, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { cx } from '@/utils'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'tactile cta font-bold',
  secondary: 'tactile bg-raised border border-line-strong hover:border-accent/60 font-medium',
  ghost: 'text-muted hover:bg-raised hover:text-text font-medium',
  danger: 'border border-blunder/60 text-blunder hover:bg-blunder/10 font-medium',
}

export function buttonClass(variant: Variant = 'secondary', size: 'sm' | 'md' = 'md', extra?: string): string {
  return cx(
    'inline-flex items-center justify-center gap-2 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap select-none',
    size === 'sm' ? 'min-h-8 px-2.5 text-[0.8125rem]' : 'min-h-10 px-3.5 text-sm',
    VARIANTS[variant],
    extra,
  )
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'sm' | 'md'
  icon?: LucideIcon
  busy?: boolean
}

export function Button({ variant, size, icon: Icon, busy, children, className, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} disabled={disabled || busy} {...rest}>
      {busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : Icon && <Icon size={16} aria-hidden />}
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
        'inline-flex size-10 shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-35',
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
    <fieldset className={cx('flex rounded-md border border-line-strong bg-bg p-0.5', className)}>
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={cx(
            'flex min-h-8 flex-1 cursor-pointer items-center justify-center rounded px-2.5 text-center text-[0.8125rem] whitespace-nowrap transition-colors has-focus-visible:outline-2 has-focus-visible:outline-accent',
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
      <select className="field min-h-10 pr-8 text-sm" {...rest}>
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
        className="relative h-6 w-10 shrink-0 rounded-full bg-line-strong transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:top-1 after:left-1 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4"
      />
    </label>
  )
}

export function PageHeader({ title, intro, actions }: { title: string; intro?: ReactNode; actions?: ReactNode }) {
  useEffect(() => {
    const before = document.title
    document.title = `${title} | FoundyChess`
    return () => {
      document.title = before
    }
  }, [title])
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="max-w-2xl">
        <h1 className="display text-2xl sm:text-[1.75rem]">{title}</h1>
        {intro && <p className="mt-1.5 text-muted">{intro}</p>}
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

export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong p-5">
      <Icon size={22} className="text-muted" aria-hidden />
      <div>
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1 max-w-prose text-sm text-muted">{children}</div>}
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx('skeleton', className)} />
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
    </div>
  )
}

export function Notice({ tone = 'info', children, action }: { tone?: 'info' | 'error'; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={cx(
        'flex flex-wrap items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 text-sm',
        tone === 'error' ? 'border-blunder/50 bg-blunder/8' : 'border-line bg-raised text-muted',
      )}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const percent = Math.round(value * 100)
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-bg shadow-[inset_0_1px_2px_rgb(0_0_0/0.4)]">
      <div className="h-full rounded-full bg-[linear-gradient(90deg,var(--accent-deep),var(--accent),var(--accent-hover))] transition-[width] duration-300" style={{ width: `${percent}%` }} />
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
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-xl border border-line-strong bg-surface p-0 text-text shadow-(--shadow)"
    >
      {open && (
        <div className="p-5">
          <div className="mb-3 flex items-start justify-between gap-4">
            <h2 id={id} className="display text-lg">
              {title}
            </h2>
            <IconButton label="Close" icon={X} onClick={onClose} className="-mt-2 -mr-2" />
          </div>
          {children}
          {footer && <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div>}
        </div>
      )}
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
export function Stat({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'pos' | 'neg' }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.75rem] tracking-wide text-muted uppercase">{label}</dt>
      <dd className={cx('stat-num mt-1.5 text-[2rem]', tone === 'pos' && 'text-pos', tone === 'neg' && 'text-neg')}>{value}</dd>
      {note && <dd className="mt-0.5 text-[0.8125rem] text-muted">{note}</dd>}
    </div>
  )
}

/** Card with an optional heading row. */
export function Card({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId()
  return (
    <section aria-labelledby={title ? id : undefined} className={cx('panel p-4 sm:p-5', className)}>
      {(title || action) && (
        <div className="mb-3 flex min-h-7 items-center justify-between gap-3">
          {title && (
            <h2 id={id} className="text-[0.9375rem] font-semibold">
              {title}
            </h2>
          )}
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
    <div role="tablist" aria-label={label} className={cx('scroll-thin flex gap-1.5 overflow-x-auto pb-1', className)}>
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
              else return
              event.preventDefault()
            }}
            className={cx(
              'tactile inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3.5 text-sm',
              active ? 'ring-accent bg-raised font-semibold text-text' : 'border-line bg-surface text-muted hover:text-text',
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
