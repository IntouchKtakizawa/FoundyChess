import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Chessboard } from 'react-chessboard'
import { ClassIcon } from '@/components/analysis/ClassIcon'
import { ANIMATION_MS, BOARD_THEMES } from '@/contexts/settings'
import { useSettings } from '@/contexts/SettingsContext'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { DISPLAY_INFO, type DisplayKind } from '@/features/analysis/display'
import { checkedKing, legalTargets, sideToMove } from '@/features/chess/position'
import type { Side } from '@/types'
import { clamp, cx } from '@/utils'
import { BoardFrame } from './BoardFrame'
import { BrilliantBurst, SquareEffect } from './MoveEffects'
import { PIECE_NAMES, PIECES } from './pieces'
import { playSound } from './sound'

const FILES = 'abcdefgh'

export interface BoardArrow {
  from: string
  to: string
  color?: string
}

export interface SquareBadge {
  square: string
  kind: DisplayKind
  /** Changes when a different move is shown, which restarts the entrance. */
  moveKey: string
  /** Changes each time the brilliant celebration should play; 0 for none. */
  burst?: number
}

export interface ChessBoardProps {
  fen: string
  orientation?: Side
  /** Sides the user may move. Omit for a board that is only for viewing. */
  movable?: Side | 'both' | null
  /** Returns false when the move was not accepted. */
  onMove?: (uci: string) => boolean
  lastMove?: { from: string; to: string } | null
  arrows?: readonly BoardArrow[]
  highlights?: readonly string[]
  badge?: SquareBadge | null
  label?: string
  /** Plain board with no frame, for places that draw their own. */
  bare?: boolean
  /** Position editor: plain clicks on squares instead of moves. */
  onSquare?: (square: string) => void
  className?: string
}

function readPieces(fen: string): Map<string, string> {
  const map = new Map<string, string>()
  fen.split(' ')[0]!.split('/').forEach((row, index) => {
    let file = 0
    for (const char of row) {
      if (/\d/.test(char)) file += Number(char)
      else map.set(`${FILES[file++]}${8 - index}`, char)
    }
  })
  return map
}

function describe(square: string, piece: string | undefined): string {
  if (!piece) return `${square}, empty`
  return `${square}, ${piece === piece.toLowerCase() ? 'black' : 'white'} ${PIECE_NAMES[piece.toLowerCase()]}`
}

const squarePosition = (square: string, orientation: Side): CSSProperties => {
  const file = FILES.indexOf(square[0]!)
  const rank = Number(square[1]) - 1
  return {
    left: `${(orientation === 'w' ? file : 7 - file) * 12.5}%`,
    top: `${(orientation === 'w' ? 7 - rank : rank) * 12.5}%`,
  }
}

const LAST_MOVE = 'rgb(255 214 50 / 0.45)'
const SELECTED = 'rgb(255 176 30 / 0.7)'
const HIGHLIGHT = 'rgb(70 150 240 / 0.5)'
/** A square the user marked with the right button. */
const MARKED = 'rgb(220 70 55 / 0.62)'
const ARROW = '#2b8fd6'

