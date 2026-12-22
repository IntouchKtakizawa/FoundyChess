import { expect, importPgn, OPERA, SCHOLAR, test } from './fixtures'

test('several games are reviewed in the background while another page is open', async ({ page }) => {
  test.setTimeout(150_000)
  await importPgn(page, `${OPERA}\n\n${SCHOLAR}`, 'paul morphy')
  await expect(page.getByText('2 games added.')).toBeVisible()
  await page.goto('library')
  const reviews = page.getByRole('region', { name: 'Review several games' })
  await reviews.getByLabel('Review depth').selectOption('quick')
  await reviews.getByRole('button', { name: 'Review 2 unreviewed games' }).click()
  await expect(reviews).toContainText(/Reviewing \d of 2/)

  await reviews.getByRole('button', { name: 'Pause' }).click()
  const status = page.getByRole('link', { name: /^Game reviews: .*paused/ }).and(page.locator(':visible'))
  await expect(status).toBeVisible()
  await reviews.getByRole('button', { name: 'Resume' }).click()

  // A move inside the app, because a reload ends the queue.
  await page.getByRole('link', { name: 'Analysis' }).and(page.locator(':visible')).first().click()
  await expect(page).toHaveURL(/\/analysis/)
  await expect(page.getByRole('link', { name: /^Game reviews/ }).and(page.locator(':visible'))).toHaveCount(0, { timeout: 90_000 })

  await page.getByRole('link', { name: 'Games', exact: true }).and(page.locator(':visible')).first().click()
  await expect(reviews).toContainText('2 reviews saved')
  await reviews.getByRole('button', { name: 'Done' }).click()
  await reviews.getByLabel('Review depth').selectOption('quick')
  await expect(reviews).toContainText('already reviewed at this depth or deeper')
  await page.reload()
  await reviews.getByLabel('Review depth').selectOption('quick')
  await expect(reviews.getByRole('button', { name: 'Nothing to review' })).toBeDisabled()
})
