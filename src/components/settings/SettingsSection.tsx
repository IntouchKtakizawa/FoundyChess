import type { ReactNode } from 'react'
import { IconTile, type Hue } from '@/components/ui'
import type { LucideIcon } from 'lucide-react'

export interface SectionDef {
  id: string
  title: string
  note: string
  icon: LucideIcon
  hue: Hue
}

/** One group of settings with a coloured header. The id is the anchor of the side index. */
export function SettingsSection({ def, children }: { def: SectionDef; children: ReactNode }) {
  return (
    <section id={def.id} aria-labelledby={`${def.id}-title`} className="scroll-mt-6">
      <div className="mb-3 flex items-center gap-3">
        <IconTile icon={def.icon} hue={def.hue} size="md" />
        <div>
          <h2 id={`${def.id}-title`} className="display text-lg leading-tight">{def.title}</h2>
          <p className="text-[0.8125rem] text-muted">{def.note}</p>
        </div>
      </div>
      {children}
    </section>
  )
}
