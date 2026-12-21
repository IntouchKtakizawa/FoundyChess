import { deviceProfile } from '@/features/engine/device'
import type { ReviewDepth } from '@/types'
import { clamp } from '@/utils'

export type ThemeChoice = 'dark' | 'light' | 'system'
export type BoardTheme = 'ember' | 'steel' | 'walnut' | 'moss' | 'harbor' | 'contrast'
export type PieceSet = 'foundry' | 'classic' | 'letters'

export interface Settings {
  theme: ThemeChoice
  board: BoardTheme
  pieces: PieceSet
  showLegalMoves: boolean
  showCoordinates: boolean
  animateMoves: boolean
  celebrationEffects: boolean
  autoQueen: boolean
  /** Whether the analysis page searches by itself. Remembered from the Analyze and Stop button. */
  engineOn: boolean
  engineDepth: number
  /** Seconds per position, or 0 for no time limit. */
  engineSeconds: number
  engineLines: number
  engineHash: number
  reviewDepth: ReviewDepth
}

/** Engine limits describe this device, so they are never synchronized. */
export const SYNCED_SETTINGS = ['theme', 'board', 'pieces', 'showLegalMoves', 'showCoordinates', 'animateMoves', 'celebrationEffects', 'autoQueen'] as const

export const BOARD_THEMES: Record<BoardTheme, { label: string; light: string; dark: string }> = {
  ember: { label: 'Ember', light: '#ecd9b8', dark: '#b8692f' },
  steel: { label: 'Steel', light: '#ced2d9', dark: '#737d8c' },
  walnut: { label: 'Walnut', light: '#e8d3b0', dark: '#a8744c' },
  moss: { label: 'Moss', light: '#dfe5d2', dark: '#738e66' },
  harbor: { label: 'Harbor', light: '#dbe5ec', dark: '#6b8ba6' },
  contrast: { label: 'High contrast', light: '#f7f7f7', dark: '#666666' },
}

export const PIECE_SETS: Record<PieceSet, string> = { foundry: 'Foundry', classic: 'Classic', letters: 'Letters' }

export function defaultSettings(): Settings {
  const device = deviceProfile()
  return {
    theme: 'dark',
    board: 'ember',
    pieces: 'foundry',
    showLegalMoves: true,
    showCoordinates: true,
    animateMoves: true,
    celebrationEffects: true,
    autoQueen: false,
    engineOn: true,
    engineDepth: device.depth,
    engineSeconds: 0,
    engineLines: 3,
    engineHash: device.hash,
    reviewDepth: device.lowPower ? 'quick' : 'standard',
  }
}

const STORAGE_KEY = 'foundychess:settings'

/** Merges untrusted stored values into defaults, dropping anything out of range. */
export function sanitizeSettings(raw: unknown, base: Settings = defaultSettings()): Settings {
  if (!raw || typeof raw !== 'object') return base
  const value = raw as Record<string, unknown>
  const pick = <T extends string>(key: string, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value[key] as T) ? (value[key] as T) : fallback
  const flag = (key: string, fallback: boolean) => (typeof value[key] === 'boolean' ? (value[key] as boolean) : fallback)
  const number = (key: string, min: number, max: number, fallback: number) =>
    typeof value[key] === 'number' && Number.isFinite(value[key]) ? clamp(Math.round(value[key] as number), min, max) : fallback
  return {
    theme: pick('theme', ['dark', 'light', 'system'], base.theme),
    board: pick('board', Object.keys(BOARD_THEMES) as BoardTheme[], base.board),
    pieces: pick('pieces', Object.keys(PIECE_SETS) as PieceSet[], base.pieces),
    showLegalMoves: flag('showLegalMoves', base.showLegalMoves),
    showCoordinates: flag('showCoordinates', base.showCoordinates),
    animateMoves: flag('animateMoves', base.animateMoves),
    celebrationEffects: flag('celebrationEffects', base.celebrationEffects),
    autoQueen: flag('autoQueen', base.autoQueen),
    engineOn: flag('engineOn', base.engineOn),
    engineDepth: number('engineDepth', 6, 30, base.engineDepth),
    engineSeconds: number('engineSeconds', 0, 120, base.engineSeconds),
    engineLines: number('engineLines', 1, 5, base.engineLines),
    engineHash: number('engineHash', 8, 128, base.engineHash),
    reviewDepth: pick('reviewDepth', ['quick', 'standard', 'deep'], base.reviewDepth),
  }
}

export function loadSettings(): Settings {
  try {
    return sanitizeSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'))
  } catch {
    return defaultSettings()
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Private browsing can refuse storage. Settings then last for this visit only.
  }
}
