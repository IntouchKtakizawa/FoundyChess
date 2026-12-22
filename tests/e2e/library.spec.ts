import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { reviewedMove, storedGame, storedReview } from '../helpers'
import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'

// Finding, sorting, selecting and exporting games. The games and the review are made up for the test.

const DAY = 86_400_000
const START = Date.UTC(2026, 3, 1, 12)
const cp = (value: number) => ({ kind: 'cp' as const, cp: value })
const pgn = (index: number) => `[White "Tester"]\n[Black "Rival${index}"]\n[Result "${index % 2 ? '1-0' : '0-1'}"]\n\n1. f3 e5 2. g4 Qh4# ${index % 2 ? '1-0' : '0-1'}`
const GAMES = Array.from({ length: 6 }, (_, position) => {
  const index = position + 1
  return storedGame({
    id: `lichess-test${index}`,
    source: 'lichess',
    pgn: pgn(index),
    white: 'Tester',
    black: `Rival${index}`,
    whiteRating: 1500,
    blackRating: 1300 + index * 100,
    result: index % 2 ? '1-0' : '0-1',
    userSide: 'w',
    playedAt: START + index * DAY,
    plies: 4,
    speed: index < 4 ? 'blitz' : 'rapid',
  })
})
const REVIEW = storedReview({
  id: 'review-1',
  gameId: 'lichess-test2',
  engine: 'Stockfish 19',
  depth: 13,
  whiteAccuracy: 41.5,
  blackAccuracy: 99,
  moves: [
    reviewedMove({ ply: 1, side: 'w', san: 'f3', uci: 'f2f3', score: cp(-64), classification: 'inaccuracy', bestUci: 'e2e4', bestSan: 'e4', bestLine: ['e4', 'e5'] }),
    reviewedMove({ ply: 2, side: 'b', san: 'e5', uci: 'e7e5', score: cp(-70), classification: 'best', bestUci: 'e7e5', bestSan: 'e5', bestLine: ['e5'] }),
    reviewedMove({ ply: 3, side: 'w', san: 'g4', uci: 'g2g4', score: { kind: 'mate', moves: 1, winner: 'b' }, classification: 'blunder', bestUci: 'e2e4', bestSan: 'e4', bestLine: ['e4'] }),
    reviewedMove({ ply: 4, side: 'b', san: 'Qh4#', uci: 'd8h4', score: { kind: 'mate', moves: 0, winner: 'b' }, classification: 'best', bestUci: 'd8h4', bestSan: 'Qh4#', bestLine: ['Qh4#'] }),
  ],
})

async function openLibrary(page: Page, address = 'library') {
  const backup = { format: 'foundychess-backup', version: 1, exportedAt: new Date(START).toISOString(), data: { games: GAMES, reviews: [REVIEW] } }
  await page.goto('settings')
  await page.getByLabel('Backup file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) })
  await expect(page.getByText('7 records restored')).toBeVisible()
  await page.goto(address)
  await expect(list(page)).toBeVisible()
}
const list = (page: Page) => page.getByTestId('game-list')
const field = (page: Page) => page.getByRole('searchbox', { name: 'Search games' })
const rows = (page: Page) => list(page).locator('tbody tr')
const names = (page: Page) => rows(page).getByRole('link').allTextContents()
const wide = (page: Page) => page.setViewportSize({ width: 1440, height: 900 })
async function download(page: Page, name: string) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()])
  return { name: file.suggestedFilename(), text: readFileSync(await file.path(), 'utf8') }
}

test('typed terms filter the games, are explained, and live in the address', async ({ page }) => {
  await wide(page)
  await openLibrary(page)
  await expect(rows(page)).toHaveCount(6)
  await field(page).fill('result:loss opp:>1550 colour')
  await expect(rows(page)).toHaveCount(0)
  await field(page).fill('result:loss opp:>1550 colr:white')
  await expect.poll(() => names(page)).toEqual(['Rival6', 'Rival4'])
  // An unknown term is reported and does not empty the list.
  await expect(page.getByRole('status', { name: 'Search terms not applied' })).toContainText('colr:white')
  await expect(page).toHaveURL(/[?&]q=result/)
  await page.reload()
  await expect.poll(() => names(page)).toEqual(['Rival6', 'Rival4'])
  await page.getByRole('list', { name: 'Active filters' }).getByRole('button').nth(1).click()
  await expect(rows(page)).toHaveCount(3)
})

