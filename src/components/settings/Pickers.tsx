import { Check, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { useId } from 'react'
import { PIECES } from '@/components/board/pieces'
import { BOARD_THEMES, PIECE_SETS, type BoardTheme, type PieceSet, type ThemeChoice } from '@/contexts/settings'
import { cx } from '@/utils'

const tile = (on: boolean) =>
  cx(
    'relative min-w-0 rounded-lg border bg-surface p-2 text-left text-[0.8125rem] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
    on ? 'border-accent shadow-[0_0_0_1px_var(--accent)]' : 'border-line hover:border-line-strong hover:bg-raised',
  )

const Tick = () => (
  <span aria-hidden className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-accent text-on-accent">
    <Check size={12} strokeWidth={3.5} />
  </span>
)

const THEMES: { value: ThemeChoice; label: string; icon: LucideIcon; paint: string }[] = [
  { value: 'dark', label: 'Dark', icon: Moon, paint: '#17181b' },
  { value: 'light', label: 'Light', icon: Sun, paint: '#f4f5f7' },
  { value: 'system', label: 'System', icon: Monitor, paint: 'linear-gradient(115deg,#17181b 50%,#f4f5f7 50%)' },
]

/** Three previews of the real themes. Each is a radio, so arrow keys move between them. */
export function ThemePicker({ value, onChange }: { value: ThemeChoice; onChange: (value: ThemeChoice) => void }) {
  const name = useId()
  return (
    <fieldset>
      <legend className="eyebrow mb-2">Theme</legend>
      <div className="grid grid-cols-3 gap-2">
        {THEMES.map((item) => (
          <label key={item.value} className={cx(tile(item.value === value), 'cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent')}>
            <input type="radio" name={name} className="sr-only" checked={item.value === value} onChange={() => onChange(item.value)} />
            <span aria-hidden className="block h-10 rounded-md border border-line-strong" style={{ background: item.paint }} />
            <span className="mt-2 flex items-center gap-1.5 px-0.5 font-medium">
              <item.icon size={14} aria-hidden className="shrink-0 text-muted" />
              {item.label}
            </span>
            {item.value === value && <Tick />}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Every board theme as a small board with its own two colours, so the choice is made by looking. */
export function BoardPicker({ value, onChange }: { value: BoardTheme; onChange: (value: BoardTheme) => void }) {
  return (
    <fieldset className="@container min-w-0">
      <legend className="sr-only">Board</legend>
      <p aria-hidden className="eyebrow mb-2">Board</p>
      <div className="grid grid-cols-2 gap-2 @md:grid-cols-4">
        {(Object.keys(BOARD_THEMES) as BoardTheme[]).map((key) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={tile(value === key)}>
            <span aria-hidden className="grid aspect-[2/1] grid-cols-4 overflow-hidden rounded-md">
              {Array.from({ length: 8 }, (_, index) => (
                <span key={index} style={{ background: (index + Math.floor(index / 4)) % 2 ? BOARD_THEMES[key].dark : BOARD_THEMES[key].light }} />
              ))}
            </span>
            <span className={cx('mt-2 block px-0.5 leading-snug', value === key && 'font-semibold')}>{BOARD_THEMES[key].label}</span>
            {value === key && <Tick />}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/** Both colours, four piece kinds each, so that every set is judged on light and on dark squares. */
const SAMPLE = ['wK', 'wQ', 'wN', 'wP', 'bK', 'bQ', 'bN', 'bP'] as const

/** Each piece set drawn on the squares of the board that is being tried. */
export function PiecePicker({ value, board, onChange }: { value: PieceSet; board: BoardTheme; onChange: (value: PieceSet) => void }) {
  const { light, dark } = BOARD_THEMES[board]
  return (
    <fieldset className="@container min-w-0">
      <legend className="sr-only">Pieces</legend>
      <p aria-hidden className="eyebrow mb-2">Pieces</p>
      <div className="grid grid-cols-2 gap-2 @lg:grid-cols-3 @3xl:grid-cols-4">
        {(Object.keys(PIECE_SETS) as PieceSet[]).map((key) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={tile(value === key)}>
            <span aria-hidden className="grid grid-cols-4 overflow-hidden rounded-md">
              {SAMPLE.map((code, index) => {
                const Piece = PIECES[key][code]!
                return (
                  <span key={code} data-square className="aspect-square min-w-0" style={{ background: (index + Math.floor(index / 4)) % 2 ? dark : light }}>
                    <Piece />
                  </span>
                )
              })}
            </span>
            <span className={cx('mt-2 block px-0.5 leading-snug', value === key && 'font-semibold')}>{PIECE_SETS[key]}</span>
            {value === key && <Tick />}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
