import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ChessBoard } from '@/components/board/ChessBoard'
import { MoveInput } from '@/components/board/MoveInput'
import { SettingsProvider } from '@/contexts/SettingsContext'
import { AccountProvider } from '@/contexts/AccountContext'
import { playMove, START_FEN } from '@/features/chess/position'
import { freshStore } from '../helpers'

function Harness({ start = START_FEN, seen }: { start?: string; seen: (uci: string) => void }) {
  const [fen, setFen] = useState(start)
  const move = (value: string) => {
    const made = playMove(fen, value)
    if (made) {
      seen(made.uci)
      setFen(made.fen)
    }
    return Boolean(made)
  }
  return (
    <AccountProvider loader={null} guest={freshStore()}>
      <SettingsProvider>
        <ChessBoard fen={fen} movable="both" onMove={move} />
        <MoveInput onMove={move} />
      </SettingsProvider>
    </AccountProvider>
  )
}

beforeEach(() => localStorage.clear())

describe('board input', () => {
  it('plays a typed move and rejects an illegal one', async () => {
    const user = userEvent.setup()
    const seen = vi.fn()
    render(<Harness seen={seen} />)
    const input = screen.getByLabelText('Type a move')
    await user.type(input, 'Nf3{Enter}')
    expect(seen).toHaveBeenCalledWith('g1f3')
    expect(input).toHaveValue('')
    await user.type(input, 'Nf3{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Not legal here')
    expect(seen).toHaveBeenCalledTimes(1)
  })

  it('asks which piece to promote to', async () => {
    const user = userEvent.setup()
    const seen = vi.fn()
    render(<Harness start="8/P6k/8/8/8/8/7K/8 w - - 0 1" seen={seen} />)
    const board = screen.getByTestId('board')
    const square = (name: string) => board.querySelector(`[data-square="${name}"]`)!
    fireEvent.click(square('a7'))
    fireEvent.click(square('a8'))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /knight/i }))
    expect(seen).toHaveBeenCalledWith('a7a8n')
  })
})