test('the controls write the same terms', async ({ page }) => {
  await wide(page)
  await openLibrary(page)
  await page.getByRole('button', { name: /^Filters/ }).click()
  await page.getByLabel('Opponent rating, lowest').fill('1600')
  await page.getByRole('combobox', { name: /^Time control/ }).selectOption('rapid')
  await expect.poll(() => names(page)).toEqual(['Rival6', 'Rival5', 'Rival4'])
  await expect(field(page)).toHaveValue(/opp:\S*1600\S* speed:rapid/)
  await page.getByLabel('Review state').selectOption('reviewed')
  await expect(page.getByText('No games match these filters.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear search and filters' }).click()
  await expect(rows(page)).toHaveCount(6)
})

test('a column heading sorts, and says so', async ({ page }) => {
  await wide(page)
  await openLibrary(page)
  const heading = page.getByRole('columnheader', { name: 'Rating' })
  await heading.getByRole('button').click()
  await expect(heading).toHaveAttribute('aria-sort', 'descending')
  await expect.poll(() => names(page)).toEqual(['Rival6', 'Rival5', 'Rival4', 'Rival3', 'Rival2', 'Rival1'])
  await heading.getByRole('button').click()
  await expect(heading).toHaveAttribute('aria-sort', 'ascending')
  await expect.poll(async () => (await names(page))[0]).toBe('Rival1')
  await page.getByRole('columnheader', { name: 'Accuracy' }).getByRole('button').click()
  // Games without a review come last, whichever way it is sorted.
  await expect.poll(async () => (await names(page))[0]).toBe('Rival2')
})

test('a selection is exported and deleted, and comes back with its review', async ({ page }) => {
  await wide(page)
  await openLibrary(page)
  await page.getByRole('checkbox', { name: 'Select Tester vs Rival2' }).check()
  await page.getByRole('checkbox', { name: 'Select Tester vs Rival4' }).click({ modifiers: ['Shift'] })
  await expect(page.getByText('3 selected')).toBeVisible()
  const plain = await download(page, 'Export selected')
  expect(plain.text.match(/\[White "/g)).toHaveLength(3)
  expect(plain.text).not.toContain('%eval')

  await page.getByRole('button', { name: 'Delete selected' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete 3 games?' })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(rows(page)).toHaveCount(6)
  await page.getByRole('button', { name: 'Delete selected' }).click()
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect.poll(() => names(page)).toEqual(['Rival6', 'Rival5', 'Rival1'])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(rows(page)).toHaveCount(6)
  await expect(rows(page).filter({ hasText: 'Rival2' })).toContainText('41.5')
})

test('what the filters hide is not part of the selection', async ({ page }) => {
  await wide(page)
  await openLibrary(page)
  await page.getByRole('checkbox', { name: 'Select all 6 games shown by the filters' }).check()
  await field(page).fill('vs:rival3')
  await expect(page.getByText('1 selected')).toBeVisible()
  const file = await download(page, 'Export selected')
  expect(file.text.match(/\[White "/g)).toHaveLength(1)
})

test('the annotated export carries the review, only for the reviewed game', async ({ page }) => {
  await wide(page)
  await openLibrary(page)
  const file = await download(page, 'Export annotated')
  expect(file.name).toBe('foundychess-games-annotated.pgn')
  expect(file.text.match(/\[White "/g)).toHaveLength(6)
  expect(file.text.match(/\[Annotator "/g)).toHaveLength(1)
  expect(file.text).toContain('Stockfish 19, depth 13')
  expect(file.text).toContain('[%eval -0.64]')
  expect(file.text).toMatch(/2\. g4 \$4/)
  // One evaluation for each reviewed move that did not end the game.
  expect(file.text.match(/%eval/g)).toHaveLength(3)
})

test('a phone shows the list, and a saved layout is respected', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await openLibrary(page)
  await expect(list(page).getByRole('table')).toHaveCount(0)
  await expect(list(page).getByRole('listitem')).toHaveCount(6)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
  await wide(page)
  await expect(rows(page)).toHaveCount(6)
  await page.getByRole('button', { name: 'Compact list' }).click()
  await page.reload()
  await expect(list(page).getByRole('listitem')).toHaveCount(6)
  await expect(list(page).getByRole('table')).toHaveCount(0)
})

for (const theme of ['dark', 'light'] as const) {
  test(`no WCAG A or AA violations in the table with filters open, ${theme}`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('foundychess:settings', JSON.stringify({ theme: value })), theme)
    await wide(page)
    await openLibrary(page, 'library?q=result%3Aloss+nope%3A1')
    await page.getByRole('button', { name: /^Filters/ }).click()
    await page.getByRole('button', { name: 'Search syntax' }).click()
    await page.getByRole('checkbox', { name: 'Select Tester vs Rival2' }).check()
    // Colours are read while they are at rest, not half way through a transition.
    await page.waitForTimeout(600)
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(result.violations.map((violation) => `${violation.id} ${violation.nodes[0]?.html.slice(0, 160)}`)).toEqual([])
  })
}
