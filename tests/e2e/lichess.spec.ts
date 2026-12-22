import { expect, test } from './fixtures'
import type { Page, Route } from '@playwright/test'

// Searching a Lichess player's games. Lichess is never contacted: both endpoints are answered here.

const CORS = { 'Access-Control-Allow-Origin': '*' }
const NEWEST = Date.UTC(2026, 5, 1)
const HOUR = 3_600_000

/** One row of the games export. Game 1 is the newest. */
function game(index: number) {
  const id = `game${String(index).padStart(4, '0')}`
  return {
    id,
    variant: 'standard',
    speed: 'blitz',
    rated: true,
    createdAt: NEWEST - index * HOUR,
    players: { white: { user: { name: 'Tester' } }, black: { user: { name: `Rival${index}` } } },
    pgn: `[Event "Rated blitz game"]\n[Site "https://lichess.org/${id}"]\n[Date "2026.05.31"]\n[White "Tester"]\n[Black "Rival${index}"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`,
  }
}
const rows = (from: number, count: number) => Array.from({ length: count }, (_, i) => JSON.stringify(game(from + i))).join('\n') + '\n'

interface Mocks {
  profile?: (route: Route) => Promise<void>
  games?: (route: Route, url: URL) => Promise<void>
}

/** Answers both endpoints and records the addresses asked for, in order. */
async function lichess(page: Page, mocks: Mocks = {}) {
  const asked: URL[] = []
  await page.route('https://lichess.org/api/user/**', async (route) => {
    asked.push(new URL(route.request().url()))
    await (mocks.profile ?? ((r) => r.fulfill({ json: { username: 'Tester', perfs: { blitz: { games: 120, rating: 1850 } } }, headers: CORS })))(route)
  })
  await page.route('https://lichess.org/api/games/user/**', async (route) => {
    const url = new URL(route.request().url())
    asked.push(url)
    await (mocks.games ?? ((r) => r.fulfill({ body: rows(1, 3), contentType: 'application/x-ndjson', headers: CORS })))(route, url)
  })
  return asked
}

const username = (page: Page) => page.getByLabel('Games of a player')
const find = (page: Page) => page.getByRole('button', { name: 'Find games' })
const found = (page: Page) => page.getByRole('button', { name: /^Analyze Tester vs Rival/ })
const panel = (page: Page) => page.getByRole('tabpanel')

async function search(page: Page, name: string) {
  await page.goto('import')
  await username(page).fill(name)
  await find(page).click()
}

test('a search lists ratings and games, and asks for the profile first', async ({ page }) => {
  const asked = await lichess(page)
  await search(page, 'tester')
  const ratings = page.getByRole('region', { name: 'Current Lichess ratings' })
  await expect(ratings).toContainText('Tester')
  await expect(ratings).toContainText('1850')
  await expect(found(page)).toHaveCount(3)
  expect(asked.map((url) => url.pathname)).toEqual(['/api/user/tester', '/api/games/user/tester'])
  expect(asked[1]!.searchParams.get('max')).toBe('30')
  // Fewer games than asked for means there is nothing older.
  await expect(page.getByRole('button', { name: 'Load older games' })).toHaveCount(0)
  await expect(panel(page)).toContainText('No older games.')
})

test('a player who does not exist is named in the error, and no games are asked for', async ({ page }) => {
  const asked = await lichess(page, { profile: (route) => route.fulfill({ status: 404, body: '', headers: CORS }) })
  await search(page, 'ghost')
  await expect(panel(page).getByRole('alert')).toContainText('Lichess has no player called "ghost".')
  expect(asked.map((url) => url.pathname)).toEqual(['/api/user/ghost'])
  await expect(found(page)).toHaveCount(0)
  await expect(find(page)).toBeEnabled()
})

