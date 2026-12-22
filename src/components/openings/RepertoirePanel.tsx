import { BookMarked, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { Button, IconButton, IconTile } from '@/components/ui'
import { useCollection, useStore } from '@/contexts/AccountContext'
import { useToast } from '@/contexts/ToastContext'
import { TOUCH } from '@/components/layout/touch'
import { numberedLine, START_FEN } from '@/features/chess/position'
import { createLine, isDue, sameLine } from '@/features/openings/repertoire'
import type { Side } from '@/types'
import { cx } from '@/utils'

/** Saving the line on the board for training, and the saved lines. */
export function RepertoirePanel({ sans, name, eco, side, onOpen }: { sans: string[]; name: string | null; eco?: string; side: Side; onOpen: (line: { side: Side; moves: string[] }) => void }) {
  const lines = useCollection('repertoire')
  const store = useStore()
  const notify = useToast()
  const saved = lines?.some((line) => sameLine(line, { side, moves: sans })) ?? false
  const due = lines?.filter((line) => isDue(line)).length ?? 0
  return (
    <section aria-labelledby="repertoire-title" className={cx('panel p-4 sm:p-5', TOUCH)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <IconTile icon={BookMarked} hue="train" />
          <div>
            <p className="eyebrow mb-0.5">Train from here</p>
            <h2 id="repertoire-title" className="display text-[1.0625rem]">
              My repertoire
            </h2>
          </div>
        </div>
        {due > 0 && (
          <Link to="/training?section=openings" className="text-sm font-medium text-accent-text underline underline-offset-4">
            Drill {due} due
          </Link>
        )}
      </div>
      <Button
        icon={BookMarked}
        variant={saved || sans.length < 2 ? 'secondary' : 'primary'}
        className="w-full"
        disabled={sans.length < 2 || saved || !lines}
        onClick={async () => {
          await store.put('repertoire', createLine(side, name ?? numberedLine(START_FEN, sans.slice(0, 6)), sans, eco))
          notify(`Line saved for ${side === 'w' ? 'White' : 'Black'}`)
        }}
      >
        {saved ? 'This line is saved' : `Save this line for ${side === 'w' ? 'White' : 'Black'}`}
      </Button>
      <p className="mt-1.5 text-[0.8125rem] text-muted">{sans.length < 2 ? 'Play at least two moves to save a line. ' : ''}Flip the board to save a line for the other side.</p>
      {lines && lines.length > 0 && (
        <ul className="panel-well mt-3 divide-y divide-line overflow-hidden" data-testid="repertoire">
          {[...lines]
            .sort((a, b) => a.side.localeCompare(b.side) * -1 || a.name.localeCompare(b.name))
            .map((line) => (
              <li key={line.id} className="flex items-center">
                <button type="button" onClick={() => onOpen(line)} className="min-w-0 flex-1 px-3 py-2 text-left hover:bg-raised">
                  <span className="block truncate text-sm font-medium">{line.name}</span>
                  <span className="block truncate font-mono text-[0.75rem] text-faint">
                    {line.side === 'w' ? 'White' : 'Black'}, {numberedLine(START_FEN, line.moves)}
                  </span>
                </button>
                <IconButton
                  label={`Delete ${line.name}`}
                  icon={Trash2}
                  onClick={async () => {
                    await store.remove('repertoire', line.id)
                    notify('Line deleted', { action: { label: 'Undo', run: () => void store.put('repertoire', { ...line, updatedAt: Date.now() }) } })
                  }}
                />
              </li>
            ))}
        </ul>
      )}
    </section>
  )
}