export function ChessBoard({
  fen,
  orientation = 'w',
  movable = null,
  onMove,
  lastMove,
  arrows,
  highlights,
  badge,
  label = 'Chessboard',
  bare = false,
  onSquare,
  className,
}: ChessBoardProps) {
  const { settings } = useSettings()
  const still = useReducedMotion()
  const pieces = useMemo(() => readPieces(fen), [fen])
  const animated = settings.animateMoves && !still
  const step = useStepping(fen, pieces, ANIMATION_MS[settings.animationSpeed])
  // Holding an arrow key shows each position at once instead of starting an animation that the next one cuts off.
  const moving = animated && !step.rapid
  const duration = step.rapid ? 0 : ANIMATION_MS[settings.animationSpeed]
  // Feedback waits for the piece to arrive.
  const landing = moving ? duration : 0
  const boardId = useId().replace(/\W/g, '')
  const [selected, setSelected] = useState<string | null>(null)
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null)
  const [cursor, setCursor] = useState('e2')
  const [focused, setFocused] = useState(false)
  const [spoken, setSpoken] = useState('')
  const [marked, setMarked] = useState<readonly string[]>([])
  const pressing = useRef(false)

  // The drag library makes every piece a separate, unnamed tab stop. The board has
  // its own keyboard control, so the pieces are taken out of the tab order.
  const surface = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = surface.current
    if (!element) return
    const untab = () => {
      for (const piece of element.querySelectorAll('[tabindex="0"]')) piece.setAttribute('tabindex', '-1')
    }
    untab()
    const observer = new MutationObserver(untab)
    observer.observe(element, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])
  const turn = sideToMove(fen)
  const canPlay = Boolean(onMove) && (movable === 'both' || movable === turn)

  // A selection belongs to one position only.
  useEffect(() => {
    setSelected(null)
    setPromotion(null)
    setMarked([])
  }, [fen])

  // A sound for each new move shown on the board, but not for the position it first opens with.
  const heard = useRef({ fen, count: pieces.size })
  useEffect(() => {
    const before = heard.current
    heard.current = { fen, count: pieces.size }
    if (before.fen === fen || bare || !lastMove || !settings.soundEffects || step.rapid) return
    playSound(safeCheckedKing(fen) ? 'check' : pieces.size < before.count ? 'capture' : 'move')
  }, [bare, fen, lastMove, pieces, settings.soundEffects, step.rapid])

  const targets = useMemo(() => (selected && canPlay ? legalTargets(fen, selected) : []), [canPlay, fen, selected])
  const ownPiece = useCallback(
    (square: string) => {
      const piece = pieces.get(square)
      return Boolean(piece) && (piece === piece!.toLowerCase() ? 'b' : 'w') === turn
    },
    [pieces, turn],
  )

  const attempt = useCallback(
    (from: string, to: string): boolean => {
      if (!canPlay || !onMove || from === to) return false
      const target = legalTargets(fen, from).find((entry) => entry.to === to)
      if (!target) return false
      if (target.promotion && !settings.autoQueen) {
        setPromotion({ from, to })
        return false
      }
      const accepted = onMove(`${from}${to}${target.promotion ? 'q' : ''}`)
      if (accepted) setSelected(null)
      return accepted
    },
    [canPlay, fen, onMove, settings.autoQueen],
  )

  const choose = useCallback(
    (square: string) => {
      if (onSquare) return onSquare(square)
      setMarked([])
      if (!canPlay) return
      if (selected && targets.some((target) => target.to === square)) attempt(selected, square)
      else setSelected(ownPiece(square) && square !== selected ? square : null)
    },
    [attempt, canPlay, onSquare, ownPiece, selected, targets],
  )

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key]
    if (step) {
      event.preventDefault()
      event.stopPropagation()
      const flip = orientation === 'w' ? 1 : -1
      const file = clamp(FILES.indexOf(cursor[0]!) + step[0]! * flip, 0, 7)
      const rank = clamp(Number(cursor[1]) + step[1]! * flip, 1, 8)
      const next = `${FILES[file]}${rank}`
      setCursor(next)
      const reachable = targets.some((target) => target.to === next)
      setSpoken(describe(next, pieces.get(next)) + (reachable ? ', legal move' : ''))
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      choose(cursor)
      if (!onSquare && canPlay && ownPiece(cursor)) setSpoken(`${describe(cursor, pieces.get(cursor))}, selected`)
    } else if (event.key === 'Escape') {
      setSelected(null)
      setPromotion(null)
    }
  }

  const styles = useMemo(() => {
    const out: Record<string, CSSProperties> = {}
    const layer = (square: string, style: CSSProperties) => {
      out[square] = { ...out[square], ...style }
    }
    if (lastMove) {
      layer(lastMove.from, { backgroundColor: LAST_MOVE })
      layer(lastMove.to, { backgroundColor: LAST_MOVE })
    }
    for (const square of highlights ?? []) layer(square, { backgroundColor: HIGHLIGHT })
    for (const square of marked) layer(square, { backgroundColor: MARKED })
    if (selected) layer(selected, { backgroundColor: SELECTED })
    if (settings.showLegalMoves) {
      for (const target of targets) {
        layer(target.to, {
          backgroundImage: target.capture
            ? 'radial-gradient(circle, transparent 57%, rgb(15 18 22 / 0.42) 58%, rgb(15 18 22 / 0.42) 70%, transparent 71%)'
            : 'radial-gradient(circle, rgb(15 18 22 / 0.4) 17%, transparent 18%)',
        })
      }
    }
    const king = onSquare ? null : safeCheckedKing(fen)
    if (king) layer(king, { backgroundImage: 'radial-gradient(circle, rgb(230 40 45 / 0.95) 12%, rgb(230 40 45 / 0.5) 52%, transparent 75%)' })
    return out
  }, [fen, highlights, lastMove, marked, onSquare, selected, settings.showLegalMoves, targets])

  const theme = BOARD_THEMES[settings.board]
  const notation = (color: string): CSSProperties => ({ color, fontWeight: 650, fontSize: 'clamp(7px, 1.7cqw, 12px)' })

  return (
    <BoardFrame bare={bare} className={className}>
      <div
        role="application"
        aria-label={`${label}. ${turn === 'w' ? 'White' : 'Black'} to move. Use the arrow keys to choose a square and Enter to select or move.`}
        tabIndex={0}
        data-testid="board"
        data-fen={fen}
        onKeyDown={onKeyDown}
        onPointerDownCapture={() => {
          pressing.current = true
          // A drag can end outside the board, so the board itself may never see the release.
          const release = () => {
            pressing.current = false
            window.removeEventListener('pointerup', release, true)
            window.removeEventListener('pointercancel', release, true)
          }
          window.addEventListener('pointerup', release, true)
          window.addEventListener('pointercancel', release, true)
        }}
        onFocus={(event) => {
          // A mouse does not need the focus here, and with it the arrow keys would stop stepping through the game.
          if (pressing.current) (event.target as HTMLElement).blur()
          else setFocused(event.target.matches(':focus-visible'))
        }}
        onBlur={() => setFocused(false)}
        className="size-full overflow-hidden rounded-[5px]"
      >
        <div ref={surface} aria-hidden className="size-full">
          <Chessboard
            key={step.board}
            options={{
              id: boardId,
              position: fen,
              boardOrientation: orientation === 'w' ? 'white' : 'black',
              pieces: PIECES[settings.pieces],
              lightSquareStyle: { backgroundColor: theme.light },
              darkSquareStyle: { backgroundColor: theme.dark },
              lightSquareNotationStyle: notation(theme.dark),
              darkSquareNotationStyle: notation(theme.light),
              dropSquareStyle: { boxShadow: 'inset 0 0 0 4px rgb(255 255 255 / 0.65)' },
              showNotation: settings.showCoordinates,
              // Small enough to sit in the corner, clear of the piece that shares the square.
              alphaNotationStyle: { position: 'absolute', bottom: '0.5px', right: '2px', fontSize: 'clamp(7px, 2cqw, 12px)', lineHeight: 1 },
              numericNotationStyle: { position: 'absolute', top: '1px', left: '1.5px', fontSize: 'clamp(7px, 2cqw, 12px)', lineHeight: 1 },
              showAnimations: animated,
              animationDurationInMs: duration,
              allowDragging: canPlay,
              allowDragOffBoard: false,
              allowDrawingArrows: !onSquare,
              squareStyles: styles,
              arrows: (arrows ?? []).map((arrow) => ({ startSquare: arrow.from, endSquare: arrow.to, color: arrow.color ?? ARROW })),
              canDragPiece: ({ square }) => canPlay && square !== null && ownPiece(square),
              onPieceDrop: ({ sourceSquare, targetSquare }) => Boolean(targetSquare) && attempt(sourceSquare, targetSquare!),
              onSquareClick: ({ square }) => choose(square),
              onSquareRightClick: ({ square }) =>
                !onSquare && setMarked((current) => (current.includes(square) ? current.filter((entry) => entry !== square) : [...current, square])),
            }}
          />
        </div>
      </div>

      {focused && (
        <div aria-hidden className="pointer-events-none absolute size-[12.5%] border-3 border-accent" style={squarePosition(cursor, orientation)} />
      )}
      {badge && moving && <SquareEffect key={badge.moveKey} kind={badge.kind} style={squarePosition(badge.square, orientation)} delay={landing} />}
      {badge?.burst ? <BrilliantBurst key={`${badge.moveKey}:${badge.burst}`} style={squarePosition(badge.square, orientation) as { left: string; top: string }} delay={landing} /> : null}
      {badge && <Badge key={`badge:${badge.moveKey}`} badge={badge} orientation={orientation} delay={landing} />}
      {promotion && (
        <PromotionPicker
          side={turn}
          square={promotion.to}
          orientation={orientation}
          onPick={(piece) => {
            setPromotion(null)
            onMove?.(`${promotion.from}${promotion.to}${piece}`)
          }}
          onCancel={() => setPromotion(null)}
        />
      )}
      <span className="sr-only" aria-live="assertive">
        {spoken}
      </span>
    </BoardFrame>
  )
}

