import type { LucideIcon } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { IconTile, type Hue } from '@/components/ui'

/** A slim page header for board pages, so that the board and its panel get the height. Renders the page's one h1. */
export function SlimHeader({ title, subtitle, icon, hue, actions }: { title: string; subtitle?: ReactNode; icon: LucideIcon; hue: Hue; actions?: ReactNode }) {
  useEffect(() => {
    const before = document.title
    document.title = `${title} | FoundyChess`
    return () => {
      document.title = before
    }
  }, [title])
  return (
    <header className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 items-center gap-3.5">
        <IconTile icon={icon} hue={hue} size="lg" solid className="hidden sm:flex" />
        <div className="min-w-0">
          <h1 className="display text-[1.75rem] sm:text-[2rem]">{title}</h1>
          {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}
