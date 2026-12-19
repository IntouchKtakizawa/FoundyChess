import type { EngineLine, Side } from '@/types'
import { fromUci } from './score'

export interface UciInfo {
  line: EngineLine
  nodes: number
  nps: number
  timeMs: number
}

export type UciMessage =
  | { type: 'uciok' }
  | { type: 'readyok' }
  | { type: 'id'; name: string }
  | { type: 'bestmove'; move: string | null }
  | { type: 'info'; info: UciInfo }
  | { type: 'other' }

/** Parses one line of engine output. `turn` is the side to move in the searched position. */
export function parseUci(line: string, turn: Side): UciMessage {
  if (line === 'uciok') return { type: 'uciok' }
  if (line === 'readyok') return { type: 'readyok' }
  if (line.startsWith('id name ')) return { type: 'id', name: line.slice(8).trim() }
  if (line.startsWith('bestmove')) {
    const move = line.split(/\s+/)[1]
    return { type: 'bestmove', move: !move || move === '(none)' || move === '0000' ? null : move }
  }
  if (!line.startsWith('info ')) return { type: 'other' }

  const words = line.split(/\s+/)
  const numberAfter = (key: string) => {
    const index = words.indexOf(key)
    return index < 0 ? undefined : Number(words[index + 1])
  }
  const scoreAt = words.indexOf('score')
  const pvAt = words.indexOf('pv')
  const depth = numberAfter('depth')
  if (scoreAt < 0 || pvAt < 0 || depth === undefined) return { type: 'other' }
  // Aspiration-window bounds are not real evaluations yet.
  if (words.includes('lowerbound') || words.includes('upperbound')) return { type: 'other' }
  const kind = words[scoreAt + 1]
  const value = Number(words[scoreAt + 2])
  if ((kind !== 'cp' && kind !== 'mate') || !Number.isFinite(value)) return { type: 'other' }
  return {
    type: 'info',
    info: {
      line: { rank: numberAfter('multipv') ?? 1, depth, score: fromUci(kind, value, turn), pv: words.slice(pvAt + 1) },
      nodes: numberAfter('nodes') ?? 0,
      nps: numberAfter('nps') ?? 0,
      timeMs: numberAfter('time') ?? 0,
    },
  }
}
