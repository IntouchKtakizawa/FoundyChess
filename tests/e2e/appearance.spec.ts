import { expect, square, test } from './fixtures'
import type { Page } from '@playwright/test'

// Board and piece set: preview, apply, cancel, reload, and settings stored by earlier versions.
// Nothing here seeds storage before every load, so a reload shows what the app itself kept.

const DARK = { green: 'rgb(111, 146, 86)', walnut: 'rgb(154, 106, 67)', blue: 'rgb(91, 127, 163)', slate: 'rgb(109, 120, 137)' }

const boards = (page: Page) => page.getByRole('group', { name: 'Board', exact: true })
const pieceSets = (page: Page) => page.getByRole('group', { name: 'Pieces', exact: true })
const preview = (page: Page) => page.getByTestId('look-preview')
const bar = (page: Page) => page.getByRole('group', { name: 'Unapplied board and pieces' })
const chosen = (group: ReturnType<typeof boards>, name: string) => group.getByRole('button', { name, exact: true })
/** The white king of a set, as drawn on its tile in the picker. */
const tileKing = (page: Page, set: string) => chosen(pieceSets(page), set).locator('img').first().getAttribute('src')
const previewKing = (page: Page) => preview(page).locator('[data-piece="wK"] img').getAttribute('src')
/** a1 is a dark square. */
const boardColour = (page: Page) => square(page, 'a1').evaluate((element) => getComputedStyle(element).backgroundColor)
const boardKing = (page: Page) => square(page, 'e1').locator('img').getAttribute('src')

/** Writes old settings once, as an earlier version of the app would have left them. */
async function stored(page: Page, value: Record<string, unknown>) {
  await page.goto('')
  await page.evaluate((json) => localStorage.setItem('foundychess:settings', json), JSON.stringify(value))
}

test('a choice is previewed first and changes no board until applied', async ({ page }) => {
  await page.goto('settings')
  await expect(preview(page)).toContainText('Classic Green board, Classic Staunton pieces, in use')
  await expect(bar(page)).toBeHidden()
  const staunton = await tileKing(page, 'Classic Staunton')
  const wooden = await tileKing(page, 'Wooden')
  expect(wooden).not.toBe(staunton)

  await chosen(boards(page), 'Walnut').click()
  await chosen(pieceSets(page), 'Wooden').click()
  await expect(preview(page)).toContainText('Walnut board, Wooden pieces, not applied yet')
  await expect(bar(page)).toBeVisible()
  await expect.poll(() => previewKing(page)).toBe(wooden)

  // Leaving without applying drops the draft.
  await page.goto('analysis')
  expect(await boardColour(page)).toBe(DARK.green)
  expect(await boardKing(page)).toBe(staunton)
})

