import { Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { cx } from '@/utils'

/** A radio that looks like a tactile card. The native input stays, so keyboard and screen readers work as for any radio group. */
export function OptionCard({ name, checked, onChange, children, className }: { name: string; checked: boolean; onChange: () => void; children: ReactNode; className?: string }) {
  return (
    <label
      className={cx(
        'relative flex min-w-0 cursor-pointer gap-3 rounded-2xl border p-3 transition-[transform,box-shadow,background-color,border-color] duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
        checked
          ? 'border-accent bg-[linear-gradient(180deg,var(--accent-soft),var(--raised))] shadow-[0_3px_0_var(--accent-deep)]'
          : 'border-line bg-surface shadow-[0_3px_0_rgb(0_0_0/0.28)] hover:-translate-y-px hover:border-line-strong hover:bg-raised',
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
