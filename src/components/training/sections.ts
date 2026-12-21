import { Calculator, Puzzle, Target, Trophy, BookOpen, type LucideIcon } from 'lucide-react'
import type { Hue } from '@/components/ui'
import { ENDGAMES } from '@/features/training/endgames'

export type SectionId = 'calculation' | 'endgames' | 'openings' | 'mistakes'

export const SECTIONS: Record<SectionId, { title: string; intro: string; short: string; icon: LucideIcon; hue: Hue }> = {
  calculation: { title: 'Calculation', intro: 'See the whole line before you touch a piece, then check it against the solution and the engine.', short: 'Work a whole line out in your head, then check it.', icon: Calculator, hue: 'analysis' },
  endgames: { title: 'Endgames', intro: `${ENDGAMES.length} positions every player meets, against Stockfish.`, short: `${ENDGAMES.length} theory positions against Stockfish.`, icon: Trophy, hue: 'train' },
  openings: { title: 'Opening drill', intro: 'Play your saved lines from memory. Lines you know come back less often.', short: 'Your saved lines, from memory. Known lines come back later.', icon: BookOpen, hue: 'open' },
  mistakes: { title: 'Your mistakes', intro: 'Positions from your own reviewed games. Find what you missed.', short: 'Positions from your own games. Find what you missed.', icon: Target, hue: 'report' },
}

export const PUZZLE_MODE = { title: 'Puzzles', icon: Puzzle, hue: 'puzzle' as Hue }