test('cancel returns to the saved look', async ({ page }) => {
  await page.goto('settings')
  const staunton = await tileKing(page, 'Classic Staunton')
  await chosen(boards(page), 'Tournament Blue').click()
  await chosen(pieceSets(page), 'Modern Minimal').click()
  await bar(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(bar(page)).toBeHidden()
  await expect(preview(page)).toContainText('Classic Green board, Classic Staunton pieces, in use')
  await expect(chosen(boards(page), 'Classic Green')).toHaveAttribute('aria-pressed', 'true')
  await expect(chosen(pieceSets(page), 'Classic Staunton')).toHaveAttribute('aria-pressed', 'true')
  expect(await previewKing(page)).toBe(staunton)
  await page.reload()
  await expect(preview(page)).toContainText('Classic Green board, Classic Staunton pieces, in use')
})

test('choosing the saved look again leaves nothing to apply', async ({ page }) => {
  await page.goto('settings')
  await chosen(boards(page), 'Walnut').click()
  await expect(bar(page)).toBeVisible()
  await chosen(boards(page), 'Classic Green').click()
  await expect(bar(page)).toBeHidden()
})

test('an applied look reaches the board and survives a reload', async ({ page }) => {
  await page.goto('settings')
  const tournament = await tileKing(page, 'Tournament')
  await chosen(boards(page), 'Tournament Blue').click()
  await chosen(pieceSets(page), 'Tournament').click()
  await bar(page).getByRole('button', { name: 'Apply' }).click()
  await expect(bar(page)).toBeHidden()
  await expect(preview(page)).toContainText('Tournament Blue board, Tournament pieces, in use')

  await page.reload()
  await expect(preview(page)).toContainText('Tournament Blue board, Tournament pieces, in use')
  await expect(chosen(boards(page), 'Tournament Blue')).toHaveAttribute('aria-pressed', 'true')
  await expect(chosen(pieceSets(page), 'Tournament')).toHaveAttribute('aria-pressed', 'true')

  await page.goto('analysis')
  await expect.poll(() => boardColour(page)).toBe(DARK.blue)
  expect(await boardKing(page)).toBe(tournament)
})

test('every board and piece set can be tried on the preview', async ({ page }) => {
  await page.goto('settings')
  // Reading the names does not wait, so wait for all of them first.
  await expect(boards(page).getByRole('button')).toHaveCount(8)
  for (const name of await boards(page).getByRole('button').allInnerTexts()) {
    await chosen(boards(page), name.trim()).click()
    await expect(preview(page)).toContainText(`${name.trim()} board`)
  }
  const kings = new Set<string>()
  for (const name of ['Classic Staunton', 'Modern Minimal', 'Tournament', 'Wooden', 'Foundy Signature', 'High Contrast']) {
    await chosen(pieceSets(page), name).click()
    await expect(preview(page)).toContainText(`${name} pieces`)
    const king = preview(page).locator('[data-piece="wK"] img')
    await expect.poll(() => king.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0), { message: name }).toBe(true)
    kings.add((await previewKing(page))!)
  }
  expect(kings.size).toBe(6)
  await chosen(pieceSets(page), 'Letters').click()
  await expect(preview(page).locator('[data-piece="wK"]')).toContainText('K')
})

test('resetting settings drops an unapplied look and restores the default', async ({ page }) => {
  await page.goto('settings')
  await chosen(boards(page), 'Walnut').click()
  await bar(page).getByRole('button', { name: 'Apply' }).click()
  await chosen(boards(page), 'Tournament Blue').click()
  await page.getByRole('button', { name: 'Reset settings' }).click()
  await expect(bar(page)).toBeHidden()
  await expect(preview(page)).toContainText('Classic Green board, Classic Staunton pieces, in use')
})

test('the old names ember and foundry still give a working board and pieces', async ({ page }) => {
  await stored(page, { board: 'ember', pieces: 'foundry' })
  await page.goto('settings')
  await expect(preview(page)).toContainText('Classic Green board, Classic Staunton pieces, in use')
  await expect(chosen(boards(page), 'Classic Green')).toHaveAttribute('aria-pressed', 'true')
  await expect(chosen(pieceSets(page), 'Classic Staunton')).toHaveAttribute('aria-pressed', 'true')
  const staunton = await tileKing(page, 'Classic Staunton')
  await page.goto('analysis')
  expect(await boardColour(page)).toBe(DARK.green)
  expect(await boardKing(page)).toBe(staunton)
})

// These renames do not land on the default board, so they fail if the renaming is lost.
for (const [old, label, colour] of [
  ['harbor', 'Tournament Blue', DARK.blue],
  ['steel', 'Slate', DARK.slate],
] as const) {
  test(`the old board name ${old} becomes ${label}, and other settings stay`, async ({ page }) => {
    await stored(page, { board: old, pieces: 'classic', theme: 'light', showCoordinates: false })
    await page.goto('settings')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await expect(chosen(boards(page), label)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('switch', { name: /Show coordinates/ })).not.toBeChecked()
    await page.goto('analysis')
    expect(await boardColour(page)).toBe(colour)
  })
}

test('old names are rewritten the next time a setting changes', async ({ page }) => {
  await stored(page, { board: 'ember', pieces: 'foundry' })
  await page.goto('settings')
  await page.getByText('Move sounds').click()
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('foundychess:settings')!)))
    .toMatchObject({ board: 'green', pieces: 'staunton', soundEffects: false })
})

test('unknown or damaged stored settings fall back to the defaults', async ({ page }) => {
  await stored(page, { board: 'neon', pieces: 42, theme: 'sepia' })
  await page.goto('settings')
  await expect(preview(page)).toContainText('Classic Green board, Classic Staunton pieces, in use')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.evaluate(() => localStorage.setItem('foundychess:settings', '{not json'))
  await page.reload()
  await expect(preview(page)).toContainText('Classic Green board, Classic Staunton pieces, in use')
})
