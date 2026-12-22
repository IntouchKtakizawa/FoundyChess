import { configure, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AccountProvider } from '@/contexts/AccountContext'
import { SettingsProvider } from '@/contexts/SettingsContext'
import OverviewPage from '@/pages/OverviewPage'
import TrainingPage from '@/pages/TrainingPage'
import type { Store } from '@/services/store'
import type { ReviewedMove } from '@/types'
import { freshStore, reviewedMove, storedGame, storedReview } from '../helpers'

// Reading the test database can take longer than the default second on a busy machine.
configure({ asyncUtilTimeout: 5000 })

const open = (store: Store, path: string, page = <TrainingPage />) =>
  render(
    <AccountProvider loader={null} guest={store}>
      <SettingsProvider>
        <MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>
      </SettingsProvider>
    </AccountProvider>,
  )

async function seeded() {
  const store = freshStore('training')
  const moves = (index: number): ReviewedMove[] => [
    reviewedMove({ offered: index < 3 ? 3 : 0, loss: 0.2 }),
    reviewedMove({ ply: 3, classification: 'blunder', loss: 0.3, fenBefore: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 40', bestUci: 'e2e4' }),
  ]
  for (let index = 0; index < 5; index += 1) {
    await store.put('games', storedGame({ id: `g${index}`, playedAt: 1000 + index, black: `Rival ${index}` }))
    await store.put('reviews', storedReview({ id: `g${index}`, gameId: `g${index}`, moves: moves(index) }))
  }
  await store.put('games', storedGame({ id: 'open', playedAt: 2000, black: 'Not yet' }))
  return store
}

describe('training hub', () => {
  it('leads with the ranked plan and links into the filtered set', async () => {
    open(await seeded(), '/training')
    const plan = await screen.findByTestId('training-plan')
    expect(plan).toHaveTextContent('You leave material to be taken')
    expect(plan).toHaveTextContent('3 positions in 3 of 5 reviewed games')
    expect(plan).toHaveTextContent('estimate')
    expect(within(plan).getAllByRole('link', { name: 'Redo these positions' })[0]).toHaveAttribute('href', '/training?section=mistakes&kind=material')
    expect(screen.getByTestId('training-sections')).toHaveTextContent('0 due, 10 new')
  })

  it('says what is missing instead of giving general advice', async () => {
    open(freshStore('empty'), '/training')
    const plan = await screen.findByTestId('training-plan')
    expect(plan).toHaveTextContent('No recommendation yet')
    expect(plan).toHaveTextContent('Review 5 more games')
    expect(within(plan).queryByText('Redo these positions')).toBeNull()
  })
})

describe('mistake review', () => {
  it('opens the asked set, and changes with the filters', async () => {
    open(await seeded(), '/training?section=mistakes&kind=material')
    expect(await screen.findByText('Mistake 1 of 3')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Kind of mistake'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Phase'), { target: { value: 'endgame' } })
    expect(screen.getByText('Mistake 1 of 5')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Kind of mistake'), { target: { value: 'allowed-mate' } })
    expect(screen.getByText('No mistake matches these filters')).toBeInTheDocument()
  })

  it('starts with the position a link points at', async () => {
    open(await seeded(), '/training?section=mistakes&at=g1:3')
    expect(await screen.findByText('Mistake 1 of 10')).toBeInTheDocument()
    expect(screen.getByText(/Anna against Rival 1/)).toBeInTheDocument()
  })

  it('holds back solved positions until they are due', async () => {
    const store = await seeded()
    for (const id of ['g0:1', 'g1:1', 'g2:1']) await store.put('sessions', { id, updatedAt: Date.now(), kind: 'mistake', refId: id, success: true, at: Date.now() })
    open(store, '/training?section=mistakes&kind=material')
    expect(await screen.findByText('Nothing due in this set')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Practise early' }))
    expect(screen.getByText('Mistake 1 of 3')).toBeInTheDocument()
  })
})

describe('home for a returning player', () => {
  it('names the costliest move, the next step and what is not analysed', async () => {
    open(await seeded(), '/', <OverviewPage />)
    const rows = within(await screen.findByTestId('recent-games')).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Not analysed')
    expect(rows[1]).toHaveTextContent('40. f3 blunder, −30%')
    expect(screen.getByTestId('next-step')).toHaveTextContent(/points per reviewed game/)
    expect(screen.getByTestId('not-analysed')).toHaveTextContent('1 game')
  })
})
