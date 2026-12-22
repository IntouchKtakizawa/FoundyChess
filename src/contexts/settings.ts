import { deviceProfile } from '@/features/engine/device'
import type { ReviewDepth } from '@/types'
import { clamp } from '@/utils'

export type ThemeChoice = 'dark' | 'light' | 'system'
export type BoardTheme = 'green' | 'walnut' | 'blue' | 'slate' | 'midnight' | 'sandstone' | 'foundy' | 'contrast'
export type PieceSet = 'staunton' | 'minimal' | 'tournament' | 'wooden' | 'signature' | 'contrast' | 'letters'
export type AnimationSpeed = 'fast' | 'normal' | 'slow'

export interface Settings {
  theme: ThemeChoice
  board: BoardTheme
  pieces: PieceSet
  showLegalMoves: boolean
  showCoordinates: boolean
  animateMoves: boolean
  animationSpeed: AnimationSpeed
  soundEffects: boolean
  /** Turns motion off even when the operating system does not ask for it. */
  reduceMotion: boolean
  /** Draw the engine's preferred move as an arrow on the analysis board. */
  showBestMove: boolean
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
export const SYNCED_SETTINGS = ['theme', 'board', 'pieces', 'showLegalMoves', 'showCoordinates', 'animateMoves', 'animationSpeed', 'soundEffects', 'reduceMotion', 'showBestMove', 'celebrationEffects', 'autoQueen'] as const

export const BOARD_THEMES: Record<BoardTheme, { label: string; light: string; dark: string }> = {
  green: { label: 'Classic Green', light: '#ebe9d0', dark: '#6f9256' },
  walnut: { label: 'Walnut', light: '#e6cfa8', dark: '#9a6a43' },
  blue: { label: 'Tournament Blue', light: '#dce4ec', dark: '#5b7fa3' },
  slate: { label: 'Slate', light: '#cfd3da', dark: '#6d7889' },
  midnight: { label: 'Midnight', light: '#a9b4cb', dark: '#54627f' },
  sandstone: { label: 'Sandstone', light: '#efe0c4', dark: '#bd9769' },
  foundy: { label: 'Foundy Signature', light: '#ecd9b8', dark: '#b8692f' },
  contrast: { label: 'High contrast', light: '#f7f7f7', dark: '#666666' },
}

export const PIECE_SETS: Record<PieceSet, string> = {
  staunton: 'Classic Staunton',
  minimal: 'Modern Minimal',
  tournament: 'Tournament',
  wooden: 'Wooden',
  signature: 'Foundy Signature',
  contrast: 'High Contrast',
  letters: 'Letters',
}

/** Length of one piece movement in milliseconds, before motion preferences are applied. */
export const ANIMATION_MS: Record<AnimationSpeed, number> = { fast: 120, normal: 220, slow: 380 }

/** Names stored by earlier versions, mapped to their closest replacement. */
const RENAMED_BOARDS: Record<string, BoardTheme> = { ember: 'green', moss: 'green', harbor: 'blue', steel: 'slate' }
const RENAMED_PIECES: Record<string, PieceSet> = { foundry: 'staunton', classic: 'staunton' }

export function defaultSettings(): Settings {
  const device = deviceProfile()
  return {
    theme: 'dark',
    board: 'green',
    pieces: 'staunton',
    showLegalMoves: true,
    showCoordinates: true,
    animateMoves: true,
    animationSpeed: 'normal',
    soundEffects: true,
    reduceMotion: false,
    showBestMove: true,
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

/** Applies settings from another device. Only synced keys are taken, so engine limits stay local. */
export function mergeSynced(current: Settings, value: object): Settings {
  const incoming = Object.fromEntries(Object.entries(value).filter(([key]) => (SYNCED_SETTINGS as readonly string[]).includes(key)))
  return sanitizeSettings({ ...current, ...incoming }, current)
}

const STORAGE_KEY = 'foundychess:settings'

/** Merges untrusted stored values into defaults, dropping anything out of range. */
export function sanitizeSettings(raw: unknown, base: Settings = defaultSettings()): Settings {
  if (!raw || typeof raw !== 'object') return base
  const value = { ...(raw as Record<string, unknown>) }
  if (typeof value.board === 'string') value.board = RENAMED_BOARDS[value.board] ?? value.board
  if (typeof value.pieces === 'string') value.pieces = RENAMED_PIECES[value.pieces] ?? value.pieces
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
    animationSpeed: pick('animationSpeed', ['fast', 'normal', 'slow'], base.animationSpeed),
    soundEffects: flag('soundEffects', base.soundEffects),
    reduceMotion: flag('reduceMotion', base.reduceMotion),
    showBestMove: flag('showBestMove', base.showBestMove),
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
