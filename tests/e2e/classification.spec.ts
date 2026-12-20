import AxeBuilder from '@axe-core/playwright'
import { expect, importPgn, OPERA, test } from './fixtures'
import type { Page } from '@playwright/test'

/** Runs a real review, then fixes a few classes so that each presentation can be checked. */
async function seeded(page: Page) {
  await importPgn(page, OPERA)
  await page.getByRole('tab', { name: 'Game review' }).click()
  await page.getByRole('button', { name: 'Start review' }).click()
  await expect(page.getByText('Review finished and saved')).toBeVisible({ timeout: 60_000 })
  await page.evaluate(async () => {
    const [info] = (await indexedDB.databases()).filter((db) => db.name?.startsWith('foundychess:'))
    const db = await new Promise<IDBDatabase>((resolve) => (indexedDB.open(info!.name!).onsuccess = (e) => resolve((e.target as IDBOpenDBRequest).result)))
    const store = () => db.transaction('reviews', 'readwrite').objectStore('reviews')
    const review = await new Promise<any>((resolve) => (store().getAll().onsuccess = (e) => resolve((e.target as IDBRequest).result[0])))
    const set = (ply: number, patch: object) => Object.assign(review.moves[ply - 1], { isTheory: false, missedOpportunity: false }, patch)
    set(1, { classification: 'best', isTheory: true })
    set(19, { classification: 'brilliant', isSacrifice: true })
    set(20, { classification: 'mistake', missedOpportunity: true })
    set(23, { classification: 'great' })
    await new Promise((resolve) => (store().put(review).onsuccess = resolve))
  })
  await page.reload()
  await page.getByRole('tab', { name: 'Moves' }).click()
  await expect(page.getByTestId('move-sheet').getByRole('button', { name: 'Nxb5, Brilliant' })).toBeVisible()
}

const badge = (page: Page) => page.locator('[data-square-badge]')
const burst = (page: Page) => page.getByTestId('brilliant-burst')
const go = (page: Page, name: string) => page.getByTestId('move-sheet').getByRole('button', { name, exact: true }).click()

test('badges follow the move, and a brilliant move celebrates once', async ({ page }) => {
  test.setTimeout(90_000)
  await seeded(page)
  await go(page, 'e4, Book')
  await expect(badge(page)).toHaveAttribute('data-kind', 'book')
  await go(page, 'Nxb5, Brilliant')
  await expect(badge(page)).toHaveAttribute('data-square-badge', 'b5')
  await expect(burst(page)).toBeVisible()
  await expect(page.getByTestId('commentary')).toContainText(/offers \d+ points? of material/)
  await expect(burst(page)).toHaveCount(0)
  await go(page, 'cxb5, Missed Opportunity')
  await go(page, 'Nxb5, Brilliant')
  await expect(badge(page)).toBeVisible()
  await expect(burst(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Replay celebration' }).click()
  await expect(burst(page)).toBeVisible()
  await go(page, 'O-O-O, Great')
  await expect(badge(page)).toHaveAttribute('data-square-badge', 'c1')
  await expect(burst(page)).toHaveCount(0)
})

test('reduced motion shows the badge without effects', async ({ page }) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await seeded(page)
  await go(page, 'Nxb5, Brilliant')
  await expect(badge(page)).toBeVisible()
  await expect(burst(page)).toHaveCount(0)
  await expect(page.locator('[data-effect]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Replay celebration' })).toHaveCount(0)
})

for (const theme of ['dark', 'light'] as const) {
  test(`a graded move has no WCAG A or AA violations, ${theme}`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.addInitScript((value) => localStorage.setItem('foundychess:settings', JSON.stringify({ theme: value })), theme)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await seeded(page)
    for (const name of ['e4, Book', 'Nxb5, Brilliant', 'cxb5, Missed Opportunity']) {
      await go(page, name)
      await expect(badge(page)).toBeVisible()
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      expect(violations.map((violation) => `${violation.id} ${violation.nodes[0]?.html}`)).toEqual([])
    }
  })
}
