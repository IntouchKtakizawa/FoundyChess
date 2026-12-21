import { expect, move, placement, test } from './fixtures'

const ROUTES = ['', 'play', 'analysis', 'puzzles', 'openings', 'training', 'training?section=endgames', 'training?section=endgames&id=mate-rook', 'training?section=calculation', 'statistics', 'profile', 'settings', 'import', 'library']

test('no page scrolls sideways', async ({ page }) => {
  for (const route of ROUTES) {
    await page.goto(route)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), route || 'overview').toBe(0)
  }
})

test('the menu drawer reaches every section and closes on choosing one', async ({ page }) => {
  await page.goto('')
  for (const [label, heading] of [['Play', 'Play'], ['Analysis', 'Analysis'], ['Puzzles', 'Puzzles'], ['Opening explorer', 'Openings'], ['Training', 'Training'], ['Reports', 'Reports'], ['Games', 'Games'], ['Import games', 'Import games'], ['Profile', 'Profile'], ['Settings', 'Settings']]) {
    await page.getByRole('button', { name: 'Open menu' }).click()
    await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: label, exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeHidden()
    await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
  }
})

test('the board answers to touch', async ({ page }) => {
  await page.goto('analysis')
  await move(page, 'e2', 'e4')
  await expect.poll(() => placement(page)).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR')
})
