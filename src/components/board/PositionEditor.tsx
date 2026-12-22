import { Eraser, FlipVertical2, MousePointer2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { TOUCH } from '@/components/layout/touch'
import { Button, IconButton, Notice, Segmented } from '@/components/ui'
import { useSettings } from '@/contexts/SettingsContext'
import { checkFen, START_FEN } from '@/features/chess/position'
import type { Side } from '@/types'
import { cx } from '@/utils'
import { ChessBoard } from './ChessBoard'
import { PIECE_NAMES, PIECES } from './pieces'

type Placement = Record<string, string>
const FILES = 'abcdefgh'

export function readPlacement(fen: string): Placement {
  const out: Placement = {}
  fen.split(' ')[0]!.split('/').forEach((row, index) => {
    let file = 0
    for (const char of row) {
      if (/\d/.test(char)) file += Number(char)
      else out[`${FILES[file++]}${8 - index}`] = char
    }
  })
  return out
}

export function writePlacement(placement: Placement): string {
  const rows: string[] = []
  for (let rank = 8; rank >= 1; rank -= 1) {
    let row = ''
    let empty = 0
    for (const file of FILES) {
      const piece = placement[`${file}${rank}`]
      if (!piece) {
        empty += 1
        continue
      }
      row += (empty || '') + piece
      empty = 0
    }
    rows.push(row + (empty || ''))
  }
  return rows.join('/')
}

/** Castling rights that the king and rook squares still allow. */
export function possibleCastling(placement: Placement): string {
  let out = ''
  if (placement.e1 === 'K') out += (placement.h1 === 'R' ? 'K' : '') + (placement.a1 === 'R' ? 'Q' : '')
  if (placement.e8 === 'k') out += (placement.h8 === 'r' ? 'k' : '') + (placement.a8 === 'r' ? 'q' : '')
  return out
}

const CASTLING_LABELS: Record<string, string> = { K: 'White O-O', Q: 'White O-O-O', k: 'Black O-O', q: 'Black O-O-O' }

export function PositionEditor({ initial = START_FEN, submitLabel, onSubmit, onCancel }: { initial?: string; submitLabel: string; onSubmit: (fen: string) => void; onCancel: () => void }) {
  const { settings } = useSettings()
  const [placement, setPlacement] = useState(() => readPlacement(initial))
  const [turn, setTurn] = useState<Side>(initial.split(' ')[1] === 'b' ? 'b' : 'w')
  const [castling, setCastling] = useState(() => (initial.split(' ')[2] ?? '-').replace('-', ''))
  const [tool, setTool] = useState<string>('move')
  const [lifted, setLifted] = useState<string | null>(null)
  const [flipped, setFlipped] = useState(false)

  const allowed = possibleCastling(placement)
  const rights = [...castling].filter((right) => allowed.includes(right)).join('')
  const fen = `${writePlacement(placement)} ${turn} ${rights || '-'} - 0 1`
  const check = useMemo(() => checkFen(fen), [fen])

  const onSquare = (square: string) => {
    if (tool === 'move') {
      if (lifted) {
        setPlacement((current) => {
          const { [lifted]: piece, ...rest } = current
          return piece ? { ...rest, [square]: piece } : current
        })
        setLifted(null)
      } else if (placement[square]) setLifted(square)
      return
    }
    setPlacement((current) => {
      const { [square]: existing, ...rest } = current
      return tool === 'erase' || existing === tool ? rest : { ...rest, [square]: tool }
    })
  }
  // Opened from further down a page, so it starts at the board.
  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [])

  const pick = (next: string) => {
    setTool(next)
    setLifted(null)
  }
  const setAll = (next: string) => {
    setPlacement(readPlacement(next))
    setCastling(next.split(' ')[2] ?? '')
    setLifted(null)
  }

  const palette = (side: Side) =>
    ['K', 'Q', 'R', 'B', 'N', 'P'].map((type) => {
      const char = side === 'w' ? type : type.toLowerCase()
      const Piece = PIECES[settings.pieces][`${side}${type}`]!
      return (
        <button
          key={char}
          type="button"
          aria-pressed={tool === char}
          aria-label={`Place ${side === 'w' ? 'white' : 'black'} ${PIECE_NAMES[type.toLowerCase()]}`}
          onClick={() => pick(char)}
          className={cx('aspect-square rounded-md border bg-[#aab2be] p-0.5', tool === char ? 'border-accent ring-2 ring-accent' : 'border-transparent')}
        >
          <Piece />
        </button>
      )
    })

  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,30rem)_minmax(20rem,1fr)]">
      <ChessBoard fen={fen} orientation={flipped ? 'b' : 'w'} onSquare={onSquare} highlights={lifted ? [lifted] : []} label="Position editor" />
      <div className="min-w-0 space-y-4">
        <div className="space-y-1.5">
          <div className="grid grid-cols-6 gap-1 sm:gap-1.5">{palette('w')}</div>
          <div className="grid grid-cols-6 gap-1 sm:gap-1.5">{palette('b')}</div>
        </div>
        <div className={cx('flex flex-wrap gap-2', TOUCH)}>
          <Button size="sm" icon={MousePointer2} aria-pressed={tool === 'move'} onClick={() => pick('move')} className={tool === 'move' ? 'border-accent' : ''}>
            Move pieces
          </Button>
          <Button size="sm" icon={Eraser} aria-pressed={tool === 'erase'} onClick={() => pick('erase')} className={tool === 'erase' ? 'border-accent' : ''}>
            Erase
          </Button>
          <IconButton label="Flip board" icon={FlipVertical2} onClick={() => setFlipped((value) => !value)} className="max-lg:size-[44px]" />
        </div>
        <Segmented className="max-lg:[&_label]:min-h-[44px]" label="Side to move" value={turn} onChange={setTurn} options={[{ value: 'w', label: 'White to move' }, { value: 'b', label: 'Black to move' }]} />
        <fieldset className="grid grid-cols-2 gap-x-4 text-sm">
          <legend className="mb-1 text-muted">Castling rights</legend>
          {Object.entries(CASTLING_LABELS).map(([right, label]) => (
            <label key={right} className={cx('flex min-h-8 items-center gap-2 max-lg:min-h-[44px]', !allowed.includes(right) && 'text-faint')}>
              <input
                type="checkbox"
                className="size-4 accent-accent"
                disabled={!allowed.includes(right)}
                checked={rights.includes(right)}
                onChange={(event) => setCastling((current) => (event.target.checked ? current + right : current.replace(right, '')))}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <div className={cx('flex flex-wrap gap-2', TOUCH)}>
          <Button size="sm" onClick={() => setAll(START_FEN)}>
            Starting position
          </Button>
          <Button size="sm" onClick={() => setAll('8/8/8/8/8/8/8/8 w - - 0 1')}>
            Clear board
          </Button>
        </div>
        <p className="rounded-md bg-bg p-2 font-mono text-[0.75rem] break-all text-muted select-all">{fen}</p>
        {!check.ok && <Notice tone="error">{check.error}</Notice>}
        <div className={cx('flex gap-2', TOUCH)}>
          <Button variant="primary" disabled={!check.ok} onClick={() => check.ok && onSubmit(check.fen)}>
            {submitLabel}
          </Button>
          <Button onClick={onCancel}>Cancel</Button>
        </div>
      </div>
    </div>
  )
}
