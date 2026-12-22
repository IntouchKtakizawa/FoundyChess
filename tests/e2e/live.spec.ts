import { board, drag, expect, move, OPERA, importPgn, placement, square, test, type } from './fixtures'
import type { Page } from '@playwright/test'

/** Records what the page tells Stockfish, and can delay every answer to imitate a slow device. */
async function watchEngine(page: Page, delay = 0) {
  await page.addInitScript((ms) => {
    const sent: string[] = []
    Object.assign(window, { sentToEngine: sent })
    const Original = window.Worker
    window.Worker = class extends Original {
      override postMessage(message: unknown) {
        sent.push(String(message))
        super.postMessage(message)
      }
      override set onmessage(handler: ((event: MessageEvent) => void) | null) {
        super.onmessage = handler && ms ? (event: MessageEvent) => setTimeout(() => handler.call(this, event), ms) : handler
      }
    }
  }, delay)
}
const positionsSent = (page: Page) =>
  page.evaluate(() => (window as unknown as { sentToEngine: string[] }).sentToEngine.filter((line) => line.startsWith('position')).length)

const bar = (page: Page) => page.getByTestId('eval-bar').and(page.locator(':visible'))
const commentary = (page: Page) => page.getByTestId('commentary')
const sheet = (page: Page) => page.getByTestId('move-sheet')
const judged = (page: Page, text: string | RegExp) => expect(commentary(page)).toContainText(text, { timeout: 20_000 })
/** Arrow keys move the cursor while the move field has the focus. */
const stopTyping = (page: Page) => page.getByLabel('Type a move').blur()
/** Waits until Stockfish gets no new positions, and returns how many it got. */
async function settledSearches(page: Page) {
  let searches = -1
  await expect.poll(async () => { const last = searches; searches = await positionsSent(page); return searches > 0 && searches === last }, { intervals: [2500], timeout: 25_000 }).toBe(true)
  return searches
}
const idle = (page: Page) => expect(bar(page)).not.toHaveAttribute('data-pending', /.+/, { timeout: 20_000 })

test('every move is classified and explained without a click, for both sides', async ({ page }) => {
  await page.goto('analysis')
  await type(page, 'e4')
  await judged(page, '1. e4')
  await expect(sheet(page).getByRole('button', { name: 'e4, Book' })).toBeVisible({ timeout: 20_000 })
  await type(page, 'f6', 'd4')
  await type(page, 'g5')
  await expect(sheet(page).getByRole('button', { name: 'g5, Blunder' })).toBeVisible({ timeout: 20_000 })
  await judged(page, 'Qh5#')
  await expect(page.locator('[data-square-badge="g5"]')).toHaveAttribute('data-kind', 'blunder')
  await type(page, 'Qh5')
  await expect(sheet(page).getByRole('button', { name: 'Qh5#, Best' })).toBeVisible()
  await expect(bar(page)).toContainText('1-0')
})

test('rapid moves end on the analysis of the last position, also with a slow engine', async ({ page }) => {
  await watchEngine(page, 350)
  await page.goto('analysis')
  await type(page, 'e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7')
  await stopTyping(page)
  for (const key of ['ArrowLeft', 'ArrowLeft', 'ArrowLeft']) await page.keyboard.press(key)
  await expect(commentary(page)).toContainText('3... Nd4')
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight']) await page.keyboard.press(key)
  // The evaluation of an earlier position must never be shown as the current one.
  await expect(commentary(page)).toContainText('5. Nxf7')
  await expect(sheet(page).getByRole('button', { name: /^Nxf7, (Mistake|Blunder)/ })).toBeVisible({ timeout: 30_000 })
  await judged(page, '5. Nxf7')
  await idle(page)
  await expect(bar(page)).toContainText(/^-/)
})

test('the bar keeps its evaluation until the next one is ready', async ({ page }) => {
  await watchEngine(page, 1500)
  await page.goto(`analysis?fen=${encodeURIComponent('6k1/5ppp/8/8/8/8/5PPP/3QR1K1 w - - 0 1')}`)
  await idle(page)
  const shares = await page.evaluateHandle(() => {
    const seen: string[] = []
    const bar = [...document.querySelectorAll('[data-testid="eval-bar"]')].find((element) => element.getClientRects().length)!
    new MutationObserver(() => seen.push((bar.firstElementChild as HTMLElement).style.transform)).observe(bar, { subtree: true, attributes: true, characterData: true })
    return seen
  })
  await type(page, 'h3')
  await expect(bar(page)).toHaveAttribute('data-pending', 'true')
  await expect(bar(page)).toHaveAttribute('aria-label', /^Previous evaluation/)
  await idle(page)
  const values = (await shares.jsonValue()).map((value) => Number(/[\d.]+/.exec(value)![0]))
  // White is winning before and after: the bar may not pass through the middle.
  expect(Math.min(...values)).toBeGreaterThan(0.9)
})