/**
 * Tells quick stepping, such as a held arrow key, from single moves. One quick change is not enough:
 * a computer may answer at once, and its move should still be seen. `board` changes when the board
 * must be drawn afresh: the library does not cancel its timer for an animated promotion, so on a
 * quick step after one it would put the old position back.
 */
function useStepping(fen: string, pieces: ReadonlyMap<string, string>, duration: number): { rapid: boolean; board: number } {
  const [state, setState] = useState(() => ({ fen, pieces, at: -Infinity, quick: false, rapid: false, promotedAt: -Infinity, board: 0 }))
  if (state.fen === fen) return state
  const at = performance.now()
  const near = (time: number) => at - time < duration + 60
  const quick = near(state.at)
  const rapid = quick && state.quick
  const stale = rapid && near(state.promotedAt)
  const promotedAt = !rapid && isPromotion(state.pieces, pieces) ? at : stale ? -Infinity : state.promotedAt
  const next = { fen, pieces, at, quick, rapid, promotedAt, board: state.board + (stale ? 1 : 0) }
  setState(next)
  return next
}

/** One side has a pawn fewer and a piece more, or the other way round when stepping back. */
function isPromotion(before: ReadonlyMap<string, string>, after: ReadonlyMap<string, string>): boolean {
  const count = (map: ReadonlyMap<string, string>, test: (piece: string) => boolean) => [...map.values()].filter(test).length
  return [/[NBRQ]/, /[nbrq]/].some((figures, index) => {
    const pawn = index ? 'p' : 'P'
    const pawns = count(after, (piece) => piece === pawn) - count(before, (piece) => piece === pawn)
    return pawns !== 0 && pawns === count(before, (piece) => figures.test(piece)) - count(after, (piece) => figures.test(piece))
  })
}

