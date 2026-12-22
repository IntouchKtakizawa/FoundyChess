import { Modal } from '@/components/ui'

const SHORTCUTS: readonly [keys: string, action: string][] = [
  ['←  →', 'Previous and next move'],
  ['↑  ↓', 'First and last position (also Home and End)'],
  ['P  N', 'Previous and next mistake or critical moment'],
  ['B', 'Play the best move of the engine'],
  ['T', 'Try to find a better move yourself'],
  ['F', 'Flip the board'],
  ['E', 'Start or stop the engine'],
  ['O', 'Open a PGN or FEN'],
  ['?', 'Show these shortcuts'],
]

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} title="Keyboard shortcuts" onClose={onClose}>
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
        {SHORTCUTS.map(([keys, action]) => (
          <div key={keys} className="contents">
            <dt>
              <kbd className="inline-block min-w-10 rounded border border-line-strong bg-raised px-2 py-0.5 text-center font-mono text-[0.8125rem]">{keys}</kbd>
            </dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[0.8125rem] text-muted">Shortcuts pause while you type or while the graph has the focus. When the board has the keyboard focus, the arrow keys choose a square.</p>
    </Modal>
  )
}
