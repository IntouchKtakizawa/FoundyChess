import type { GameSource } from '@/types'
import { cx } from '@/utils'

const HUES = [28, 160, 210, 275, 340, 50]
const hueOf = (name: string) => HUES[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % HUES.length]!

/** A coloured initial. The colour comes from the name, so the same player always looks the same. No photos are fetched. */
export function Avatar({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  const hue = hueOf(name)
  return (
    <span
      aria-hidden
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-extrabold text-black/80 shadow-[inset_0_-3px_0_rgb(0_0_0/0.2)]', className)}
      style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(160deg, hsl(${hue} 85% 68%), hsl(${hue} 75% 52%))` }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  )
}

const PLATFORM: Record<GameSource, { label: string; class: string }> = {
  lichess: { label: 'Lichess', class: 'bg-white/10 text-text' },
  chesscom: { label: 'Chess.com', class: 'bg-pos/15 text-pos' },
  pgn: { label: 'PGN', class: 'bg-raised text-muted' },
  local: { label: 'Two players', class: 'bg-raised text-muted' },
  computer: { label: 'Computer', class: 'bg-raised text-muted' },
}

export function PlatformBadge({ source, className }: { source: GameSource; className?: string }) {
  const item = PLATFORM[source]
  return <span className={cx('inline-flex items-center rounded-md px-1.5 py-0.5 text-[0.6875rem] font-semibold tracking-wide uppercase', item.class, className)}>{item.label}</span>
}
