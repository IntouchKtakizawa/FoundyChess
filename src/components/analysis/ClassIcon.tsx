import { useId } from 'react'
import { DISPLAY_INFO, type DisplayKind } from '@/features/analysis/display'
import { cx } from '@/utils'

/** Bright on both themes and board colors, always with dark ink. */
export const ICON_FILL: Record<DisplayKind, string> = {
  brilliant: '#f7c52b',
  great: '#5aa2f7',
  best: '#2fc574',
  excellent: '#9fdc74',
  good: '#93ac8c',
  book: '#c39a6b',
  inaccuracy: '#f6e152',
  mistake: '#fa9140',
  blunder: '#f4525a',
  missed: '#ac84f6',
}

const INK = '#14110a'

/** An exclamation or question mark drawn around x = 0. */
const Bang = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 0)`}>
    <path d="M-1.5 5.5h3l-.5 8h-2z" />
    <circle cx="0" cy="17" r="1.7" />
  </g>
)
const Query = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 0)`}>
    <path d="M-2.6 8.6C-2.6 4.6 3 4.6 3 8.4c0 2.4-2.8 2.4-2.8 4.9" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
    <circle cx=".2" cy="17" r="1.7" />
  </g>
)

function Glyph({ kind }: { kind: DisplayKind }) {
  switch (kind) {
    case 'brilliant':
      return (
        <>
          <Bang x={9} />
          <Bang x={15} />
        </>
      )
    case 'great':
      return <Bang x={12} />
    case 'best':
      return <path d="M12 4.8l2.1 4.5 4.9.6-3.6 3.4.9 4.9-4.3-2.4-4.3 2.4.9-4.9L5 9.9l4.9-.6z" />
    case 'excellent':
      return <path d="M6 12.4l4.1 4.1L18.2 8" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    case 'good':
      return <path d="M7 12.4l3.4 3.4 6.8-7" fill="none" stroke={INK} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    case 'book':
      return <path d="M5.2 7.2c2.6-.9 4.7-.5 6.2.9v9.6c-1.5-1.2-3.6-1.5-6.2-.8zm13.6 0c-2.6-.9-4.7-.5-6.2.9v9.6c1.5-1.2 3.6-1.5 6.2-.8z" />
    case 'inaccuracy':
      return (
        <>
          <Query x={9} />
          <Bang x={16} />
        </>
      )
    case 'mistake':
      return <Query x={12} />
    case 'blunder':
      return (
        <>
          <Query x={8.4} />
          <Query x={15.6} />
        </>
      )
    case 'missed':
      return (
        <>
          <Bang x={8} />
          <Query x={14.6} />
        </>
      )
  }
}

export function ClassIcon({ kind, size = 18, label, className }: { kind: DisplayKind; size?: number | string; label?: boolean; className?: string }) {
  const gold = useId()
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={cx('shrink-0', className)}
      data-kind={kind}
      {...(label ? { role: 'img', 'aria-label': DISPLAY_INFO[kind].label } : { 'aria-hidden': true })}
    >
      {kind === 'brilliant' && (
        <linearGradient id={gold} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe9a0" />
          <stop offset="1" stopColor="#eaa40c" />
        </linearGradient>
      )}
      <circle cx="12" cy="12" r="11.2" fill={kind === 'brilliant' ? `url(#${gold})` : ICON_FILL[kind]} stroke={INK} strokeWidth="1.2" />
      {kind === 'brilliant' && <circle cx="12" cy="12" r="9.6" fill="none" stroke="#fff8dc" strokeWidth=".8" />}
      <g fill={INK}>
        <Glyph kind={kind} />
      </g>
    </svg>
  )
}
