import { readFileSync } from 'node:fs'
import { board, expect, importPgn, OPERA, placement, SCHOLAR, test, type } from './fixtures'
import type { Page } from '@playwright/test'

// Positions and games going in and out. An invalid FEN in the address is covered by board.spec.ts.

const FEN = 'r3k2r/8/8/8/4p3/8/3P4/R3K2R w KQkq - 0 1'
const PLACED = 'r3k2r/8/8/8/4p3/8/3P4/R3K2R'

/** Keeps the real clipboard out of it: what the page copies is collected on the window instead. */
async function fakeClipboard(page: Page, refuse = false) {
  await page.addInitScript((fail) => {
    const copied: string[] = []
    Object.assign(window, { copied })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (text: string) => (fail ? Promise.reject(new Error('denied')) : Promise.resolve(void copied.push(text))) },
    })
  }, refuse)
}
const copied = (page: Page) => page.evaluate(() => (window as unknown as { copied: string[] }).copied.at(-1))

async function fenForm(page: Page, fen: string) {
  await page.goto('import')
  await page.getByRole('tab', { name: /^FEN/ }).click()
  await page.getByRole('tabpanel').getByRole('textbox').fill(fen)
}

async function openText(page: Page, text: string) {
  await page.getByRole('button', { name: 'Open', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(text)
  await dialog.getByRole('button', { name: 'Open', exact: true }).click()
}

async function download(page: Page, button: string) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()])
  return { name: file.suggestedFilename(), text: readFileSync(await file.path(), 'utf8') }
}

test('a FEN from the import page opens in analysis', async ({ page }) => {
  await fenForm(page, FEN)
  await page.getByRole('tabpanel').getByRole('button', { name: 'Analyze', exact: true }).click()
  await expect(page).toHaveURL(/\/analysis\?fen=/)
  await expect(board(page)).toHaveAttribute('data-fen', FEN)
})

test('a FEN from the import page can be played on from', async ({ page }) => {
  await fenForm(page, FEN)
  await page.getByRole('button', { name: 'Play from here' }).click()
  await expect(page).toHaveURL(/\/play\?fen=/)
  await page.getByText('Two players').click()
  await page.getByRole('button', { name: 'Start game' }).click()
  await expect.poll(() => placement(page)).toBe(PLACED)
})

test('the import page explains a bad FEN and stays put', async ({ page }) => {
  await fenForm(page, '8/8/8/8/8/8/8/4K3 w - - 0 1')
  await page.getByRole('tabpanel').getByRole('button', { name: 'Analyze', exact: true }).click()
  await expect(page.getByRole('tabpanel').getByRole('alert')).toContainText(/king/i)
  await expect(page).toHaveURL(/\/import/)
})

test('the Open dialog reads a FEN, and refuses a broken one without closing', async ({ page }) => {
  await page.goto('analysis')
  await openText(page, '8/8/8/8/8/8/8/8 w - - 0 1')
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await page.getByRole('dialog').getByRole('textbox').fill(FEN)
  await page.getByRole('dialog').getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(board(page)).toHaveAttribute('data-fen', FEN)
})

test('Copy FEN and Copy PGN give the position and the game on the board', async ({ page }) => {
  await fakeClipboard(page)
  await page.goto('analysis')
  await type(page, 'e4', 'c5', 'Nf3')
  await page.getByRole('button', { name: 'Copy FEN' }).click()
  await expect(page.getByText('FEN copied')).toBeVisible()
  expect(await copied(page)).toBe(await board(page).getAttribute('data-fen'))
  await page.getByRole('button', { name: 'Copy PGN' }).click()
  await expect(page.getByText('PGN copied')).toBeVisible()
  expect(await copied(page)).toContain('1. e4 c5 2. Nf3')
})

test('a refused clipboard is reported', async ({ page }) => {
  await fakeClipboard(page, true)
  await page.goto('analysis')
  await page.getByRole('button', { name: 'Copy FEN' }).click()
  await expect(page.getByText('Your browser did not allow copying.')).toBeVisible()
})

test('the downloaded PGN opens again as the same game', async ({ page }) => {
  await page.goto('analysis')
  await type(page, 'e4', 'c5', 'Nf3', 'd6')
  const position = await placement(page)
  const file = await download(page, 'Download PGN')
  expect(file.name).toMatch(/\.pgn$/)
  expect(file.text).toContain('1. e4 c5 2. Nf3 d6')
  await page.getByRole('button', { name: 'Clear board' }).click()
  await openText(page, file.text)
  await page.locator('body').press('ArrowDown')
  await expect.poll(() => placement(page)).toBe(position)
})

test('a PGN from a set-up position keeps that position', async ({ page }) => {
  await page.goto(`analysis?fen=${encodeURIComponent(FEN)}`)
  await type(page, 'd4')
  const file = await download(page, 'Download PGN')
  expect(file.text).toContain(`[FEN "${FEN}"]`)
  expect(file.text).toContain('[SetUp "1"]')
  expect(file.text).toContain('1. d4')
})

test('an imported game downloads under the players’ names', async ({ page }) => {
  await importPgn(page, OPERA)
  await expect(page).toHaveURL(/\/analysis\?game=/)
  const file = await download(page, 'Download PGN')
  expect(file.name).toBe('Paul_Morphy-vs-Duke_Karl.pgn')
  expect(file.text).toContain('[White "Paul Morphy"]')
  expect(file.text).toContain('17. Rd8# 1-0')
})

test('the library exports every game into one PGN file', async ({ page }) => {
  await importPgn(page, `${OPERA}\n\n${SCHOLAR}`)
  await expect(page.getByText('2 games added.')).toBeVisible()
  await page.goto('library')
  await expect(page.getByText('Anna').first()).toBeVisible()
  const file = await download(page, 'Export PGN')
  expect(file.name).toBe('foundychess-games.pgn')
  expect(file.text.match(/\[White "/g)).toHaveLength(2)
  expect(file.text).toContain('17. Rd8#')
  expect(file.text).toContain('4. Qxf7#')
})
