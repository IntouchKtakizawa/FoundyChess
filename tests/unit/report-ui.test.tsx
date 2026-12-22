import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'
import { BarChart } from '@/components/reports/BarChart'
import { FilterBar } from '@/components/reports/FilterBar'
import { buildReport } from '@/components/reports/model'
import { OpponentsTab } from '@/components/reports/OpponentsTab'
import { AccuracyCard } from '@/components/reports/ProgressCards'
import { SplitsCard } from '@/components/reports/Splits'
import { ProgressTab } from '@/components/reports/ProgressTab'
import { TrendChart } from '@/components/reports/TrendChart'
import { NO_FILTER } from '@/features/stats/filters'
import { storedGame, storedReview } from '../helpers'

it('changes one filter at a time and resets all of them in one step', async () => {
  const change = vi.fn()
  const user = userEvent.setup()
  render(<FilterBar filter={{ ...NO_FILTER, period: 90, side: 'w' }} count={12} total={72} knowsRated={false} onChange={change} />)
  expect(screen.getByTestId('filter-count')).toHaveTextContent('12 of 72 games')
  expect(screen.queryByRole('checkbox')).toBeNull()
  await user.selectOptions(screen.getByLabelText('Time control'), 'blitz')
  expect(change).toHaveBeenLastCalledWith({ ...NO_FILTER, period: 90, side: 'w', speed: 'blitz' })
  await user.click(screen.getByRole('button', { name: 'Reset' }))
  expect(change).toHaveBeenCalledTimes(2)
  expect(change).toHaveBeenLastCalledWith(NO_FILTER)
})

it('says when a custom range runs backwards', () => {
  render(<FilterBar filter={{ ...NO_FILTER, period: 'custom', from: '2026-05-02', to: '2026-05-01' }} count={0} total={3} knowsRated onChange={() => {}} />)
  expect(screen.getByRole('alert')).toHaveTextContent('after the end date')
  expect(screen.getByLabelText('Known rated only')).toBeInTheDocument()
})

it('reads bars from the keyboard and marks one without enough data', () => {
  const bars = [
    { key: 'a', title: 'May', tick: 'May', values: [1, 2], note: '100 moves' },
    { key: 'b', title: 'June', tick: 'Jun', values: null, note: 'Too few moves: 8' },
  ]
  const parts = [{ key: 'x', label: 'Blunders', color: 'red' }, { key: 'y', label: 'Mistakes', color: 'blue' }]
  render(<BarChart bars={bars} parts={parts} label="Errors" valueName="errors" table={<table />} />)
  const chart = screen.getByRole('group')
  fireEvent.keyDown(chart, { key: 'End' })
  expect(chart).toHaveTextContent('June: not shown. Too few moves: 8')
  fireEvent.keyDown(chart, { key: 'ArrowLeft' })
  expect(chart).toHaveTextContent('May: Blunders 1, Mistakes 2. 100 moves')
})

it('places points by date when every point has one', () => {
  const day = (n: number) => new Date(2026, 0, n).getTime()
  const points = [1, 2, 31].map((n) => ({ title: `Day ${n}`, tick: String(n), value: n, at: day(n) }))
  const { container } = render(<TrendChart points={points} label="Trend" valueName="rating" table={<table />} />)
  const xs = [...container.querySelector('path')!.getAttribute('d')!.matchAll(/[ML]([\d.]+)/g)].map((match) => Number(match[1]))
  expect((xs[1]! - xs[0]!) / (xs[2]! - xs[0]!)).toBeCloseTo(1 / 30, 2)
})

it('explains what is missing instead of showing numbers from nothing', () => {
  const games = [storedGame({ result: '*' }), storedGame({ id: 'n', userSide: null }), storedGame({ id: 'p', source: 'pgn', playedAt: 0 })]
  const data = buildReport(games, [], [])
  expect(data.total).toBe(2)
  const { container } = render(
    <MemoryRouter>
      <OpponentsTab data={data} />
      <ProgressTab games={games} data={data} filter={NO_FILTER} now={Date.now()} onFilter={() => {}} onOpen={() => {}} />
    </MemoryRouter>,
  )
  expect(screen.getByText(/Needs 10 finished games in which both ratings are known; this selection has 0/)).toBeVisible()
  expect(container.textContent).not.toMatch(/NaN|Infinity|undefined|1970/)
})

it('keeps undated games out of the rolling mean', () => {
  const at = (day: number) => new Date(2026, 0, day).getTime()
  const games = [storedGame({ id: 'u', playedAt: 0 }), storedGame({ id: 'a', playedAt: at(1) }), storedGame({ id: 'b', playedAt: at(2) })]
  const reviews = [['u', 10], ['a', 80], ['b', 90]].map(([id, accuracy]) => storedReview({ id: `r${id}`, gameId: String(id), whiteAccuracy: Number(accuracy) }))
  render(<AccuracyCard data={buildReport(games, reviews, [])} onOpen={() => {}} />)
  expect(screen.getByText('Average of all 2').nextSibling).toHaveTextContent('85.0')
  expect(screen.getByText('Mean of 3 games').nextSibling).toHaveTextContent('60.0')
  expect(screen.getByText(/1 game without a date is not drawn/)).toBeVisible()
})

it('shows no score or accuracy for a split with too few games', () => {
  render(<SplitsCard data={buildReport([storedGame()], [storedReview()], [])} />)
  expect(screen.getByRole('row', { name: /^White 1/ })).toHaveTextContent(/––$/)
})

it('shows no NaN with one reviewed game', () => {
  const game = storedGame({ whiteRating: 1500, blackRating: 1600 })
  const data = buildReport([game], [storedReview()], [])
  const { container } = render(
    <MemoryRouter>
      <OpponentsTab data={data} />
      <ProgressTab games={[game]} data={data} filter={{ ...NO_FILTER, period: 30 }} now={5000} onFilter={() => {}} onOpen={() => {}} />
    </MemoryRouter>,
  )
  expect(container.textContent).not.toMatch(/NaN|Infinity|undefined/)
  expect(screen.getAllByText('Too few games').length).toBeGreaterThan(0)
})
