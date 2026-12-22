import { Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { cx } from '@/utils'

/** A radio that looks like a tactile card. The native input stays, so keyboard and screen readers work as for any radio group. */
export function OptionCard({ name, checked, onChange, children, className }: { name: string; checked: boolean; onChange: () => void; children: ReactNode; className?: string }) {
  return (
    <label
      className={cx(
        'relative flex min-h-[44px] min-w-0 cursor-pointer gap-3 rounded-lg border p-3 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
        checked
          ? 'border-accent bg-accent-soft shadow-[0_0_0_1px_var(--accent)]'
          : 'border-line bg-surface hover:border-line-strong hover:bg-raised',
        className,
      )}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} />
      {children}
      {checked && (
        <span aria-hidden className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-accent text-on-accent">
          <Check size={12} strokeWidth={3} />
        </span>
      )}
    </label>
  )
}

/** The same radio as a row of one list, for choices that read in order. The radio dot is drawn, so the choice never depends on colour alone. */
export function OptionRow({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label
      className={cx(
        'flex min-h-[44px] min-w-0 cursor-pointer items-center gap-3 px-3 py-2 transition-colors has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-accent',
        checked ? 'bg-accent-soft' : 'hover:bg-raised',
      )}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} />
      <span aria-hidden className={cx('flex size-4 shrink-0 items-center justify-center rounded-full border', checked ? 'border-accent' : 'border-line-strong')}>
        {checked && <span className="size-2 rounded-full bg-accent" />}
      </span>
      {children}
    </label>
  )
}