test('picking up a piece and putting it back does not disturb the analysis', async ({ page }) => {
  await watchEngine(page)
  await page.goto('analysis')
  await expect(page.getByRole('region', { name: 'Engine' })).toContainText(/Depth \d+/, { timeout: 20_000 })
  const searches = await settledSearches(page)
  const before = await bar(page).getAttribute('aria-label')
  const fen = await placement(page)
  await drag(page, 'e2', 'e2')
  await drag(page, 'e2', 'e5')
  await square(page, 'g1').hover()
  await page.mouse.down()
  await page.mouse.move(10, 10, { steps: 8 })
  await page.mouse.up()
  expect(await placement(page)).toBe(fen)
  expect(await positionsSent(page)).toBe(searches)
  await expect(bar(page)).not.toHaveAttribute('data-pending', /.+/)
  expect(await bar(page).getAttribute('aria-label')).toMatch(/^Evaluation/)
  expect(before).toMatch(/^Evaluation/)
  await drag(page, 'e2', 'e4')
  await judged(page, '1. e4')
})

test('variations keep their own classes, and known positions are not searched again', async ({ page }) => {
  await watchEngine(page)
  await page.addInitScript(() => localStorage.setItem('foundychess:settings', JSON.stringify({ engineDepth: 14 })))
  await page.goto('analysis')
  const panel = page.getByRole('region', { name: 'Engine' })
  const done = () => expect(panel).toContainText('Depth 14', { timeout: 20_000 })
  await type(page, 'f3', 'e5')
  await type(page, 'g4')
  await expect(sheet(page).getByRole('button', { name: 'g4, Blunder' })).toBeVisible({ timeout: 20_000 })
  await stopTyping(page)
  await page.keyboard.press('ArrowLeft')
  await type(page, 'e4')
  await judged(page, '2. e4')
  await expect(page.locator('[data-square-badge="e4"]')).toBeVisible({ timeout: 20_000 })
  await done()
  await expect(sheet(page).getByRole('button', { name: 'g4, Blunder' })).toBeVisible()
  // Everything is known now: going back and forth needs no new search.
  const searches = await settledSearches(page)
  await sheet(page).getByRole('button', { name: 'g4, Blunder' }).click()
  await expect(page.locator('[data-square-badge="g4"]')).toHaveAttribute('data-kind', 'blunder')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-square-badge="g4"]')).toBeVisible()
  expect(await positionsSent(page)).toBe(searches)
})

test('undo and redo show the analysis of the position on the board', async ({ page }) => {
  await page.goto(`analysis?fen=${encodeURIComponent('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1')}`)
  await move(page, 'h2', 'h3')
  await expect(page.locator('[data-square-badge="h3"]')).toHaveAttribute('data-kind', 'missed', { timeout: 20_000 })
  await judged(page, 'Ra8#')
  await page.getByRole('button', { name: /undo/i }).click()
  await expect(page.locator('[data-square-badge]')).toHaveCount(0)
  await expect(bar(page)).toContainText('M1')
  await page.getByRole('button', { name: /redo/i }).click()
  await expect(page.locator('[data-square-badge="h3"]')).toHaveAttribute('data-kind', 'missed')
})

test('a brilliant sacrifice is recognized live, with Black to move too', async ({ page }) => {
  await page.goto(`analysis?fen=${encodeURIComponent('r3r1k1/pp3pbp/1qp3p1/2B5/2BP2b1/Q1n2N2/P4PPP/3R1K1R b - - 5 17')}`)
  await type(page, 'Be6')
  await expect(page.locator('[data-square-badge="e6"]')).toHaveAttribute('data-kind', 'brilliant', { timeout: 30_000 })
  await judged(page, /queen/)
})

test('a reload analyzes the same position again', async ({ page }) => {
  await importPgn(page, OPERA)
  await page.getByRole('button', { name: 'Last position' }).click()
  await expect(bar(page)).toContainText('1-0')
  await page.goto(`analysis?fen=${encodeURIComponent('4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16')}`)
  await expect(bar(page)).toContainText('M2', { timeout: 20_000 })
  await page.reload()
  await expect(board(page)).toHaveAttribute('data-fen', /^4kb1r/)
  await expect(bar(page)).toContainText('M2', { timeout: 20_000 })
})

test('the engine can be turned off, and stays off after a reload', async ({ page }) => {
  await watchEngine(page)
  await page.goto('analysis')
  const panel = page.getByRole('region', { name: 'Engine' })
  await panel.getByRole('button', { name: 'Stop' }).click()
  await page.reload()
  await expect(panel).toContainText('Off')
  await type(page, 'e4')
  await expect(commentary(page)).toContainText('Turn on the engine')
  expect(await positionsSent(page)).toBe(0)
})
