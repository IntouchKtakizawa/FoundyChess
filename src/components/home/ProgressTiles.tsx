import { Crosshair, Puzzle, Trophy, BookOpen } from 'lucide-react'
import { Link } from 'react-router'
import { Card, IconTile, type Hue } from '@/components/ui'
import type { LucideIcon } from 'lucide-react'

interface Tile {
  label: string
  value: string
  note?: string
  to: string
  icon: LucideIcon
  hue: Hue
}

/** Four numbers about training, each a link into the place that moves it. */
export function ProgressTiles({ level, endgames, endgameTotal, solved, openMistakes, due }: { level: number | null; endgames: number; endgameTotal: number; solved: number; openMistakes: number; due: number }) {
  const tiles: Tile[] = [
    { label: 'Puzzle level', value: level === null ? '–' : String(level), note: level === null ? 'Solve a puzzle' : undefined, to: '/puzzles', icon: Puzzle, hue: 'puzzle' },
    { label: 'Endgames done', value: `${endgames}/${endgameTotal}`, to: '/training?section=endgames', icon: Trophy, hue: 'train' },
    { label: 'Mistakes fixed', value: String(solved), note: openMistakes ? `${openMistakes} still open` : undefined, to: '/training?section=mistakes', icon: Crosshair, hue: 'analysis' },
    { label: 'Openings due', value: String(due), to: '/training?section=openings', icon: BookOpen, hue: 'open' },
  ]
  return (
    <Card title="Training progress">
      <ul className="grid grid-cols-2 gap-2.5">
        {tiles.map((tile) => (
          <li key={tile.label}>
            <Link to={tile.to} className="panel-well flex h-full flex-col gap-2 p-3 transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-accent/60">
              <IconTile icon={tile.icon} hue={tile.hue} size="sm" />
              <span className="stat-num block text-[1.75rem] leading-none">{tile.value}</span>
              <span className="eyebrow block">{tile.label}</span>
              {tile.note && <span className="-mt-1 block text-[0.75rem] text-muted">{tile.note}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
