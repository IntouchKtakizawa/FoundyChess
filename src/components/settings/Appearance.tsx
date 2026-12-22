import { useState } from 'react'
import { MiniBoard } from '@/components/board/MiniBoard'
import { TOUCH } from '@/components/layout/touch'
import { Button } from '@/components/ui'
import { useSettings } from '@/contexts/SettingsContext'
import { BOARD_THEMES, PIECE_SETS, type BoardTheme, type PieceSet } from '@/contexts/settings'
import { cx } from '@/utils'
import { BoardPicker, PiecePicker, ThemePicker } from './Pickers'

const PREVIEW = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5'

interface Look {
  board: BoardTheme
  pieces: PieceSet
}

/**
 * The theme is applied at once. A board and piece set are first tried together on the preview,
 * then applied or cancelled, so that browsing does not change every board in the app.
 */
export function Appearance() {
  const { settings, update } = useSettings()
  // Null means nothing is being tried, so reset and sync keep showing through.
  const [draft, setDraft] = useState<Look | null>(null)
  const saved: Look = { board: settings.board, pieces: settings.pieces }
  const shown = draft ?? saved
  const changed = shown.board !== saved.board || shown.pieces !== saved.pieces
  const attempt = (patch: Partial<Look>) => {
    const next = { ...shown, ...patch }
    // Choosing the saved look again is not a change, so nothing is held back.
    setDraft(next.board === saved.board && next.pieces === saved.pieces ? null : next)
  }
  const name = `${BOARD_THEMES[shown.board].label} board, ${PIECE_SETS[shown.pieces]} pieces`
  const apply = () => {
    update(shown)
    setDraft(null)
  }

  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="panel order-2 space-y-6 p-4 sm:p-5 xl:order-1">
        <ThemePicker value={settings.theme} onChange={(theme) => update({ theme })} />
        <BoardPicker value={shown.board} onChange={(board) => attempt({ board })} />
        <PiecePicker value={shown.pieces} board={shown.board} onChange={(pieces) => attempt({ pieces })} />
      </div>
      <div className="panel order-1 self-start p-3 xl:sticky xl:top-6 xl:order-2" data-testid="look-preview">
        <p className="eyebrow mb-2">Preview</p>
        <MiniBoard fen={PREVIEW} board={shown.board} pieces={shown.pieces} className="mx-auto w-full max-w-72" />
        <p className="mt-2 text-sm" role="status">
          <span className="font-medium">{name}</span>
          <span className="text-muted">{changed ? ', not applied yet' : ', in use'}</span>
        </p>
      </div>

      {changed && (
        // Stays in reach while the pickers scroll: above the tab bar on phones, at the window edge on desktop.
        <div
          role="group"
          aria-label="Unapplied board and pieces"
          className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 order-3 flex items-center gap-3 rounded-lg border border-line-strong bg-surface p-2 shadow-(--shadow) lg:bottom-3 xl:col-span-2"
        >
          <MiniBoard fen={PREVIEW} board={shown.board} pieces={shown.pieces} className="w-14 shrink-0" />
          <p className="min-w-0 flex-1 text-[0.8125rem] leading-snug max-[419px]:sr-only">{name}</p>
          <div className={cx('ml-auto flex shrink-0 gap-2', TOUCH)}>
            <Button onClick={() => setDraft(null)}>Cancel</Button>
            <Button variant="primary" onClick={apply}>
              Apply
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
