import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { readQuickInput } from '@/components/home/quickInput'
import { AccountProvider } from '@/contexts/AccountContext'
import { SettingsProvider } from '@/contexts/SettingsContext'
import { START_FEN } from '@/features/chess/position'
import { describeSources, ratingHistories, ratingSeries, recentAnalyses, sourceSplit } from '@/features/stats/reports'
import OverviewPage from '@/pages/OverviewPage'
import type { Store } from '@/services/store'
import { attempt, freshStore, storedGame, storedReview } from '../helpers'

const PGN = '[White "Anna"]\n[Black "Ben"]\n\n1. e4 e5 2. Nf3 Nc6 1-0'

describe('rating histories', () => {
  const games = [
    storedGame({ id: 'l1', source: 'lichess', playedAt: 1, whiteRating: 1900 }),
    storedGame({ id: 'c1', source: 'chesscom', playedAt: 2, whiteRating: 1200 }),
    storedGame({ id: 'l2', source: 'lichess', playedAt: 3, whiteRating: 1910 }),
    storedGame({ id: 'p1', source: 'pgn', playedAt: 4, whiteRating: 2800 }),
  ]

  it('never joins two sites into one line, and leaves PGN ratings out', () => {
    expect(ratingHistories(games).map((row) => [row.source, row.points.map((point) => point.rating)])).toEqual([
      ['lichess', [1900, 1910]],
      ['chesscom', [1200]],
    ])
  })

  it('names the site of the series it picks', () => {
    expect(ratingSeries(games, 'blitz')).toMatchObject({ source: 'lichess', speed: 'blitz' })
    expect(ratingSeries(games, 'rapid')).toEqual({ speed: 'rapid', points: [] })
  })
})

describe('sources', () => {
  it('keeps imported games apart from games played here', () => {
    const games = [storedGame(), storedGame({ source: 'pgn' }), storedGame({ source: 'local' }), storedGame({ source: 'computer' })]
    expect(sourceSplit(games)).toEqual({ lichess: 1, chesscom: 0, pgn: 1, here: 2 })
    expect(describeSources(games)).toBe('1 from Lichess, 1 from PGN, 2 played here')
  })
})

describe('recent analyses', () => {
  it('orders by when a game was analysed, not played, with the newest analysis of each', () => {
    const games = [storedGame({ id: 'new', playedAt: 900 }), storedGame({ id: 'old', playedAt: 100 })]
    const list = recentAnalyses(games, [
      storedReview({ id: 'a', gameId: 'new', updatedAt: 10 }),
      storedReview({ id: 'b', gameId: 'old', updatedAt: 20, depth: 18 }),
      storedReview({ id: 'c', gameId: 'old', updatedAt: 30, depth: 9 }),
      storedReview({ id: 'd', gameId: 'deleted game', updatedAt: 40 }),
    ])
    expect(list.map((item) => [item.game.id, item.review.id])).toEqual([
      ['old', 'c'],
      ['new', 'a'],
    ])
  })
})

describe('quick analysis input', () => {
  it('reads a FEN and a single PGN game', () => {
    expect(readQuickInput(`  ${START_FEN}  `)).toEqual({ kind: 'fen', fen: START_FEN })
    expect(readQuickInput(PGN).kind).toBe('pgn')
    expect(readQuickInput('1. d4 d5').kind).toBe('pgn')
  })

  it('refuses a broken FEN, several games and text that is not chess', () => {
    for (const text of ['', 'rnbqkbnr/pppppppp/8/8/8 w', '8/8/8/8/8/8/8/8 w - - 0 1', `${PGN}\n\n${PGN}`, 'hello there', '1. e4 e4']) {
      expect(readQuickInput(text), text).toMatchObject({ kind: 'error' })
    }
  })
})

function Where() {
  const location = useLocation()
  return <p data-testid="where">{location.pathname + location.search}</p>
}

function open(store: Store) {
  render(
    <AccountProvider loader={null} guest={store}>
      <SettingsProvider>
        <MemoryRouter>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </SettingsProvider>
    </AccountProvider>,
  )
}

describe('home', () => {
  it('shows a new visitor actions and no numbers', async () => {
    open(freshStore())
    expect(await screen.findByRole('heading', { level: 1, name: 'Find out where your games are decided' })).toBeInTheDocument()
    expect(screen.getByLabelText('Paste a FEN or PGN')).toBeInTheDocument()
    expect(screen.queryByTestId('performance')).toBeNull()
    expect(screen.queryByTestId('saved-analyses')).toBeNull()
  })

  it('counts stored games, labels where they came from, and lists analyses', async () => {
    const store = freshStore()
    await store.put('games', storedGame({ id: 'a', whiteRating: 1500 }), storedGame({ id: 'b', source: 'computer', black: 'Stockfish', result: '0-1' }))
    await store.put('reviews', storedReview({ gameId: 'a', whiteAccuracy: 91.2 }))
    open(store)
    const summary = await screen.findByTestId('performance')
    expect(summary).toHaveTextContent('50%')
    expect(summary).toHaveTextContent('91.2')
    expect(summary).toHaveTextContent('1 from Lichess, 1 played here')
    expect(within(screen.getByTestId('saved-analyses')).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByTestId('saved-analyses')).toHaveTextContent('vs Ben')
    expect(within(screen.getByTestId('recent-games')).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByTestId('ratings')).toHaveTextContent('Lichess blitz, imported, 1 game')
  })

  it('shows unavailable instead of invented numbers', async () => {
    const store = freshStore()
    await store.put('games', storedGame({ source: 'pgn', userSide: null }))
    open(store)
    const summary = await screen.findByTestId('performance')
    expect(summary).toHaveTextContent('–')
    expect(summary).toHaveTextContent('1 game is left out')
    expect(screen.getByRole('link', { name: 'Choose your side in the latest' })).toHaveAttribute('href', '/analysis?game=g1')
    expect(screen.queryByTestId('ratings')).toBeNull()
    expect(screen.getByText(/Ratings come only from games imported/)).toBeInTheDocument()
  })

  it('counts a puzzle solved twice as one puzzle', async () => {
    const store = freshStore()
    await store.put('attempts', attempt({ puzzleId: 'same' }), attempt({ puzzleId: 'same', rated: false }))
    open(store)
    expect(await screen.findByTestId('performance')).toHaveTextContent('1 puzzle solved here')
  })

  it('opens a pasted FEN on the board', async () => {
    const user = userEvent.setup()
    open(freshStore())
    await user.type(await screen.findByLabelText('Paste a FEN or PGN'), `${START_FEN}{Enter}`)
    expect(screen.getByTestId('where')).toHaveTextContent(`/analysis?fen=${encodeURIComponent(START_FEN)}`)
  })

  it('saves a pasted game once and opens it, also when pasted again', async () => {
    const store = freshStore()
    const user = userEvent.setup()
    const paste = async () => {
      open(store)
      await user.click(await screen.findByLabelText('Paste a FEN or PGN'))
      await user.paste(PGN)
      await user.click(screen.getByRole('button', { name: 'Analyse' }))
      return (await screen.findByTestId('where')).textContent
    }
    const first = await paste()
    document.body.innerHTML = ''
    const second = await paste()
    expect(first).toMatch(/^\/analysis\?game=pgn-/)
    expect(second).toBe(first)
    expect(await store.load('games')).toHaveLength(1)
  })

  it('says why text cannot be opened', async () => {
    const user = userEvent.setup()
    open(freshStore())
    await user.type(await screen.findByLabelText('Paste a FEN or PGN'), 'hello{Enter}')
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })
})
