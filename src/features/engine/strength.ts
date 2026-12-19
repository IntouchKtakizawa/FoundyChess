import type { SearchRequest } from './client'

export interface ComputerLevel {
  id: number
  name: string
  description: string
  request: Pick<SearchRequest, 'depth' | 'moveTimeMs' | 'strength'>
}

/**
 * Levels combine Stockfish's own weakening options with a depth limit. They are
 * ordered by strength but deliberately carry no Elo claim: the lite network in a
 * browser has never been calibrated against rated players.
 */
export const COMPUTER_LEVELS: readonly ComputerLevel[] = [
  { id: 1, name: 'First steps', description: 'Often leaves pieces undefended. For people learning the rules.', request: { depth: 1, strength: { skill: 0 } } },
  { id: 2, name: 'Casual', description: 'Sees immediate captures, misses most tactics.', request: { depth: 2, strength: { skill: 2 } } },
  { id: 3, name: 'Improver', description: 'Punishes simple mistakes and still makes its own.', request: { depth: 4, strength: { skill: 4 } } },
  { id: 4, name: 'Club', description: 'Solid play with regular inaccuracies.', request: { depth: 6, strength: { skill: 7 } } },
  { id: 5, name: 'Strong club', description: 'Few tactical errors. Needs a plan to beat.', request: { depth: 9, strength: { skill: 11 } } },
  { id: 6, name: 'Expert', description: 'Precise, with a rare slip.', request: { depth: 12, moveTimeMs: 1500, strength: { skill: 16 } } },
  { id: 7, name: 'Full strength', description: 'No weakening. Limited only by thinking time.', request: { depth: 18, moveTimeMs: 2500 } },
]

export function computerLevel(id: number): ComputerLevel {
  return COMPUTER_LEVELS.find((level) => level.id === id) ?? COMPUTER_LEVELS[2]!
}
