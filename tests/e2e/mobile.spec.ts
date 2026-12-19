import { expect, move, placement, test } from './fixtures'

const ROUTES = ['', 'play', 'analysis', 'puzzles', 'openings', 'training', 'training?section=endgames', 'training?section=endgames&id=mate-rook', 'training?section=calculation', 'statistics', 'profile', 'settings', 'import', 'library']

test('no page scrolls sideways', async ({ page }) => {
  for (const route of ROUTES) {
    await page.goto(route)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), route || 'overview').toBe(0)
  }
})

test('the bottom bar and its menu reach every section', async ({ page }) => {
  await page.goto('')
  for (const name of ['Play', 'Analysis', 'Puzzles']) {
    await page.getByRole('link', { name, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible()
  }
  for (const name of ['Openings', 'Training', 'Statistics', 'Game library', 'Import games', 'Profile', 'Settings']) {
    await page.getByRole('button', { name: 'More' }).click()
    await page.getByRole('dialog').getByRole('link', { name, exact: true }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible()
  }
})

test('the board answers to touch', async ({ page }) => {
  await page.goto('analysis')
  await move(page, 'e2', 'e4')
  await expect.poll(() => placement(page)).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR')
})
