import { PIECES } from '@/components/board/pieces'
import { useSettings } from '@/contexts/SettingsContext'
import { BOARD_THEMES, type BoardTheme, type PieceSet } from '@/contexts/settings'
import type { Side } from '@/types'
import { cx } from '@/utils'

interface Props {
  fen: string
  orientation?: Side
  className?: string
  /** A board theme or piece set other than the saved one, for trying a choice before applying it. */
  board?: BoardTheme
  pieces?: PieceSet
  /** Marks the squares of a move in UCI notation. */
  lastMove?: string
}

/** The 64 squares from a8 to h1, each with its piece code such as `wK`, or null. */
function squares(fen: string): (string | null)[] {
  const out: (string | null)[] = []
  for (const char of fen.split(' ')[0]!) {
    if (char === '/') continue
    if (/\d/.test(char)) for (let i = 0; i < Number(char); i += 1) out.push(null)
    else out.push(`${char === char.toLowerCase() ? 'b' : 'w'}${char.toUpperCase()}`)
  }
  return out
}

/**
 * A small still board for cards and previews. It is a plain grid, so a card that is a link or a
 * button has nothing focusable inside it. It has no coordinates, which would collide with the pieces
 * at this size. Hidden from assistive technology; the card text says the same.
 */
export function MiniBoard({ fen, orientation = 'w', className, board, pieces, lastMove }: Props) {
  const { settings } = useSettings()
  const theme = BOARD_THEMES[board ?? settings.board]
  const set = PIECES[pieces ?? settings.pieces]
  const cells = squares(fen)
  // Turning the board round reverses the order of the squares. Their colours stay where they are.
  if (orientation === 'b') cells.reverse()
  const marked = [lastMove?.slice(0, 2), lastMove?.slice(2, 4)].map((square) => {
    if (!square) return -1
    const index = (8 - Number(square[1])) * 8 + 'abcdefgh'.indexOf(square[0]!)
    return orientation === 'b' ? 63 - index : index
  })
  return (
    <div aria-hidden className={cx('pointer-events-none grid aspect-square grid-cols-8 grid-rows-8 overflow-hidden rounded-md', className)}>
      {cells.map((code, index) => {
        const Piece = code ? set[code] : undefined
        const color = (index + Math.floor(index / 8)) % 2 ? theme.dark : theme.light
        return (
          <span key={index} data-piece={code ?? undefined} className="min-h-0 min-w-0" style={{ background: marked.includes(index) ? `color-mix(in srgb, #ffd632 45%, ${color})` : color }}>
            {Piece && <Piece />}
          </span>
        )
      })}
    </div>
  )
}
