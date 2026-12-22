import { Search } from 'lucide-react'
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { numberedLine, START_FEN } from '@/features/chess/position'
import type { OpeningBook } from '@/features/openings/book'

/** Name or ECO search over the book. Results drop over the page below the field instead of pushing it down. */
export function OpeningSearch({ book, onPick }: { book: OpeningBook | null; onPick: (moves: string[]) => void }) {
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const [expanded, setExpanded] = useState(false)
  const deferred = useDeferredValue(query)
  const results = useMemo(() => book?.search(deferred) ?? [], [book, deferred])
  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && expanded) {
          event.preventDefault()
          input.current?.focus()
          setExpanded(false)
          return
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
        event.preventDefault()
        setExpanded(true)
        const container = event.currentTarget
        if (!expanded) {
          requestAnimationFrame(() => {
            if (document.activeElement === input.current) container.querySelector('button')?.focus()
          })
          return
        }
        const buttons = Array.from(container.querySelectorAll('button'))
        const index = buttons.indexOf(event.target as HTMLButtonElement)
        const next = index + (event.key === 'ArrowDown' ? 1 : -1)
        if (buttons[next]) buttons[next].focus()
        else input.current?.focus()
      }}
    >
      <Search size={16} aria-hidden className="absolute top-3.5 left-3.5 text-muted" />
      <input
        ref={input}
        type="search"
        onFocus={() => setExpanded(true)}
        aria-label="Search openings by name or ECO code"
        placeholder="Opening name or ECO code"
        value={query}
        onChange={(event) => {
          setExpanded(true)
          setQuery(event.target.value)
        }}
        className="field min-h-11 pl-10 text-sm"
      />
      {expanded && query.trim() && deferred === query && (
        <ul className="panel page-in scroll-thin absolute inset-x-0 top-full z-20 mt-2 max-h-[min(45dvh,22rem)] overflow-y-auto shadow-(--shadow)" data-testid="opening-results">
          {results.map((item) => (
            <li key={`${item.eco}${item.name}${item.moves}`} className="border-b border-line last:border-0">
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                className="grid w-full grid-cols-[2.8rem_minmax(0,1fr)] gap-2 px-3 py-2.5 text-left hover:bg-raised focus-visible:bg-accent-soft focus-visible:outline-offset-[-2px]"
                onClick={() => {
                  input.current?.focus()
                  setExpanded(false)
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
