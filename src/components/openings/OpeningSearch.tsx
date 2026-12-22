import { Search } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { numberedLine, START_FEN } from '@/features/chess/position'
import type { OpeningBook } from '@/features/openings/book'

/** Name or ECO search over the book. Results drop over the page below the field instead of pushing it down. */
export function OpeningSearch({ book, onPick }: { book: OpeningBook | null; onPick: (moves: string[]) => void }) {
  const [query, setQuery] = useState('')
  const deferred = useDeferredValue(query)
  const results = useMemo(() => book?.search(deferred) ?? [], [book, deferred])
  return (
    <div className="relative">
      <Search size={16} aria-hidden className="absolute top-3.5 left-3.5 text-muted" />
      <input
        type="search"
        aria-label="Search openings by name or ECO code"
        placeholder="Search by name or ECO code, for example Italian or B20"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="field min-h-[44px] pl-10 text-sm"
      />
      {deferred.trim() && (
        <ul className="panel scroll-thin absolute inset-x-0 top-full z-20 mt-2 max-h-80 overflow-y-auto shadow-(--shadow)" data-testid="opening-results">
          {results.map((item) => (
            <li key={`${item.eco}${item.name}${item.moves}`} className="border-b border-line last:border-0">
              <button
                type="button"
                className="grid w-full grid-cols-[2.8rem_minmax(0,1fr)] gap-2 px-3 py-2 text-left hover:bg-raised"
                onClick={() => {
                  onPick(item.moves.split(' '))
                  setQuery('')
                }}
              >
                <span className="font-mono text-[0.8125rem] font-semibold text-accent-text">{item.eco}</span>
                <span className="min-w-0">
                  <span className="block text-sm">{item.name}</span>
                  <span className="block truncate font-mono text-[0.75rem] text-faint">{numberedLine(START_FEN, item.moves.split(' '))}</span>
                </span>
              </button>
            </li>
          ))}
          {!results.length && <li className="p-3 text-sm text-muted">{book ? 'No opening matches this search.' : 'Loading opening names…'}</li>}
        </ul>
      )}
    </div>
  )
}
