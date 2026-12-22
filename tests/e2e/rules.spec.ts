import { drag, expect, move, placement, square, test } from './fixtures'
import type { Page } from '@playwright/test'

// Special rules and game endings, played on the board itself. board.spec.ts already covers White
// castling short, Black castling long, Black capturing en passant and a White rook promotion.

const open = (fen: string) => `analysis?fen=${encodeURIComponent(fen)}`
const CASTLING = 'r3k2r/8/8/8/8/8/8/R3K2R'
const engine = (page: Page) => page.getByRole('region', { name: 'Engine' })

/** Waits for the previous piece to finish sliding, so that the next one can be picked up. */
const slid = (page: Page) => page.waitForTimeout(300)

test('White castles long and Black castles short', async ({ page }) => {
  await page.goto(open(`${CASTLING} w KQkq - 0 1`))
  await move(page, 'e1', 'c1')
  await expect.poll(() => placement(page)).toBe('r3k2r/8/8/8/8/8/8/2KR3R')
  await move(page, 'e8', 'g8')
  await expect.poll(() => placement(page)).toBe('r4rk1/8/8/8/8/8/8/2KR3R')
})

test('castles by dragging the king', async ({ page }) => {
  await page.goto(open(`${CASTLING} w KQkq - 0 1`))
  await drag(page, 'e1', 'g1')
  await expect.poll(() => placement(page)).toBe('r3k2r/8/8/8/8/8/8/R4RK1')
})

test('refuses to castle through an attacked square but allows the other side', async ({ page }) => {
  await page.goto(open('r3k2r/8/8/8/8/5r2/8/R3K2R w KQkq - 0 1'))
  await move(page, 'e1', 'g1')
  expect(await placement(page)).toBe('r3k2r/8/8/8/8/5r2/8/R3K2R')
  await move(page, 'e1', 'c1')
  await expect.poll(() => placement(page)).toBe('r3k2r/8/8/8/8/5r2/8/2KR3R')
})

test('White captures en passant', async ({ page }) => {
  await page.goto(open('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1'))
  await move(page, 'd7', 'd5')
  await slid(page)
  await move(page, 'e5', 'd6')
  await expect.poll(() => placement(page)).toBe('4k3/8/3P4/8/8/8/8/4K3')
})

test('en passant is only possible on the very next move', async ({ page }) => {
  await page.goto(open('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1'))
  await move(page, 'd7', 'd5')
  await slid(page)
  await move(page, 'e1', 'd1')
  await slid(page)
  await move(page, 'e8', 'f8')
  await expect.poll(() => placement(page)).toBe('5k2/8/8/3pP3/8/8/8/3K4')
  await slid(page)
  await move(page, 'e5', 'd6')
  expect(await placement(page)).toBe('5k2/8/8/3pP3/8/8/8/3K4')
})

for (const [piece, placed] of [
  ['knight', 'N7/7k/8/8/8/8/7K/8'],
  ['bishop', 'B7/7k/8/8/8/8/7K/8'],
] as const) {
  test(`White underpromotes to a ${piece}`, async ({ page }) => {
    await page.goto(open('8/P6k/8/8/8/8/7K/8 w - - 0 1'))
    await move(page, 'a7', 'a8')
    await page.getByRole('dialog', { name: 'Choose a promotion piece' }).getByRole('button', { name: `Promote to ${piece}` }).click()
    await expect.poll(() => placement(page)).toBe(placed)
  })
}

test('Black underpromotes while capturing, by dragging', async ({ page }) => {
  await page.goto(open('4k3/8/8/8/8/8/1p5K/R7 b - - 0 1'))
  await drag(page, 'b2', 'a1')
  await page.getByRole('dialog', { name: 'Choose a promotion piece' }).getByRole('button', { name: 'Promote to knight' }).click()
  await expect.poll(() => placement(page)).toBe('4k3/8/8/8/8/8/7K/n7')
})

test('closing the promotion picker leaves the pawn where it was', async ({ page }) => {
  await page.goto(open('8/P6k/8/8/8/8/7K/8 w - - 0 1'))
  await move(page, 'a7', 'a8')
  const picker = page.getByRole('dialog', { name: 'Choose a promotion piece' })
  await expect(picker.getByRole('button')).toHaveCount(4)
  await page.keyboard.press('Escape')
  await expect(picker).toBeHidden()
  expect(await placement(page)).toBe('8/P6k/8/8/8/8/7K/8')
})

test('a checkmate made on the board ends the game', async ({ page }) => {
  await page.goto(open('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'))
  await move(page, 'a1', 'a8')
  await expect(engine(page)).toContainText('Checkmate')
  await expect(page.getByLabel('Type a move')).toBeDisabled()
  await slid(page)
  await move(page, 'g8', 'h8')
  expect(await placement(page)).toBe('R5k1/5ppp/8/8/8/8/5PPP/6K1')
})

test('a stalemate made on the board is a draw and ends the game', async ({ page }) => {
  await page.goto(open('7k/5K2/8/8/8/8/8/6Q1 w - - 0 1'))
  await move(page, 'g1', 'g6')
  await expect(engine(page)).toContainText('Draw by stalemate')
  await expect(page.getByLabel('Type a move')).toBeDisabled()
})

for (const ending of [
  { name: 'checkmate', fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', from: 'a1', to: 'a8', text: 'White wins by checkmate', result: '1–0' },
  { name: 'stalemate', fen: '7k/5K2/8/8/8/8/8/6Q1 w - - 0 1', from: 'g1', to: 'g6', text: 'Draw by stalemate', result: '½–½' },
]) {
  test(`a two-player game reaches ${ending.name} by clicks`, async ({ page }) => {
    await page.goto(`play?fen=${encodeURIComponent(ending.fen)}`)
    await page.getByText('Two players').click()
    await page.getByRole('button', { name: 'Start game' }).click()
    await move(page, ending.from, ending.to)
    const over = page.getByTestId('game-over')
    await expect(over).toContainText(ending.text)
    await expect(over).toContainText(ending.result)
    await expect(page.getByLabel('Type a move')).toBeDisabled()
    await expect(square(page, ending.to).locator('img')).toHaveCount(1)
  })
}
