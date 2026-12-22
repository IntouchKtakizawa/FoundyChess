import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { OpeningSearch } from '@/components/openings/OpeningSearch'
import { TrendChart } from '@/components/reports/TrendChart'
import { OpeningBook } from '@/features/openings/book'

it('moves through opening results, dismisses and selects by keyboard', async () => {
  const book = new OpeningBook({
    source: 'test', entries: [['C50', 'Italian Game', 'e4 e5 Nf3 Nc6 Bc4']], positions: [], names: {}, edges: [],
  })
  const pick = vi.fn()
  const user = userEvent.setup()
  render(<OpeningSearch book={book} onPick={pick} />)
  const input = screen.getByRole('searchbox')
  await user.type(input, 'Italian')
  await user.keyboard('{ArrowDown}')
  expect(screen.getByRole('button')).toHaveFocus()
  await user.keyboard('{Escape}')
  expect(input).toHaveFocus()
  expect(screen.queryByRole('button')).toBeNull()
  await user.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(screen.getByRole('button')).toHaveFocus())
  await user.keyboard('{Enter}')
  expect(pick).toHaveBeenCalledWith(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'])
  expect(input).toHaveFocus()
})

it('keeps the chart cursor in bounds after filtering', () => {
  const points = [1, 2, 3].map(value => ({ title: 'Game ' + value, tick: String(value), value }))
  const props = { label: 'Trend', valueName: 'rating', table: <table /> }
  const { rerender } = render(<TrendChart {...props} points={points} />)
  fireEvent.keyDown(screen.getByRole('group'), { key: 'End' })
  rerender(<TrendChart {...props} points={points.slice(0, 1)} />)
  expect(screen.getByRole('group')).toHaveTextContent('Game 1')
  rerender(<TrendChart {...props} points={[]} />)
  expect(screen.getByText('No data for this selection.')).toBeVisible()
})
