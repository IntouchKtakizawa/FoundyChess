import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { MiniBoard } from '@/components/board/MiniBoard'
import { AppShell } from '@/components/layout/AppShell'
import { AccountProvider } from '@/contexts/AccountContext'
import { SettingsProvider } from '@/contexts/SettingsContext'
import { PIECE_SETS, loadSettings } from '@/contexts/settings'
import { ToastProvider } from '@/contexts/ToastContext'
import SettingsPage from '@/pages/SettingsPage'
import { freshStore } from '../helpers'

beforeAll(() => {
  globalThis.IntersectionObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver
})
beforeEach(() => localStorage.clear())

function open(children: ReactNode) {
  return render(
    <AccountProvider loader={null} guest={freshStore('guest')}>
      <SettingsProvider>
        <ToastProvider>
          <MemoryRouter>{children}</MemoryRouter>
        </ToastProvider>
      </SettingsProvider>
    </AccountProvider>,
  )
}

const preview = () => within(screen.getByTestId('look-preview'))

describe('trying a board and pieces', () => {
  it('shows the combination without saving it, and Cancel reverts', async () => {
    const user = userEvent.setup()
    open(<SettingsPage />)
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Walnut' }))
    await user.click(screen.getByRole('button', { name: 'Wooden' }))
    expect(preview().getByRole('status')).toHaveTextContent('Walnut board, Wooden pieces, not applied yet')
    expect(loadSettings()).toMatchObject({ board: 'green', pieces: 'staunton' })
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(preview().getByRole('status')).toHaveTextContent('Classic Green board, Classic Staunton pieces, in use')
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull()
  })

  it('saves both choices on Apply', async () => {
    const user = userEvent.setup()
    open(<SettingsPage />)
    await user.click(screen.getByRole('button', { name: 'Slate' }))
    await user.click(screen.getByRole('button', { name: 'Tournament' }))
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    expect(loadSettings()).toMatchObject({ board: 'slate', pieces: 'tournament' })
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull()
  })

  it('drops a look being tried when settings are reset', async () => {
    const user = userEvent.setup()
    open(<SettingsPage />)
    await user.click(screen.getByRole('button', { name: 'Walnut' }))
    await user.click(screen.getByRole('button', { name: 'Reset settings' }))
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull()
    expect(preview().getByRole('status')).toHaveTextContent('Classic Green board, Classic Staunton pieces, in use')
  })

  it('applies the theme at once', async () => {
    const user = userEvent.setup()
    open(<SettingsPage />)
    await user.click(screen.getByText('Light', { exact: true }))
    expect(loadSettings().theme).toBe('light')
  })

  it('previews every piece set on light and dark squares', () => {
    open(<SettingsPage />)
    // Scoped to the pieces: one board theme shares a name with a piece set.
    const sets = within(screen.getByRole('group', { name: 'Pieces' }))
    for (const label of Object.values(PIECE_SETS)) {
      const squares = sets.getByRole('button', { name: label }).querySelectorAll<HTMLElement>('[data-square]')
      expect(squares).toHaveLength(8)
      expect(new Set([...squares].map((square) => square.style.background)).size).toBe(2)
    }
  })
})

describe('other preferences', () => {
  it('saves motion, sound, arrow and engine choices', async () => {
    const user = userEvent.setup()
    open(<SettingsPage />)
    await user.click(screen.getByRole('radio', { name: 'Slow' }))
    await user.click(screen.getByRole('switch', { name: /Reduce motion/ }))
    await user.click(screen.getByRole('switch', { name: /Move sounds/ }))
    await user.click(screen.getByRole('switch', { name: /Best move arrow/ }))
    await user.click(within(screen.getByRole('group', { name: 'Time limit per position' })).getByRole('radio', { name: '10 s' }))
    await user.click(within(screen.getByRole('group', { name: 'Number of engine lines' })).getByRole('radio', { name: '5' }))
    expect(loadSettings()).toMatchObject({ animationSpeed: 'slow', reduceMotion: true, soundEffects: false, showBestMove: false, engineSeconds: 10, engineLines: 5 })
  })
})

describe('small boards', () => {
  const FEN = '4k3/8/8/8/8/8/8/R3K3 w Q - 0 1'
  const pieces = (container: HTMLElement) => [...container.querySelectorAll('[data-piece]')].map((square) => `${square.getAttribute('data-piece')}:${[...square.parentElement!.children].indexOf(square)}`)

  it('have nothing focusable and no coordinates', () => {
    const { container } = open(<MiniBoard fen={FEN} />)
    expect(container.querySelector('[tabindex], [role="button"], button, a')).toBeNull()
    expect(container.textContent).toBe('')
  })

  it('place the pieces from the position, turned round for Black', () => {
    expect(pieces(open(<MiniBoard fen={FEN} />).container)).toEqual(['bK:4', 'wR:56', 'wK:60'])
    expect(pieces(open(<MiniBoard fen={FEN} orientation="b" />).container)).toEqual(['wK:3', 'wR:7', 'bK:59'])
  })
})

describe('phone menu', () => {
  const shell = () =>
    open(
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<p>Home page</p>} />
          <Route path="play" element={<p>Play page</p>} />
        </Route>
      </Routes>,
    )

  it('opens as a dialog with every destination and closes on choosing one', async () => {
    const user = userEvent.setup()
    shell()
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    const menu = within(screen.getByRole('dialog', { name: 'Menu' }))
    for (const name of ['Home', 'Games', 'Reports', 'Analysis', 'Play', 'Puzzles', 'Opening explorer', 'Settings', 'Profile']) expect(menu.getByRole('link', { name })).toBeTruthy()
    await user.click(menu.getByRole('link', { name: 'Play' }))
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull()
    expect(screen.getByText('Play page')).toBeTruthy()
  })

  it('closes from its Close button', async () => {
    const user = userEvent.setup()
    shell()
    await user.click(screen.getByRole('button', { name: 'More' }))
    await user.click(screen.getByRole('button', { name: 'Close menu' }))
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull()
  })
})
