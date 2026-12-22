import { useEffect, useState } from 'react'
import { cx } from '@/utils'
import type { SectionDef } from './SettingsSection'

/** Sticky list of the sections on wide screens. The one in view is marked. */
export function SideIndex({ sections }: { sections: readonly SectionDef[] }) {
  const [current, setCurrent] = useState(sections[0]!.id)
  useEffect(() => {
    const seen = new Map<string, boolean>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) seen.set(entry.target.id, entry.isIntersecting)
        const first = sections.find((section) => seen.get(section.id))
        if (first) setCurrent(first.id)
      },
      { rootMargin: '-10% 0px -65% 0px' },
    )
    for (const section of sections) {
      const element = document.getElementById(section.id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [sections])
  return (
    <nav aria-label="Settings sections" className="hidden lg:sticky lg:top-6 lg:block">
      <ul className="space-y-0.5">
        {sections.map((section) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              aria-current={current === section.id ? 'location' : undefined}
              onClick={() => setCurrent(section.id)}
              className={cx('flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors pointer-coarse:min-h-[44px]', current === section.id ? 'bg-raised font-semibold text-text' : 'text-muted hover:bg-raised hover:text-text')}
            >
              <section.icon size={16} aria-hidden className={current === section.id ? 'text-accent-text' : undefined} />
              {section.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
