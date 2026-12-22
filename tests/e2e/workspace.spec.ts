import { board, expect, importPgn, OPERA, placement, SCHOLAR, test, type } from './fixtures'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'

test('plays an engine line into the game as a variation, up to the chosen move', async ({ page, isMobile }) => {
  await page.goto('analysis')
  await type(page, 'e4', 'h5')
  // From an earlier position a line becomes a variation instead of the next moves of the game.
  await page.getByRole('button', { name: 'Previous move' }).click()
  const lines = page.getByTestId('engine-lines')
  const moves = lines.getByRole('toolbar').first().getByRole('button')
  // Lines may still change during the search.
  await expect(page.getByRole('region', { name: 'Engine' })).toContainText('done', { timeout: 40_000 })

  const before = await placement(page)
  if (!isMobile) {
    await moves.nth(1).hover()
    await expect(page.getByTestId('line-preview')).toBeVisible()
    expect(await placement(page)).toBe(before)
  }
  await moves.nth(1).click()
  await expect.poll(() => placement(page)).not.toBe(before)
  await expect(page.getByTestId('move-sheet').locator('[aria-current]')).toHaveCount(4)
  await page.getByRole('button', { name: /^Undo/ }).click()
  await expect.poll(() => placement(page)).toBe(before)
  await expect(page.getByTestId('move-sheet').locator('[aria-current]')).toHaveCount(2)
})

test('lets the user look for a better move without showing the answer', async ({ page }) => {
  test.setTimeout(150_000)
  await importPgn(page, `${OPERA}\n\n${SCHOLAR}`, 'paul morphy')
  await expect(page.getByText('2 games added.')).toBeVisible()
  await page.goto('library')
  await page.getByText('Anna').click()
  await page.getByRole('tab', { name: 'Game review' }).click()
  await page.getByRole('button', { name: 'Start review' }).click()
  await expect(page.getByText('Review finished and saved')).toBeVisible({ timeout: 90_000 })
  await page.getByRole('button', { name: /3… Nf6/ }).click()
  const after = await placement(page)

  await page.getByRole('button', { name: 'Try it yourself' }).click()
  const trial = page.getByTestId('trial')
  await expect(trial).toContainText('Find a better move for Black')
  await expect(page.getByTestId('review-result')).toHaveCount(0)
  await expect(page.getByTestId('engine-lines')).toHaveCount(0)
  await expect.poll(() => placement(page)).not.toBe(after)
  const question = await placement(page)

  await type(page, 'Nf6')
  await expect(trial).toContainText('Nf6 is the move from the game')
  await trial.getByRole('button', { name: 'Try again' }).click()
  await expect.poll(() => placement(page)).toBe(question)

  await trial.getByRole('button', { name: 'Show the answer' }).click()
  await expect(trial).toHaveCount(0)
  await expect.poll(() => placement(page)).not.toBe(question)
  await page.getByRole('button', { name: 'Back to the game' }).click()
  await expect.poll(() => placement(page)).toBe(after)
})

test('the workspace fits a laptop screen without scrolling the page', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones stack the workspace.')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('analysis')
  await expect(page.getByTestId('engine-lines')).toBeVisible({ timeout: 20_000 })
  const overflow = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
  expect(await overflow()).toBeLessThanOrEqual(0)
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'More lines' }).click({ timeout: 1000 }).catch(() => {})
  await page.getByRole('tab', { name: 'Game review' }).click()
  expect(await overflow()).toBeLessThanOrEqual(0)
})

test('stepping quickly through a game ends on the right position', async ({ page }) => {
  await page.goto('analysis')
  await type(page, 'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6')
  const end = await placement(page)
  await page.locator('body').click({ position: { x: 2, y: 2 } })
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft')
  await expect.poll(() => placement(page)).toBe(START)
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
  await expect.poll(() => placement(page)).toBe(end)
  await expect(board(page).locator('[data-square="b5"] [data-piece="wB"]').first()).toBeVisible()
})