test('a rate limit blocks new searches for a minute, also after a reload', async ({ page }) => {
  await page.clock.install()
  let limited = true
  const asked = await lichess(page, {
    profile: (route) =>
      limited
        ? route.fulfill({ status: 429, body: '', headers: { ...CORS, 'Retry-After': '3', 'Access-Control-Expose-Headers': 'Retry-After' } })
        : route.fulfill({ json: { username: 'Tester' }, headers: CORS }),
  })
  await search(page, 'tester')
  await expect(panel(page).getByRole('alert')).toContainText('Lichess is limiting requests. Wait a minute and try again.')
  await expect(panel(page)).toContainText(/You can try again in (60|5\d) seconds\./)
  await expect(find(page)).toBeDisabled()
  // Enter in the field must not get round the disabled button.
  await username(page).press('Enter')
  expect(asked).toHaveLength(1)
  await page.reload()
  await expect(panel(page)).toContainText(/You can try again in \d+ seconds\./)
  await username(page).fill('tester')
  await expect(find(page)).toBeDisabled()
  limited = false
  await page.clock.fastForward(61_000)
  await expect(find(page)).toBeEnabled()
  await find(page).click()
  await expect(found(page)).toHaveCount(3)
})

test('a rate limit without a readable wait asks for a minute', async ({ page }) => {
  await lichess(page, { games: (route) => route.fulfill({ status: 429, body: '', headers: CORS }) })
  await search(page, 'tester')
  await expect(panel(page).getByRole('alert')).toContainText('Wait a minute and try again.')
  await expect(panel(page)).toContainText(/You can try again in (60|5\d) seconds\./)
  await expect(find(page)).toBeDisabled()
})

test('a player without games gets an empty state, with and without filters', async ({ page }) => {
  const asked = await lichess(page, { games: (route) => route.fulfill({ body: '', contentType: 'application/x-ndjson', headers: CORS }) })
  await search(page, 'tester')
  await expect(panel(page)).toContainText('Tester has no games on Lichess.')
  await expect(found(page)).toHaveCount(0)
  await page.getByText('Filters', { exact: true }).click()
  await page.getByLabel('Time control').selectOption('rapid')
  await find(page).click()
  await expect(panel(page)).toContainText('No games by Tester match these filters.')
  expect(asked.at(-1)!.searchParams.get('perfType')).toBe('rapid')
})

test('load older adds the next page without repeating games', async ({ page }) => {
  const asked = await lichess(page, {
    games: (route, url) =>
      // The second page repeats game 10, as happens when two games share a moment.
      route.fulfill({ body: url.searchParams.has('until') ? rows(10, 4) : rows(1, 10), contentType: 'application/x-ndjson', headers: CORS }),
  })
  await page.goto('import')
  await page.getByLabel('How many').selectOption('10')
  await username(page).fill('tester')
  await find(page).click()
  await expect(found(page)).toHaveCount(10)
  await page.getByRole('button', { name: 'Load older games' }).click()
  await expect(found(page)).toHaveCount(13)
  expect(asked.at(-1)!.searchParams.get('until')).toBe(String(game(10).createdAt - 1))
  expect(asked.at(-1)!.searchParams.get('max')).toBe('10')
  await expect(page.getByRole('button', { name: 'Load older games' })).toHaveCount(0)
  await expect(panel(page)).toContainText('No older games.')
})

test('a failed load older keeps the games already listed', async ({ page }) => {
  await lichess(page, {
    games: (route, url) =>
      url.searchParams.has('until')
        ? route.fulfill({ status: 500, body: '', headers: CORS })
        : route.fulfill({ body: rows(1, 10), contentType: 'application/x-ndjson', headers: CORS }),
  })
  await page.goto('import')
  await page.getByLabel('How many').selectOption('10')
  await username(page).fill('tester')
  await find(page).click()
  await page.getByRole('button', { name: 'Load older games' }).click()
  await expect(panel(page).getByRole('alert')).toContainText('Lichess answered with an error (500).')
  await expect(found(page)).toHaveCount(10)
})

test('a found game opens in analysis and lands in the library', async ({ page }) => {
  await lichess(page)
  await search(page, 'tester')
  await page.getByRole('button', { name: 'Analyze Tester vs Rival2' }).click()
  await expect(page).toHaveURL(/\/analysis\?game=/)
  await expect(page.getByTestId('move-sheet')).toContainText('Qxf7#')
  await expect(page.getByText('Rival2').first()).toBeVisible()
  await expect(page.getByLabel('Your side in this game')).toHaveValue('w')
  await page.goto('library')
  await expect(page.getByText('Rival2').first()).toBeVisible()
})
