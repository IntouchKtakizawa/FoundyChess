import { describe, expect, it } from 'vitest'
import { BOARD_THEMES, PIECE_SETS, defaultSettings, sanitizeSettings, mergeSynced, type BoardTheme, type PieceSet } from '@/contexts/settings'
import { PIECES, pieceUrl } from '@/components/board/pieces'

describe('settings saved by earlier versions', () => {
  it('moves the old piece sets to Classic Staunton', () => {
    expect(sanitizeSettings({ pieces: 'foundry' }).pieces).toBe('staunton')
    expect(sanitizeSettings({ pieces: 'classic' }).pieces).toBe('staunton')
    expect(sanitizeSettings({ pieces: 'letters' }).pieces).toBe('letters')
  })

  it('maps renamed boards and keeps the others', () => {
    expect(sanitizeSettings({ board: 'ember' }).board).toBe('green')
    expect(sanitizeSettings({ board: 'steel' }).board).toBe('slate')
    expect(sanitizeSettings({ board: 'harbor' }).board).toBe('blue')
    expect(sanitizeSettings({ board: 'walnut' }).board).toBe('walnut')
    expect(sanitizeSettings({ board: 'contrast' }).board).toBe('contrast')
  })

  it('fills new settings with defaults and rejects unknown values', () => {
    const next = sanitizeSettings({ animationSpeed: 'warp', soundEffects: 'yes' })
    expect(next.animationSpeed).toBe(defaultSettings().animationSpeed)
    expect(next.soundEffects).toBe(true)
  })
})

describe('piece sets', () => {
  it('has all twelve pieces in every set', () => {
    for (const set of Object.keys(PIECE_SETS) as PieceSet[]) expect(Object.keys(PIECES[set])).toHaveLength(12)
    expect(pieceUrl('signature', 'wN')).toBeTruthy()
  })

  it('offers the eight board themes', () => {
    const boards: BoardTheme[] = ['green', 'walnut', 'blue', 'slate', 'midnight', 'sandstone', 'foundy', 'contrast']
    expect(Object.keys(BOARD_THEMES)).toEqual(boards)
  })
})

describe('settings from another device', () => {
  it('never replaces the engine limits of this one', () => {
    const local = { ...defaultSettings(), engineDepth: 12, engineHash: 16 }
    const next = mergeSynced(local, { board: 'walnut', engineDepth: 30, engineHash: 128 })
    expect([next.board, next.engineDepth, next.engineHash]).toEqual(['walnut', 12, 16])
  })
})
