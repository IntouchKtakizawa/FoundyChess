import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppShell } from '@/components/layout/AppShell'

vi.mock('@/contexts/AccountContext', () => ({ useAccount: () => ({ user: null, sync: { status: 'off' } }) }))

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  render(<MemoryRouter initialEntries={['/training?section=mistakes']}><AppShell /></MemoryRouter>)
})

afterEach(() => {
  vi.restoreAllMocks()
})

it('marks only the current training section and focuses the page after keyboard navigation', async () => {
  const user = userEvent.setup()
  const nav = within(screen.getByRole('navigation', { name: 'Main' }))
  expect(nav.getByRole('link', { current: 'page' })).toHaveAccessibleName('Mistake training')
  nav.getByRole('link', { name: 'Opening trainer' }).focus()
  await user.keyboard('{Enter}')
  expect(nav.getByRole('link', { current: 'page' })).toHaveAccessibleName('Opening trainer')
  expect(screen.getByRole('main')).toHaveFocus()
})

it('keeps keyboard-accessible labels when the sidebar collapses', async () => {
  const user = userEvent.setup()
  const nav = within(screen.getByRole('navigation', { name: 'Main' }))
  const group = nav.getByRole('button', { name: 'Training' })
  group.focus()
  await user.keyboard(' ')
  expect(group).toHaveAttribute('aria-expanded', 'false')
  expect(nav.queryByRole('link', { name: 'Puzzles' })).toBeNull()
  screen.getByRole('button', { name: 'Collapse sidebar' }).focus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveFocus()
  expect(nav.getByRole('link', { name: 'Puzzles' })).toBeInTheDocument()
})

it('opens the menu by keyboard and dismisses it when a destination is chosen', async () => {
  const user = userEvent.setup()
  // jsdom has no native dialog lifecycle. Focus trapping and Escape require a browser.
  const menu = screen.getByRole('dialog', { hidden: true }) as HTMLDialogElement
  menu.showModal = () => { menu.open = true }
  menu.close = () => { menu.open = false }
  screen.getByRole('button', { name: 'Open menu' }).focus()
  await user.keyboard('{Enter}')
  expect(menu.open).toBe(true)
  within(menu).getByRole('link', { name: 'Play' }).focus()
  await user.keyboard('{Enter}')
  expect(menu.open).toBe(false)
  expect(screen.getByRole('main')).toHaveFocus()
})
