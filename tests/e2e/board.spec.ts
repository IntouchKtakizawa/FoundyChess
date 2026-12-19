import { board, drag, expect, move, placement, square, test, type } from './fixtures'

const open = (fen: string) => `analysis?fen=${encodeURIComponent(fen)}`

test('moves by click and by drag, and refuses illegal ones', async ({ page }) => {
  await page.goto('analysis')
  await move(page, 'e2', 'e4')
  await expect.poll(() => placement(page)).toContain('4P3')
  await page.waitForTimeout(300) // the piece slides before it can be picked up
  await drag(page, 'e7', 'e5')
  await expect.poll(() => placement(page)).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR')
  await move(page, 'e1', 'e3')
  expect(await placement(page)).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR')
})

test('castles and captures en passant', async ({ page }) => {
  await page.goto(open('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'))
  await move(page, 'e1', 'g1')
  await move(page, 'e8', 'c8')
  await expect.poll(() => placement(page)).toBe('2kr3r/8/8/8/8/8/8/R4RK1')
  await page.goto(open('4k3/8/8/8/4p3/8/3P4/4K3 w - - 0 1'))
  await move(page, 'd2', 'd4')
  await move(page, 'e4', 'd3')
  await expect.poll(() => placement(page)).toBe('4k3/8/8/8/8/3p4/8/4K3')
})

test('promotes to the chosen piece', async ({ page }) => {
  await page.goto(open('8/P6k/8/8/8/8/7K/8 w - - 0 1'))
  await move(page, 'a7', 'a8')
  await page.getByRole('dialog').getByRole('button', { name: /rook/i }).click()
  await expect.poll(() => placement(page)).toBe('R7/7k/8/8/8/8/7K/8')
})

test('undoes, redoes, steps and flips', async ({ page }) => {
  await page.goto('analysis')
  await type(page, 'e4', 'e5', 'Nf3')
  const last = await placement(page)
  await page.getByRole('button', { name: /^undo/i }).click()
  await expect.poll(() => placement(page)).not.toBe(last)
  await page.getByRole('button', { name: /^redo/i }).click()
  await expect.poll(() => placement(page)).toBe(last)
  await page.locator('body').press('ArrowUp')
  await expect.poll(() => placement(page)).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR')
  const before = (await square(page, 'a1').boundingBox())!
  await page.getByRole('button', { name: /flip/i }).click()
  await expect.poll(async () => (await square(page, 'a1').boundingBox())!.y).toBeLessThan(before.y)
})

test('can be played with the keyboard alone', async ({ page }) => {
  await page.goto('analysis')
  await board(page).focus()
  // The cursor starts on a square of the side to move; go to e2 from a known corner.
  for (let i = 0; i < 8; i += 1) await page.keyboard.press('ArrowLeft')
  for (let i = 0; i < 8; i += 1) await page.keyboard.press('ArrowDown')
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect.poll(() => placement(page)).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR')
})

test('rejects an invalid FEN with a reason', async ({ page }) => {
  await page.goto(open('8/8/8/8/8/8/8/8 w - - 0 1'))
  await expect(page.getByRole('alert')).toContainText(/king/i)
})
