import type { LucideIcon } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { TOUCH } from '@/components/layout/touch'
import type { Hue } from '@/components/ui'
import { cx } from '@/utils'

/** A slim page header for board pages, so that the board and its panel get the height. Renders the page's one h1. */
export function SlimHeader({ title, subtitle, icon: Icon, actions }: { title: string; subtitle?: ReactNode; icon: LucideIcon; hue: Hue; actions?: ReactNode }) {
  useEffect(() => {
    const before = document.title
    document.title = `${title} | FoundyChess`
    return () => {
      document.title = before
    }
  }, [title])
  return (
    <header className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 items-center gap-3">
        <Icon size={22} aria-hidden className="hidden shrink-0 text-muted sm:block" />
        <div className="min-w-0">
          <h1 className="display text-[1.375rem] sm:text-[1.5rem]">{title}</h1>
          {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className={cx('flex flex-wrap gap-2', TOUCH)}>{actions}</div>}
    </header>
  )
}
