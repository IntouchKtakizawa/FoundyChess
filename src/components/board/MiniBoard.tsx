import { Chessboard } from 'react-chessboard'
import type { Side } from '@/types'
import { cx } from '@/utils'

/** A small still board for cards. Not interactive and hidden from assistive technology; the card text says the same. */
export function MiniBoard({ fen, orientation = 'w', className }: { fen: string; orientation?: Side; className?: string }) {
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
          lightSquareStyle: { backgroundColor: '#d7c9a8' },
          darkSquareStyle: { backgroundColor: '#8a7358' },
        }}
      />
    </div>
  )
}
