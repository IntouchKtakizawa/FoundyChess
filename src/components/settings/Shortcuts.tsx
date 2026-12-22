/** Mirrors the useShortcuts maps of the pages and the key handler of the board. Keep them in step. */
const GROUPS: { title: string; keys: [string[], string][] }[] = [
  {
    title: 'Analysis',
    keys: [
      [['←', '→'], 'Previous or next move'],
      [['↑', '↓'], 'First or last move'],
      [['F'], 'Flip the board'],
      [['E'], 'Turn the engine on or off'],
      [['O'], 'Open a PGN or FEN'],
      [['?'], 'Show the analysis shortcuts'],
    ],
  },
  {
    title: 'Opening explorer',
    keys: [
      [['←', '→'], 'Previous or next move'],
      [['↑', '↓'], 'First or last move'],
      [['F'], 'Flip the board'],
    ],
  },
  {
    title: 'Playing a game',
    keys: [
      [['←', '→'], 'Look back and forward through the moves'],
      [['F'], 'Flip the board'],
    ],
  },
  {
    title: 'Focused board',
    keys: [
      [['←', '→', '↑', '↓'], 'Choose a square'],
      [['Enter', 'Space'], 'Select a piece or move'],
      [['Esc'], 'Clear the selection'],
    ],
  },
]

export function Shortcuts() {
  return (
    <div className="panel p-4" data-testid="shortcuts">
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {GROUPS.map((group) => (
          <div key={group.title}>
            <h3 className="mb-1 text-sm font-semibold">{group.title}</h3>
            <dl className="divide-y divide-line text-[0.8125rem]">
              {group.keys.map(([keys, does]) => (
                <div key={does} className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-muted">{does}</dt>
                  <dd className="flex shrink-0 gap-1">
                    {keys.map((key) => (
                      <kbd key={key} className="min-w-6 rounded border border-line-strong bg-raised px-1.5 text-center font-mono text-[0.75rem]">
                        {key}
                      </kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      <p className="mt-4 text-[0.8125rem] text-muted">Page keys pause while you type, while a dialog is open and while the board, the graph or a list of tabs has focus.</p>
    </div>
  )
}
