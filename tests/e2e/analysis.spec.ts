import { expect, importPgn, OPERA, SCHOLAR, test, type } from './fixtures'

test('Stockfish analyzes live, follows the position, and stops', async ({ page }) => {
  let workers = 0
  page.on('worker', () => (workers += 1))
  await page.goto('analysis')
  const panel = page.getByRole('region', { name: 'Engine' })
  await panel.getByRole('button', { name: 'Analyze' }).click()
  await expect(panel).toContainText(/Depth \d+/, { timeout: 20_000 })
  await type(page, 'f3', 'e5', 'g4')
  await expect(panel).toContainText('Qh4#', { timeout: 20_000 })
  await expect(page.getByTestId('eval-bar').or(page.getByRole('meter')).first()).toContainText(/M1|#1/)
  await type(page, 'Qh4')
  await expect(panel).toContainText(/checkmate/i)
  await panel.getByRole('button', { name: 'Stop' }).click()
  await expect(panel).toContainText('Off')
  expect(workers).toBe(1)
})

test('reports an engine that cannot load and recovers on retry', async ({ page }) => {
  await page.route('**/engine/*.js', (route) => route.abort())
  await page.goto('analysis')
  await page.getByRole('button', { name: 'Analyze', exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.unroute('**/engine/*.js')
  await page.getByRole('alert').getByRole('button', { name: /retry/i }).click()
  await expect(page.getByRole('region', { name: 'Engine' })).toContainText(/Depth \d+/, { timeout: 20_000 })
})

test('a game goes from import to review, statistics and mistake training', async ({ page }) => {
  test.setTimeout(120_000)
  await importPgn(page, `${OPERA}\n\n${SCHOLAR}`, 'paul morphy')
  await expect(page.getByText('2 games added.')).toBeVisible()
  await importPgn(page, OPERA, 'paul morphy')
  await expect(page.getByText('1 already in your library')).toBeVisible()

  await page.goto('library')
  await page.getByText('Anna').click()
  await page.getByRole('tab', { name: 'Game review' }).click()
  await page.getByRole('button', { name: 'Start review' }).click()
  await expect(page.getByText('Review finished and saved')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('Blunder', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: /3… Nf6/ }).click()
  await expect(page.getByTestId('board').first()).toHaveAttribute('data-fen', /^r1bqkb1r\/pppp1ppp\/2n2n2/)

  await page.goto('')
  await expect(page.getByTestId('saved-analyses')).toContainText('Anna')
  await expect(page.getByTestId('performance')).toContainText('50%')

  await page.goto('statistics')
  await expect(page.getByTestId('result-summary')).toContainText('2 finished games, 50% of the points')
  await page.getByRole('button', { name: 'Show as table' }).first().click()
  await expect(page.getByRole('cell', { name: 'Opening', exact: true })).toBeVisible()
  await page.getByText('30 days').click()
  await expect(page.getByTestId('result-summary')).toContainText('No finished games')

  await page.goto('training?section=mistakes')
  const status = page.getByTestId('mistake-status')
  await expect(status).toContainText('Find a better move')
  await type(page, 'Nf6')
  await expect(status).toContainText('the move you played in the game')
  await status.getByRole('button', { name: 'Try again' }).click()
  await type(page, 'g6')
  await expect(status).toContainText('g6 works', { timeout: 20_000 })
})

test('a review can be cancelled', async ({ page }) => {
  await importPgn(page, OPERA)
  await page.getByRole('tab', { name: 'Game review' }).click()
  await page.getByRole('button', { name: 'Start review' }).click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Start review' })).toBeVisible()
})
