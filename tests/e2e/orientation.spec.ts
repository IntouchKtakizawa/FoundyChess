import { board, drag, expect, move, placement, square, test, type } from './fixtures'
import type { Page } from '@playwright/test'

// Board orientation with dragging and the keyboard, and right-click square marks.

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR'

/** Which colour sits at the bottom, read from where the corner squares are drawn. */
async function bottom(page: Page) {
  const corner = async (name: string) => (await square(page, name).boundingBox())!
  const [a1, h1, a8] = [await corner('a1'), await corner('h1'), await corner('a8')]
  if (a1.y > a8.y && a1.x < h1.x) return 'white'
  if (a1.y < a8.y && a1.x > h1.x) return 'black'
  return 'neither'
}

test('a flipped board drags the pieces that are seen there', async ({ page }) => {
  await page.goto('analysis')
  expect(await bottom(page)).toBe('white')
  await page.getByRole('button', { name: 'Flip board' }).click()
  await expect.poll(() => bottom(page)).toBe('black')
  await drag(page, 'e2', 'e4')
  await expect.poll(() => placement(page)).toBe(AFTER_E4)
  await page.waitForTimeout(300)
  await drag(page, 'e7', 'e5')
  await expect.poll(() => placement(page)).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR')
  expect(await bottom(page)).toBe('black')
})

test('the F key flips the board and flips it back', async ({ page }) => {
  await page.goto('analysis')
  // The page is loaded on demand, and its keys only answer once it is there.
  await expect(board(page)).toBeVisible()
  await page.locator('body').press('f')
  await expect.poll(() => bottom(page)).toBe('black')
  await page.locator('body').press('f')
  await expect.poll(() => bottom(page)).toBe('white')
  expect(await placement(page)).toBe(START)
})

test('arrow keys follow the screen on a flipped board', async ({ page }) => {
  await page.goto('analysis')
  await type(page, 'e4')
  await page.getByRole('button', { name: 'Flip board' }).click()
  await board(page).focus()
  // The cursor starts on e2. Black is at the bottom, so pressing down goes up the ranks.
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect.poll(() => placement(page)).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR')
})

test('a position with Black to move opens from Black’s side', async ({ page }) => {
  await page.goto(`analysis?fen=${encodeURIComponent('4k3/4p3/8/8/8/8/4P3/4K3 b - - 0 1')}`)
  await expect.poll(() => bottom(page)).toBe('black')
  await drag(page, 'e7', 'e5')
  await expect.poll(() => placement(page)).toBe('4k3/8/8/4p3/8/8/4P3/4K3')
})

test('a game against another player can be flipped and played by dragging', async ({ page }) => {
  await page.goto('play')
  await page.getByText('Two players').click()
  await page.getByRole('button', { name: 'Start game' }).click()
  const before = await bottom(page)
  await page.getByRole('button', { name: 'Flip board' }).click()
  await expect.poll(() => bottom(page)).toBe(before === 'white' ? 'black' : 'white')
  await drag(page, 'e2', 'e4')
  await expect.poll(() => placement(page)).toBe(AFTER_E4)
})

/** The colour of a right-click mark, wherever inside the square it is painted. */
const marked = (page: Page, name: string) =>
  square(page, name).evaluate((element) =>
    [element, ...element.querySelectorAll('*')].some((node) => getComputedStyle(node).backgroundColor.startsWith('rgba(220, 70, 55')),
  )

test('a right click marks a square, a second one removes the mark', async ({ page }) => {
  await page.goto('analysis')
  expect(await marked(page, 'd4')).toBe(false)
  await square(page, 'd4').click({ button: 'right' })
  await expect.poll(() => marked(page, 'd4')).toBe(true)
  await square(page, 'g1').click({ button: 'right' })
  await expect.poll(() => marked(page, 'g1')).toBe(true)
  await square(page, 'd4').click({ button: 'right' })
  await expect.poll(() => marked(page, 'd4')).toBe(false)
  expect(await marked(page, 'g1')).toBe(true)
  expect(await placement(page)).toBe(START)
})

test('a left click or a new position clears the marks', async ({ page }) => {
  await page.goto('analysis')
  await square(page, 'd4').click({ button: 'right' })
  await expect.poll(() => marked(page, 'd4')).toBe(true)
  await square(page, 'e5').click()
  await expect.poll(() => marked(page, 'd4')).toBe(false)

  await square(page, 'd4').click({ button: 'right' })
  await expect.poll(() => marked(page, 'd4')).toBe(true)
  await type(page, 'e4')
  await expect.poll(() => marked(page, 'd4')).toBe(false)
  // A mark does not get in the way of the next move.
  await square(page, 'e5').click({ button: 'right' })
  await move(page, 'e7', 'e5')
  await expect.poll(() => placement(page)).toContain('4p3')
})
