import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { App } from '@/App'
import { ROUTE_PATHS } from '@/routes'

it('opens every primary workspace from the guest navigation', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const destinations = {
    '/': 'Home', '/play': 'Play', '/analysis': 'Analysis', '/puzzles': 'Puzzles',
    '/openings': 'Opening explorer', '/training': 'Training', '/statistics': 'Reports',
    '/profile': 'Profile', '/settings': 'Settings', '/import': 'Import games', '/library': 'Games',
  }
  render(<App />)
  await screen.findByTestId('guest-steps', {}, { timeout: 5000 })
  for (const path of [...ROUTE_PATHS.slice(1), '/' as const]) {
    const nav = within(screen.getAllByRole('navigation')[0]!)
    const link = nav.getByRole('link', { name: destinations[path] })
    fireEvent.click(link)
    const title = path === '/' ? /Find out where/ : path === '/openings' ? 'Openings' : destinations[path]
    await screen.findByRole('heading', { level: 1, name: title }, { timeout: 3000 })
    expect(link).toHaveAttribute('aria-current', 'page')
  }
})

it('imports a PGN, filters the library and updates the report and dashboard', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  render(<App />)
  const visit = async (name: string) => {
    const nav = within(await screen.findByRole('navigation', { name: 'Main' }))
    fireEvent.click(nav.getByRole('link', { name }))
  }
  await visit('Import games')
  fireEvent.click(await screen.findByRole('tab', { name: /PGN/ }))
  fireEvent.change(screen.getByLabelText(/PGN text/), { target: { value: `[White "Anna"]
[Black "Paul"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0` } })
  fireEvent.change(screen.getByLabelText(/Your name in these games/), { target: { value: 'Anna' } })
  fireEvent.click(screen.getByRole('button', { name: 'Import' }))
  await screen.findByRole('heading', { level: 1, name: 'Analysis' }, { timeout: 4000 })
  await visit('Games')
  const search = await screen.findByRole('searchbox')
  fireEvent.change(search, { target: { value: 'unmatched' } })
  expect(screen.getByText('No games match these filters.')).toBeVisible()
  fireEvent.change(search, { target: { value: 'Paul' } })
  expect(screen.getByText('1 of 1 game')).toBeVisible()
  await visit('Reports')
  expect(await screen.findByTestId('result-summary')).toHaveTextContent('1 finished game')
  await visit('Home')
  expect(await screen.findByTestId('recent-games')).toHaveTextContent('Paul')
})
