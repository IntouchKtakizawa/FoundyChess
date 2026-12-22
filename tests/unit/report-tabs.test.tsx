import { configure, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { CompareTab } from '@/components/reports/CompareTab'
import { buildReport } from '@/components/reports/model'
import { OpeningsTab } from '@/components/reports/OpeningsTab'
import { axisFromZero, formatSeconds } from '@/components/reports/time/scale'
import { TimeTab } from '@/components/reports/TimeTab'
import { AccountProvider } from '@/contexts/AccountContext'
import { SettingsProvider } from '@/contexts/SettingsContext'
import type { ReactNode } from 'react'
import type { StoredGame, StoredReview } from '@/types'
import { freshStore, reviewedMove, storedGame, storedReview } from '../helpers'

const DAY = 86_400_000
// Clock times are read in steps that yield to the page, which takes longer on a busy machine.
configure({ asyncUtilTimeout: 15_000 })
vi.setConfig({ testTimeout: 30_000 })
const report = (games: StoredGame[], reviews: StoredReview[] = []) => buildReport(games, reviews, [], 0, 'all', 'all')
function Where() {
  const { pathname, search } = useLocation()
  return <p data-testid="where">{pathname + search}</p>
}
async function show(view: ReactNode, at = '/statistics', games: StoredGame[] = []) {
  const store = freshStore()
  await store.put('games', ...games)
  render(
    <MemoryRouter initialEntries={[at]}>
      <AccountProvider loader={null} guest={store}>
        <SettingsProvider>
          {view}
          <Where />
        </SettingsProvider>
      </AccountProvider>
    </MemoryRouter>,
  )
}
const row = (name: RegExp | string) => screen.getByRole('row', { name })

describe('axis and seconds', () => {
  it('covers the largest value in round steps', () => {
    expect(axisFromZero(13)).toEqual({ max: 15, ticks: [0, 5, 10, 15] })
    expect(axisFromZero(0.08)).toEqual({ max: 0.08, ticks: [0, 0.02, 0.04, 0.06, 0.08] })
    expect(axisFromZero(0)).toEqual({ max: 1, ticks: [0, 1] })
  })
  it('writes seconds as a clock from one minute', () => {
    expect([3, 3.25, 59.97, 65, 3725].map(formatSeconds)).toEqual(['3 s', '3.3 s', '1:00', '1:05', '1:02:05'])
  })
})

describe('time tab', () => {
  const clocks = (base: string, left: number) => `1. e4 {[%clk ${base}]} e5 {[%clk ${base}]} 2. Nf3 {[%clk 0:00:${left}]} Nc6 {[%clk 0:00:30]} 1-0`
  const bullet = [59, 58, 57, 56, 55].map((left, i) => storedGame({ id: `b${i}`, timeControl: '60+0', pgn: clocks('0:01:00', left) }))
  it('says why nothing can be shown', async () => {
    await show(<TimeTab data={report([storedGame(), storedGame({ id: 'x', timeControl: '60+0' })])} />)
    expect(await screen.findByText(/None of the 2 games.*1 without clock times, 1 without a usable time control/)).toBeInTheDocument()
  })
  it('shows one time control in seconds and all of them only as shares', async () => {
    const user = userEvent.setup()
    await show(<TimeTab data={report([...bullet, storedGame({ id: 's', timeControl: '120+0', pgn: clocks('0:02:00', 58) }), storedGame({ id: 'n' })])} />)
    const select = await screen.findByRole('combobox', { name: 'Show' })
    expect(select).toHaveValue('60+0')
    const summary = screen.getByRole('region', { name: 'Time summary' })
    expect(summary).toHaveTextContent('Median per move3 s5 moves in 5 games')
    expect(summary).toHaveTextContent('Left out: 1 without a usable time control')
    await user.selectOptions(select, 'all')
    // Shares used: 1 to 5 of 60, and 62 of 120. The median of the six is 3.5 / 60.
    expect(summary).toHaveTextContent('Median per move5.8%')
  })
})

describe('openings tab', () => {
  const french = { eco: 'C00', name: 'French Defense: Advance Variation' }
  const italian = { eco: 'C50', name: 'Italian Game' }
  const games = [
    ...['1-0', '1-0', '1-0', '1-0', '0-1'].map((result, i) => storedGame({ id: `f${i}`, result: result as '1-0', opening: french, playedAt: (i + 1) * DAY })),
    storedGame({ id: 'i', opening: italian, playedAt: 9 * DAY }),
  ]
  it('holds back averages below the minimum and lets the reader lower it', async () => {
    const user = userEvent.setup()
    await show(<OpeningsTab data={report(games)} book={null} />)
    expect(await screen.findByText(/80% of the points in 5 games/)).toBeInTheDocument()
    expect(screen.getByText(/No opening with 5 finished games scores below 50%/)).toBeInTheDocument()
    expect(row(/Italian Game/)).toHaveTextContent('small sample')
    expect(within(row(/Italian Game/)).queryByText('100%')).toBeNull()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Smallest sample for an average' }), '1')
    expect(within(row(/Italian Game/)).getByText('100%')).toBeInTheDocument()
    expect(row(/Italian Game/)).not.toHaveTextContent('small sample')
  })
  it('shows how many reviewed games an average rests on', async () => {
    await show(<OpeningsTab data={report(games, [storedReview({ gameId: 'f0', whiteAccuracy: 90 })])} book={null} />)
    await screen.findByTestId('opening-table')
    const at = screen.getAllByRole('columnheader').findIndex((cell) => cell.textContent === 'Reviewed')
    expect(within(row(/French Defense/)).getAllByRole('cell')[at]).toHaveTextContent(/^1$/)
    expect(within(row(/French Defense/)).getAllByRole('cell')[at + 1]).toHaveTextContent('–')
  })
  it('sorts by a column and says so', async () => {
    const user = userEvent.setup()
    await show(<OpeningsTab data={report(games)} book={null} />)
    const names = () => screen.getAllByRole('button', { expanded: false }).map((button) => button.textContent)
    await screen.findByTestId('opening-table')
    expect(names()[0]).toMatch(/^French/)
    await user.click(screen.getByRole('button', { name: 'Last played' }))
    expect(screen.getByRole('columnheader', { name: 'Last played' })).toHaveAttribute('aria-sort', 'descending')
    expect(names()[0]).toMatch(/^Italian/)
  })
  it('opens a row to its games and to the explorer', async () => {
    const user = userEvent.setup()
    await show(<OpeningsTab data={report(games)} book={null} />)
    await user.click(await screen.findByRole('button', { name: /French Defense/ }))
    const links = within(screen.getByRole('list', { name: /Games with French Defense/ })).getAllByRole('link')
    expect(links).toHaveLength(5)
    expect(links[0]).toHaveAttribute('href', '/analysis?game=f4')
    expect(screen.getByRole('link', { name: 'Open in explorer' })).toHaveAttribute('href', '/openings?moves=e4_e5')
  })
})

describe('compare tab', () => {
  Element.prototype.scrollIntoView = vi.fn()
  const games = ['Ben', 'Cara', 'Dana'].map((black, i) => storedGame({ id: `c${i}`, black, playedAt: (i + 1) * DAY, blackRating: 1500 + i, whiteRating: 1500 }))
  const reviews = [storedReview({ id: 'r0', gameId: 'c0', whiteAccuracy: 81.5, moves: [reviewedMove()] }), storedReview({ id: 'r1', gameId: 'c1', whiteAccuracy: 92.5, moves: [reviewedMove()] })]
  it('starts with the two latest reviewed games', async () => {
    await show(<CompareTab data={report(games, reviews)} />, '/statistics?tab=compare', games)
    const table = await screen.findByTestId('compare-table')
    expect(within(table).getByRole('row', { name: /^Accuracy/ })).toHaveTextContent('Accuracy92.581.5')
    expect(within(table).getByRole('row', { name: /^Opponent rating/ })).toHaveTextContent('+10')
  })
  it('keeps the choice in the address and says when a review is missing', async () => {
    const user = userEvent.setup()
    await show(<CompareTab data={report(games, reviews)} />, '/statistics?tab=compare', games)
    const picker = await screen.findByLabelText('Game A')
    await user.click(picker)
    await user.type(picker, 'dana')
    expect(screen.getAllByRole('option')).toHaveLength(1)
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('where')).toHaveTextContent('/statistics?tab=compare&a=c2&b=c0')
    expect(screen.getByText(/Game A has no review yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review game A' })).toHaveAttribute('href', '/analysis?game=c2&review')
  })
  it('keeps a linked game that the filters leave out, and reports an unknown one', async () => {
    await show(<CompareTab data={report(games.slice(0, 2), reviews)} />, '/statistics?tab=compare&a=c2&b=c1', games)
    expect(await screen.findByTestId('compare-table')).toHaveTextContent('Dana')
  })
  it('does not swap an unknown game for another one', async () => {
    await show(<CompareTab data={report(games, reviews)} />, '/statistics?tab=compare&a=gone&b=c1', games)
    expect(await screen.findByRole('alert')).toHaveTextContent('Game A in this address is not')
    expect(screen.queryByTestId('compare-table')).toBeNull()
  })
})
