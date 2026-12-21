import { Chessboard } from 'react-chessboard'
import { PIECES } from '@/components/board/pieces'
import { useSettings } from '@/contexts/SettingsContext'
import { BOARD_THEMES } from '@/contexts/settings'
import type { Side } from '@/types'
import { cx } from '@/utils'

/** A small still board for cards. Not interactive and hidden from assistive technology; the card text says the same. */
export function MiniBoard({ fen, orientation = 'w', className }: { fen: string; orientation?: Side; className?: string }) {
  const { settings } = useSettings()
  const theme = BOARD_THEMES[settings.board]
  return (
    <div aria-hidden className={cx('pointer-events-none aspect-square overflow-hidden rounded-md', className)}>
      <Chessboard
        options={{
          id: `mini-${fen}-${orientation}`,
          position: fen,
          boardOrientation: orientation === 'w' ? 'white' : 'black',
          allowDragging: false,
          allowDrawingArrows: false,
          showNotation: false,
          showAnimations: false,
          pieces: PIECES[settings.pieces],
          lightSquareStyle: { backgroundColor: theme.light },
          darkSquareStyle: { backgroundColor: theme.dark },
        }}
      />
    </div>
  )
}
