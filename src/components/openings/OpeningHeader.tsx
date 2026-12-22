import { BookOpen } from 'lucide-react'
import { IconTile } from '@/components/ui'
import type { OpeningName } from '@/types'
import { cx } from '@/utils'

interface Step {
  id: number
  san: string
}

/** The name of the opening on the board, its ECO code and the moves played so far as steps that jump back. */
export function OpeningHeader({ name, steps, current, onGo, turn }: { name: OpeningName | null; steps: Step[]; current: number; onGo: (id: number) => void; turn: 'w' | 'b' }) {
  const title = name?.name ?? (steps.length ? 'No name for this move order' : 'Starting position')
  return (
    <div className="mb-3 flex items-start gap-3.5" data-testid="opening-name">
      <IconTile icon={BookOpen} hue="open" className="hidden sm:flex" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="display text-lg sm:text-xl" aria-live="polite">
            {title}
          </p>
          {name?.eco && <span className="chip font-mono">{name.eco}</span>}
          <span className="chip">{turn === 'w' ? 'White' : 'Black'} to move</span>
        </div>
        {steps.length > 0 ? (
          <ol aria-label="Moves so far" className="scroll-thin mt-2 flex gap-1 overflow-x-auto pb-1">
            {steps.map((step, index) => {
              const here = step.id === current
              return (
                <li key={step.id} className="flex shrink-0 items-center">
                  {index % 2 === 0 && <span className="mr-1 ml-1.5 font-mono text-[0.75rem] text-faint">{index / 2 + 1}.</span>}
                  <button
                    type="button"
                    aria-current={here ? 'step' : undefined}
                    onClick={() => onGo(step.id)}
                    className={cx(
                      'min-h-8 rounded-md px-2 font-mono max-lg:min-h-[44px] max-lg:min-w-[44px] text-[0.8125rem] font-semibold transition-colors',
                      here ? 'bg-accent-soft text-accent-text shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_45%,transparent)]' : 'text-muted hover:bg-raised hover:text-text',
                    )}
                  >
                    {step.san}
                  </button>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="mt-1 text-sm text-muted">Play a move on the board, pick one from the table, or search for an opening by name.</p>
        )}
      </div>
    </div>
  )
}
