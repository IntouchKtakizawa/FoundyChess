import { expect, test } from './fixtures'

/** [sidebar label, page heading] */
const SECTIONS: [string, string][] = [
  ['Play', 'Play'],
  ['Analysis', 'Analysis'],
  ['Puzzles', 'Puzzles'],
  ['Opening explorer', 'Openings'],
  ['Training', 'Training'],
  ['Mistake training', 'Your mistakes'],
  ['Opening trainer', 'Opening drill'],
  ['Endgame trainer', 'Endgames'],
  ['Reports', 'Reports'],
  ['Games', 'Games'],
  ['Import games', 'Import games'],
  ['Profile', 'Profile'],
  ['Settings', 'Settings'],
]

test('every section opens from the sidebar', async ({ page }) => {
  await page.goto('')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Find out where your games are decided')
  const nav = page.getByRole('navigation').first()
  for (const [label, heading] of SECTIONS) {
    await nav.getByRole('link', { name: label, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
    await expect(page).toHaveTitle(new RegExp(heading))
    await expect(nav.getByRole('link', { name: label, exact: true })).toHaveAttribute('aria-current', 'page')
  }
  await nav.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(page).toHaveTitle(/Home|^FoundyChess/)
})

test('the sidebar collapses, keeps its labels, and stays collapsed after a reload', async ({ page }) => {
  await page.goto('')
  const nav = page.getByRole('navigation').first()
  const width = async () => (await nav.boundingBox())!.width
  const before = await width()
  await page.getByRole('button', { name: /collapse/i }).click()
  await expect.poll(width).toBeLessThan(before / 2)
  await expect(nav.getByRole('link', { name: 'Puzzles' })).toBeVisible()
  await page.reload()
  expect(await width()).toBeLessThan(before / 2)
})

test('sidebar groups collapse and the choice is kept after a reload', async ({ page }) => {
  await page.goto('')
  const nav = page.getByRole('navigation').first()
  await expect(nav.getByRole('link', { name: 'Puzzles', exact: true })).toBeVisible()
  await nav.getByRole('button', { name: 'Training', exact: true }).click()
  await expect(nav.getByRole('link', { name: 'Puzzles', exact: true })).toBeHidden()
  await page.reload()
  await expect(page.getByRole('navigation').first().getByRole('link', { name: 'Puzzles', exact: true })).toBeHidden()
})

test('deep links answer with 200, unknown addresses show a helpful page', async ({ page }) => {
  expect((await page.goto('training?section=endgames'))!.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1, name: 'Endgames' })).toBeVisible()
  await page.goto('no-such-page')
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
})

test('a guest sees honest empty states, never sample numbers', async ({ page }) => {
  await page.goto('statistics')
  await expect(page.getByText('No statistics yet')).toBeVisible()
  await page.goto('library')
  await expect(page.getByText('Your library is empty')).toBeVisible()
  await page.goto('profile')
  await expect(page.getByTestId('account')).toContainText('Guest')
  await page.goto('training?section=mistakes')
  await expect(page.getByText('No mistakes collected yet')).toBeVisible()
})
