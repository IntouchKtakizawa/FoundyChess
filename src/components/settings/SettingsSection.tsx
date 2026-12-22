import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export interface SectionDef {
  id: string
  title: string
  note: string
  icon: LucideIcon
}

/** One group of settings under its heading. The id is the anchor of the side index and of links to it. */
export function SettingsSection({ def, children }: { def: SectionDef; children: ReactNode }) {
  return (
    <section id={def.id} aria-labelledby={`${def.id}-title`} className="scroll-mt-[calc(4.5rem+env(safe-area-inset-top))] lg:scroll-mt-6">
      <div className="mb-3">
        <h2 id={`${def.id}-title`} className="display text-lg leading-tight">{def.title}</h2>
        <p className="text-[0.8125rem] text-muted">{def.note}</p>
      </div>
      {children}
    </section>
  )
}
