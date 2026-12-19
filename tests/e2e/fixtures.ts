import { test as base, expect, type Page } from '@playwright/test'

export const MASTERS = {
  white: 60, draws: 80, black: 60,
  moves: [
    { uci: 'e2e4', san: 'e4', averageRating: 2400, white: 40, draws: 50, black: 30 },
    { uci: 'd2d4', san: 'd4', averageRating: 2400, white: 20, draws: 30, black: 30 },
  ],
}

/** Replaces outside services with fixed answers and fails a test on any page error. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = []
      page.on('pageerror', (error) => problems.push(error.message))
      page.on('console', (message) => message.type() === 'error' && !message.text().startsWith('Failed to load resource') && problems.push(message.text()))
      await page.route('https://explorer.lichess.org/masters**', (route) => route.fulfill({ json: MASTERS, headers: { 'Access-Control-Allow-Origin': '*' } }))
      await page.route('https://explorer.lichess.org/lichess**', (route) => route.fulfill({ status: 401, body: '', headers: { 'Access-Control-Allow-Origin': '*' } }))
      await page.route('https://tablebase.lichess.org/**', (route) => route.abort())
      await use(problems)
      expect(problems).toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

export const board = (page: Page) => page.getByTestId('board').first()
export const square = (page: Page, name: string) => board(page).locator(`[data-square="${name}"]`)
export const placement = async (page: Page) => (await board(page).getAttribute('data-fen'))!.split(' ')[0]

/** Clicks from one square to another, the way most people move. */
export async function move(page: Page, from: string, to: string) {
  await square(page, from).click()
  await square(page, to).click()
}

/** Drags with the mouse in small steps, because a drag only starts after some movement. */
export async function drag(page: Page, from: string, to: string) {
  const center = async (name: string) => {
    const box = (await square(page, name).boundingBox())!
    return [box.x + box.width / 2, box.y + box.height / 2] as const
  }
  const [startX, startY] = await center(from)
  const [endX, endY] = await center(to)
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(endX, endY, { steps: 12 })
  await page.mouse.up()
}

export async function type(page: Page, ...moves: string[]) {
  const input = page.getByLabel('Type a move')
  for (const san of moves) {
    await expect(input).toBeEnabled()
    await input.fill(san)
    await input.press('Enter')
    await expect(input).toHaveValue('')
  }
}

export const OPERA = `[Event "Paris"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`
export const SCHOLAR = `[Event "Casual"]
[Date "2026.05.01"]
[White "Anna"]
[Black "Paul Morphy"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`

export async function importPgn(page: Page, pgn: string, name = '') {
  await page.goto('import')
  await page.getByText('PGN', { exact: true }).click()
  await page.getByLabel('PGN text').fill(pgn)
  await page.getByLabel(/Your name in these games/).fill(name)
  await page.getByRole('button', { name: 'Import', exact: true }).click()
}