/** Sits on the corner of the destination square, pulled inside at the board edges. */
function Badge({ badge, orientation, delay }: { badge: SquareBadge; orientation: Side; delay: number }) {
  const position = squarePosition(badge.square, orientation)
  return (
    <div role="img" aria-label={DISPLAY_INFO[badge.kind].label} data-square-badge={badge.square} data-kind={badge.kind} className="pointer-events-none absolute z-10 size-[12.5%]" style={position}>
      <span
        className={cx('fx-badge absolute size-[42%] drop-shadow-md', position.top === '0%' ? 'top-0' : '-top-[14%]', position.left === '87.5%' ? 'right-0' : '-right-[14%]')}
        style={{ '--fx-delay': `${delay}ms` } as CSSProperties}
      >
        <ClassIcon kind={badge.kind} size="100%" className="block" />
      </span>
    </div>
  )
}

/** The position editor shows boards that chess.js refuses to load. */
function safeCheckedKing(fen: string): string | null {
  try {
    return checkedKing(fen)
  } catch {
    return null
  }
}

function PromotionPicker({
  side,
  square,
  orientation,
  onPick,
  onCancel,
}: {
  side: Side
  square: string
  orientation: Side
  onPick: (piece: string) => void
  onCancel: () => void
}) {
  const { settings } = useSettings()
  const position = squarePosition(square, orientation)
  const atTop = position.top === '0%'
  return (
    <div className="absolute inset-0 z-20 bg-black/35" onClick={onCancel}>
      <div
        role="dialog"
        aria-label="Choose a promotion piece"
        className={cx('absolute flex w-[12.5%] rounded bg-surface shadow-(--shadow)', atTop ? 'flex-col' : 'flex-col-reverse')}
        style={atTop ? { left: position.left, top: 0 } : { left: position.left, bottom: 0 }}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === 'Escape' && onCancel()}
      >
        {['q', 'n', 'r', 'b'].map((piece, index) => {
          const Piece = PIECES[settings.pieces][`${side}${piece.toUpperCase()}`]!
          return (
            <button
              key={piece}
              type="button"
              autoFocus={index === 0}
              aria-label={`Promote to ${PIECE_NAMES[piece]}`}
              className="aspect-square w-full rounded bg-[#aab2be] hover:bg-accent focus-visible:bg-accent"
              onClick={() => onPick(piece)}
            >
              <Piece />
            </button>
          )
        })}
      </div>
    </div>
  )
}
