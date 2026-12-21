import type { CSSProperties, JSX } from 'react'
import { defaultPieces } from 'react-chessboard'
import type { PieceSet } from '@/contexts/settings'

type PieceProps = { svgStyle?: CSSProperties }
type PieceMap = Record<string, (props?: PieceProps) => JSX.Element>

/** Original DevFoundy artwork: flat castings standing on a plinth. */
export const FOUNDRY: Record<string, JSX.Element> = {
  P: (
    <>
      <path d="M15.5 34 19.300 21.500h6.400L29.500 34z" />
      <circle cx="22.5" cy="15" r="6.2" />
    </>
  ),
  R: <path d="M12 8.500h5v3.800h3V8.500h5v3.800h3V8.500h5v9.200l-3.200 3V34H15.200V20.700L12 17.700z" />,
  N: (
    <>
      <path d="M14 34c0-6.500 4.500-8.500 5.800-12.800L14.800 24l-4.500-3.800 6.500-8.800L17.300 6l5 3.800C29.500 11 33 17 33 25.500V34z" />
      <circle cx="19.4" cy="15.3" r="1.3" data-detail="" />
    </>
  ),
  B: (
    <>
      <path d="M22.5 8.500C29 14 31.500 18.500 31.500 22.500c0 3.500-2.300 5.600-4.600 6.500l1.800 5H16.300l1.800-5c-2.300-.9-4.600-3-4.600-6.500 0-4 2.500-8.500 9-14z" />
      <circle cx="22.5" cy="6.8" r="2.1" />
      <path d="M25.300 14.500 20.500 22" data-line="" />
    </>
  ),
  Q: (
    <>
      <path d="M9 13.500 15.500 34h14L36 13.500l-7 8L27.500 10l-5 10.500L17.500 10 16 21.500z" />
      <circle cx="9" cy="11.6" r="2" />
      <circle cx="17.5" cy="8.2" r="2" />
      <circle cx="27.5" cy="8.2" r="2" />
      <circle cx="36" cy="11.6" r="2" />
    </>
  ),
  K: (
    <>
      <path d="M21 4.500h3v2.700h2.800v3H24v4h-3v-4h-2.800v-3H21z" />
      <path d="M10.500 19.500c0-5 7-7 12-.7 5-6.300 12-4.300 12 .7 0 5.500-4.500 8.500-5 14.500h-14c-.5-6-5-9-5-14.500z" />
      <path d="M22.500 19v9" data-line="" />
    </>
  ),
}

function foundryPiece(type: string, white: boolean) {
  const fill = white ? '#fbfbfa' : '#23272f'
  const stroke = white ? '#23272f' : '#0b0d10'
  const detail = white ? '#23272f' : '#dfe3e9'
  return function FoundryPiece({ svgStyle }: PieceProps = {}) {
    return (
      <svg viewBox="0 0 45 45" width="100%" height="100%" style={svgStyle} className="foundry-piece" aria-hidden>
        <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" style={{ '--detail': detail } as CSSProperties}>
          {FOUNDRY[type]}
          <rect x="10" y="34" width="25" height="5.5" rx="1.4" />
          {!white && <path d="M12.500 36h20" stroke="#8b93a1" strokeWidth="1" />}
        </g>
      </svg>
    )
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
  foundry: build(foundryPiece),
  classic: defaultPieces as PieceMap,
  letters: build(letterPiece),
}

export const PIECE_NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
