import type { CSSProperties, JSX } from 'react'
import type { PieceSet } from '@/contexts/settings'

type PieceProps = { svgStyle?: CSSProperties }
type PieceMap = Record<string, (props?: PieceProps) => JSX.Element>

/**
 * Local SVG files, one folder per set. Sources and licences are in CHESS_ASSETS.md. They are
 * drawn through <img>, so gradient ids inside one file cannot collide between boards, and only
 * the chosen set is downloaded.
 */
const FILES = import.meta.glob<string>('../../assets/pieces/*/*.svg', { eager: true, query: '?url', import: 'default' })

type ImageSet = Exclude<PieceSet, 'letters'>

export function pieceUrl(set: ImageSet, piece: string): string {
  return FILES[`../../assets/pieces/${set}/${piece}.svg`]!
}

function imagePiece(set: ImageSet) {
  return (type: string, white: boolean) => {
    const src = pieceUrl(set, `${white ? 'w' : 'b'}${type}`)
    return function ImagePiece({ svgStyle }: PieceProps = {}) {
      return <img src={src} alt="" draggable={false} style={{ display: 'block', width: '100%', height: '100%', ...svgStyle }} />
    }
  }
}

function letterPiece(type: string, white: boolean) {
  return function LetterPiece({ svgStyle }: PieceProps = {}) {
    return (
      <svg viewBox="0 0 45 45" width="100%" height="100%" style={svgStyle} aria-hidden>
        <circle cx="22.5" cy="22.5" r="16" fill={white ? '#ffffff' : '#1b1e24'} stroke={white ? '#1b1e24' : '#ffffff'} strokeWidth="1.8" />
        <text x="22.5" y="29.800" textAnchor="middle" fontSize="20" fontWeight="700" fontFamily="var(--font-mono)" fill={white ? '#1b1e24' : '#ffffff'}>
          {type}
        </text>
      </svg>
    )
  }
}

function build(factory: (type: string, white: boolean) => (props?: PieceProps) => JSX.Element): PieceMap {
  const map: PieceMap = {}
  for (const type of ['P', 'R', 'N', 'B', 'Q', 'K']) {
    map[`w${type}`] = factory(type, true)
    map[`b${type}`] = factory(type, false)
  }
  return map
}

export const PIECES: Record<PieceSet, PieceMap> = {
  staunton: build(imagePiece('staunton')),
  minimal: build(imagePiece('minimal')),
  tournament: build(imagePiece('tournament')),
  wooden: build(imagePiece('wooden')),
  signature: build(imagePiece('signature')),
  contrast: build(imagePiece('contrast')),
  letters: build(letterPiece),
}

export const PIECE_NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
