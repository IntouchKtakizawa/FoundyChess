import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { OpeningDrill } from '@/components/training/OpeningDrill'
import { AccountProvider } from '@/contexts/AccountContext'
import { SettingsProvider } from '@/contexts/SettingsContext'
import { reviewGame } from '@/features/analysis/review'
import { parsePgn, parsePgnBatch, splitPgn } from '@/features/chess/pgn'
import { playMove, START_FEN } from '@/features/chess/position'
import { mainline } from '@/features/chess/tree'
import type { EngineTransport, SearchResult } from '@/features/engine/client'
import { EngineService } from '@/features/engine/service'
import { createLine } from '@/features/openings/repertoire'
import { freshStore } from '../helpers'

describe('null moves', () => {
  it('cannot be played', () => {
    expect(playMove(START_FEN, '--')).toBeNull()
    expect(() => parsePgn('1. e4 -- 2. d4 *')).toThrow('not legal')
  })

  it('end an annotated variation but not the import', () => {
    const tree = parsePgn('1. e4 e5 (1... -- 2. d4 (2. c4 Nf6) 2... d5) 2. Nf3 Nc6 *')
    expect(mainline(tree).slice(1).map((node) => node.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
    expect(Object.keys(tree.nodes)).toHaveLength(5)
  })
})

describe('PGN files', () => {
  it('keep games apart when a line comment holds a brace', () => {
    const file = '[White "A"]\n\n1. e4 ; a { brace\ne5 1-0\n\n[White "B"]\n\n1. d4 d5 0-1'
    expect(splitPgn(file)).toHaveLength(2)
    expect(parsePgnBatch(file)).toMatchObject({ errors: [] })
  })
})

describe('reviews', () => {
  it('go on after a repetition that nobody claimed', async () => {
    const moves = mainline(parsePgn('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 5. e4 e5 *')).slice(1)
    const search = vi.fn(async (): Promise<SearchResult> => {
      const line = (rank: number, uci: string) => ({ rank, depth: 10, score: { kind: 'cp' as const, cp: -500 }, pv: [uci] })
      return { lines: [line(1, 'a2a3'), line(2, 'h2h3')], depth: 10, nodes: 1, nps: 1, bestMove: 'a2a3', settledDepth: 1 } as SearchResult
    })
    const review = await reviewGame({ gameId: 'g', startFen: START_FEN, moves, preset: 'quick', search, engineName: () => 'fake' })
    expect(search).toHaveBeenCalledTimes(moves.length + 1)
    expect(review.moves.map((move) => move.loss)).toEqual(moves.map(() => 0))
  })
})

describe('engine memory', () => {
  it('is released after a cancelled search', async () => {
    let transport!: EngineTransport
    const terminate = vi.fn()
    const service = new EngineService(() => {
      transport = {
        onmessage: null,
        onerror: null,
        terminate,
        postMessage(command: string) {
          const reply = (data: string) => setTimeout(() => transport.onmessage?.({ data } as MessageEvent), 5)
          if (command === 'uci') reply('uciok')
          if (command === 'isready') reply('readyok')
          if (command === 'stop') reply('bestmove e2e4')
        },
      } as EngineTransport
      return transport
    }, 30)
    const controller = new AbortController()
    const search = service.search({ fen: START_FEN, depth: 20 }, undefined, controller.signal)
    await new Promise((resolve) => setTimeout(resolve, 40))
    controller.abort()
    await expect(search).rejects.toThrow()
    expect(terminate).not.toHaveBeenCalled()
    await waitFor(() => expect(terminate).toHaveBeenCalledTimes(1))
    expect(service.phase).toBe('off')
  })
})

describe('opening drill', () => {
  it('does not cancel a failure when the line is repeated', async () => {
    const user = userEvent.setup()
    const store = freshStore()
    await store.put('repertoire', { ...createLine('w', 'Test', ['e4'], undefined, 1), box: 4, dueAt: 1 } as never)
    render(
      <AccountProvider loader={null} guest={store}>
        <SettingsProvider>
          <MemoryRouter>
            <OpeningDrill />
          </MemoryRouter>
        </SettingsProvider>
      </AccountProvider>,
    )
    const box = async () => (await store.load('repertoire'))[0]!.box
    const play = async (move: string) => {
      const input = screen.getByLabelText('Type a move')
      await user.clear(input)
      await user.type(input, `${move}{Enter}`)
    }
    await user.click(await screen.findByRole('button', { name: 'Start drill' }))
    await play('d4')
    await play('e4')
    await waitFor(async () => expect(await box()).toBe(0))
    await user.click(screen.getByRole('button', { name: 'Again' }))
    await play('e4')
    await waitFor(async () => expect(await box()).toBe(1))
    // Not due any more, so more repetitions do not push it away.
    await user.click(screen.getByRole('button', { name: 'Again' }))
    await play('e4')
    await screen.findByText(/was not due yet/)
    expect(await box()).toBe(1)
  })
})
