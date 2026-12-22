import { Search } from 'lucide-react'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { formatTimeControl, SOURCE_LABELS, userResult } from '@/features/chess/library'
import { opponentOf } from '@/features/games/view'
import { searchGames } from '@/features/stats/compare'
import type { StoredGame } from '@/types'
import { cx, formatDate } from '@/utils'

const LIMIT = 40
const RESULT = { win: 'Won', draw: 'Drew', loss: 'Lost' } as const

const dateOf = (game: StoredGame) => (game.playedAt > 0 ? formatDate(game.playedAt) : 'no date')
export const resultText = (game: StoredGame) => {
  const result = userResult(game)
  return result ? RESULT[result] : 'Unfinished'
}
export const gameTitle = (game: StoredGame) => `${resultText(game)} against ${opponentOf(game)?.name ?? 'unknown'}, ${dateOf(game)}`
const searchText = (game: StoredGame) => `${gameTitle(game)} ${game.opening?.name ?? ''} ${game.opening?.eco ?? ''} ${formatTimeControl(game.timeControl)} ${game.speed} ${SOURCE_LABELS[game.source]} ${game.userSide === 'w' ? 'white' : 'black'}`

/** A searchable list of games. Follows the combobox pattern: arrows move, Enter chooses, Escape closes. */
export function GameSelect({ label, value, games, reviewed, onChange }: { label: string; value: StoredGame | null; games: readonly StoredGame[]; reviewed: (game: StoredGame) => boolean; onChange: (id: string) => void }) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState<string | null>(null)
  const [at, setAt] = useState(0)
  const open = query !== null
  const found = open ? searchGames(games, query, searchText) : []
  const shown = found.slice(0, LIMIT)
  const choose = (game: StoredGame | undefined) => {
    if (!game) return
    onChange(game.id)
    setQuery(null)
  }
  const move = (to: number) => {
    const next = Math.max(0, Math.min(shown.length - 1, to))
    setAt(next)
    document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' })
  }
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' && !open) setQuery('')
    else if (event.key === 'ArrowDown') move(at + 1)
    else if (event.key === 'ArrowUp' && open) move(at - 1)
    else if (event.key === 'Enter' && open) choose(shown[at])
    else if (event.key === 'Escape' && open) setQuery(null)
    else return
    event.preventDefault()
  }
  return (
    <div className="relative min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm text-muted">
        {label}
      </label>
      <Search size={15} aria-hidden className="pointer-events-none absolute bottom-3 left-3 text-muted" />
      <input
        ref={input}
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && shown.length ? `${id}-${at}` : undefined}
        placeholder={value ? gameTitle(value) : 'Search by opponent, opening or date'}
        value={query ?? (value ? gameTitle(value) : '')}
        onFocus={(event) => event.target.select()}
        onClick={() => {
          if (open) return
          setQuery('')
          setAt(0)
        }}
        onChange={(event) => {
          setQuery(event.target.value)
          setAt(0)
        }}
        onKeyDown={onKey}
        onBlur={() => setQuery(null)}
        className="field min-h-10 w-full truncate pl-9 text-sm pointer-coarse:min-h-11"
      />
      {open && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-line-strong bg-raised shadow-(--shadow)">
          <ul id={`${id}-list`} role="listbox" aria-label={label} className="scroll-thin max-h-72 overflow-y-auto py-1">
            {shown.map((game, index) => (
              <li
                key={game.id}
                id={`${id}-${index}`}
                role="option"
                aria-selected={game.id === value?.id}
                // Keeps the focus, so that the list is still open when the click arrives.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(game)}
                onMouseMove={() => setAt(index)}
                className={cx('cursor-pointer px-3 py-1.5 text-[0.8125rem] pointer-coarse:py-2.5', index === at && 'bg-accent-soft')}
              >
                <span className="flex justify-between gap-3">
                  <span className="truncate font-medium">{gameTitle(game)}</span>
                  <span className="shrink-0 text-muted">{reviewed(game) ? 'Reviewed' : 'No review'}</span>
                </span>
                <span className="block truncate text-muted">
                  {formatTimeControl(game.timeControl)}, {game.opening?.name ?? 'no opening name'}
                </span>
              </li>
            ))}
          </ul>
          {(!shown.length || found.length > LIMIT) && <p className="border-t border-line px-3 py-2 text-[0.75rem] text-muted">{shown.length ? `The first ${LIMIT} of ${found.length}. Type to narrow the list.` : 'No game matches these words.'}</p>}
        </div>
      )}
    </div>
  )
}
