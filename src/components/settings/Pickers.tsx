import { Check, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { useId } from 'react'
import { PIECES } from '@/components/board/pieces'
import { BOARD_THEMES, PIECE_SETS, type BoardTheme, type PieceSet, type ThemeChoice } from '@/contexts/settings'
import { cx } from '@/utils'

const tile = (on: boolean) =>
  cx(
    'relative rounded-2xl border bg-surface p-2 text-left text-[0.8125rem] transition-[border-color,transform] duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
    on ? 'border-accent shadow-[0_0_0_1px_var(--accent),0_4px_0_var(--accent-deep)]' : 'border-line hover:border-line-strong',
  )

const Tick = () => (
  <span aria-hidden className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-accent text-on-accent shadow-[0_1px_0_var(--accent-deep)]">
    <Check size={12} strokeWidth={3.5} />
  </span>
)

const THEMES: { value: ThemeChoice; label: string; icon: LucideIcon; paint: string }[] = [
  { value: 'dark', label: 'Dark', icon: Moon, paint: 'linear-gradient(135deg,#1e1e1e 60%,#141414)' },
  { value: 'light', label: 'Light', icon: Sun, paint: 'linear-gradient(135deg,#ffffff 60%,#eff1f4)' },
  { value: 'system', label: 'System', icon: Monitor, paint: 'linear-gradient(115deg,#1e1e1e 50%,#ffffff 50%)' },
]

/** Three previews of the real themes. Each is a radio, so arrow keys move between them. */
export function ThemePicker({ value, onChange }: { value: ThemeChoice; onChange: (value: ThemeChoice) => void }) {
  const name = useId()
  return (
    <fieldset>
      <legend className="eyebrow mb-2">Theme</legend>
      <div className="grid grid-cols-3 gap-2.5">
        {THEMES.map((item) => (
          <label key={item.value} className={cx(tile(item.value === value), 'cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent')}>
            <input type="radio" name={name} className="sr-only" checked={item.value === value} onChange={() => onChange(item.value)} />
            <span aria-hidden className="block h-14 rounded-xl border border-black/20" style={{ background: item.paint }}>
              <span className="flex h-full items-end gap-1 p-2">
                <span className="h-1.5 w-6 rounded-full bg-[#ff8c32]" />
                <span className="h-1.5 w-3 rounded-full bg-[#8a8a8a]/60" />
              </span>
            </span>
            <span className="mt-2 flex items-center gap-1.5 px-0.5 font-medium">
              <item.icon size={14} aria-hidden className="text-muted" />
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
    <fieldset>
      <legend className="sr-only">Board</legend>
      <p aria-hidden className="eyebrow mb-2">Board</p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {(Object.keys(BOARD_THEMES) as BoardTheme[]).map((key) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={tile(value === key)}>
            <span aria-hidden className="grid aspect-[2/1] grid-cols-8 overflow-hidden rounded-lg">
              {Array.from({ length: 16 }, (_, index) => (
                <span key={index} style={{ background: (index + Math.floor(index / 8)) % 2 ? BOARD_THEMES[key].dark : BOARD_THEMES[key].light }} />
              ))}
            </span>
            <span className={cx('mt-2 block px-0.5', value === key && 'font-semibold')}>{BOARD_THEMES[key].label}</span>
            {value === key && <Tick />}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/** Each piece set drawn as a king and a knight on the squares of the board that is chosen now. */
export function PiecePicker({ value, board, onChange }: { value: PieceSet; board: BoardTheme; onChange: (value: PieceSet) => void }) {
  const { light, dark } = BOARD_THEMES[board]
  return (
    <fieldset>
      <legend className="sr-only">Pieces</legend>
      <p aria-hidden className="eyebrow mb-2">Pieces</p>
      <div className="grid grid-cols-3 gap-2.5">
        {(Object.keys(PIECE_SETS) as PieceSet[]).map((key) => {
          const [King, Knight] = [PIECES[key].wK!, PIECES[key].bN!]
          return (
            <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={tile(value === key)}>
              <span aria-hidden className="flex overflow-hidden rounded-lg">
                <span className="aspect-square w-1/2" style={{ background: light }}>
                  <King />
                </span>
                <span className="aspect-square w-1/2" style={{ background: dark }}>
                  <Knight />
                </span>
              </span>
              <span className={cx('mt-2 block px-0.5', value === key && 'font-semibold')}>{PIECE_SETS[key]}</span>
              {value === key && <Tick />}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
