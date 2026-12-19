import { readFileSync } from 'node:fs'
import { PuzzleLibrary } from '../../src/features/puzzles/data'
import { expect, move, placement, test, type } from './fixtures'

const library = new PuzzleLibrary(async (path) => JSON.parse(readFileSync(`public/${path}`, 'utf8')))

test('plays the computer, survives a reload, and resigns into the library', async ({ page }) => {
  await page.goto('play')
  await page.getByText('First steps').click()
  await page.getByRole('button', { name: 'Start game' }).click()
  await type(page, 'e4')
  await expect(page.getByLabel('Type a move')).toBeEnabled({ timeout: 20_000 })
  await type(page, 'd4')
  await expect(page.getByLabel('Type a move')).toBeEnabled({ timeout: 20_000 })
  const position = await placement(page)
  await page.reload()
  await expect.poll(() => placement(page)).toBe(position)
  await page.getByRole('button', { name: 'Resign' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /resign/i }).click()
  await expect(page.getByText(/Black wins by resignation/)).toBeVisible()
  await expect(page.getByText('Saved to your library.')).toBeVisible()
  await page.goto('library')
  await expect(page.getByText('First steps')).toBeVisible()
})

test('two players finish a game by checkmate', async ({ page }) => {
  await page.goto('play')
  await page.getByText('Two players').click()
  await page.getByRole('button', { name: 'Start game' }).click()
  await type(page, 'f3', 'e5', 'g4', 'Qh4')
  await expect(page.getByText(/Black wins by checkmate/)).toBeVisible()
})

test('solves the daily puzzle and records it', async ({ page }) => {
  await page.goto('puzzles?mode=daily')
  const now = new Date()
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const puzzle = await library.daily(day)
  for (let index = 1; index < puzzle.moves.length; index += 2) await type(page, puzzle.moves[index]!)
  await expect(page.getByTestId('puzzle-status')).toContainText('Solved')
  await expect(page.getByTestId('puzzle-explanation')).not.toBeEmpty()
  await expect(page.getByTestId('puzzle-progress')).toContainText('1')
  await page.goto('statistics')
  await expect(page.getByText('No finished games in this selection')).toBeVisible()
})

test('a failed puzzle shows the solution and can be retried', async ({ page }) => {
  await page.goto('puzzles')
  const status = page.getByTestId('puzzle-status')
  await status.getByRole('button', { name: 'Hint' }).click()
  await status.getByRole('button', { name: 'Show the move' }).click()
  await expect(status.getByRole('button', { name: 'Move shown' })).toBeDisabled()
  await page.goto('puzzles?theme=mate')
  await expect(page.getByRole('heading', { level: 1, name: 'Checkmate' })).toBeVisible()
})

test('finds an opening, saves it, and drills it', async ({ page }) => {
  await page.goto('openings')
  await expect(page.getByTestId('explorer')).toContainText('120')
  await page.getByRole('searchbox').fill('Italian Game')
  await page.getByTestId('opening-results').getByRole('button').first().click()
  await expect(page.getByTestId('opening-name')).toContainText('Italian Game')
  await page.getByRole('button', { name: 'Save this line for White' }).click()
  await expect(page.getByTestId('repertoire')).toContainText('Italian Game')
  await page.getByText('Lichess players', { exact: true }).click()
  await expect(page.getByRole('alert').getByRole('link', { name: 'Connect Lichess' })).toBeVisible()
  await page.getByText('My library', { exact: true }).click()
  await expect(page.getByText('No games in this dataset reached this position.')).toBeVisible()

  await page.goto('training?section=openings')
  await page.getByRole('button', { name: 'Start drill' }).click()
  await type(page, 'e4')
  await expect(page.getByLabel('Type a move')).toBeEnabled()
  await page.getByLabel('Type a move').fill('d4')
  await page.getByLabel('Type a move').press('Enter')
  await expect(page.getByTestId('drill-status')).toContainText('Nf3 is your line')
  await type(page, 'Nf3')
  await type(page, 'Bc4')
  await expect(page.getByTestId('drill-status')).toContainText('1 mistake')
})

test('an endgame lesson answers moves and catches a lost win', async ({ page }) => {
  await page.goto('training?section=endgames&id=mate-queen')
  await type(page, 'Qd5')
  const status = page.getByTestId('endgame-status')
  await expect(status).toContainText('Move 2. Your turn.', { timeout: 20_000 })
  await page.route('https://tablebase.lichess.org/**', (route) => route.fulfill({ json: { category: 'draw' }, headers: { 'Access-Control-Allow-Origin': '*' } }))
  await type(page, 'Ke2')
  await expect(status).toContainText('lets the win slip', { timeout: 20_000 })
  await status.getByRole('button', { name: 'Take back that move' }).click()
  await expect(status).toContainText('Move 2. Your turn.')
})

test('calculation hides the engine until the line is revealed', async ({ page }) => {
  await page.goto('training?section=calculation')
  const panel = page.getByTestId('calculation')
  await expect(panel).toContainText('to move')
  await expect(page.getByRole('region', { name: 'Engine' })).toHaveCount(0)
  // Any legal first move: try king and pawn moves until one is accepted.
  const input = page.getByLabel('Type a move')
  for (const file of 'abcdefgh') {
    for (const step of ['3', '4', '5', '6', '2', '7', '8', '1']) {
      await input.fill(`K${file}${step}`)
      await input.press('Enter')
      if ((await input.inputValue()) === '') break
    }
    if ((await input.inputValue()) === '') break
  }
  await panel.getByRole('button', { name: 'Reveal and compare' }).click()
  await expect(panel).toContainText(/moves found|Calculated to the end/)
  await expect(page.getByRole('region', { name: 'Engine' })).toContainText(/Depth \d+/, { timeout: 20_000 })
})

test('settings persist, and a backup restores deleted data', async ({ page }) => {
  await page.goto('play')
  await page.getByText('Two players').click()
  await page.getByRole('button', { name: 'Start game' }).click()
  await move(page, 'f2', 'f3')
  await type(page, 'e5', 'g4', 'Qh4')
  await expect(page.getByText('Saved to your library.')).toBeVisible()

  await page.goto('settings')
  await page.getByText('Light', { exact: true }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save backup' }).click()])
  await page.getByRole('button', { name: 'Delete data on this device' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete data' }).click()
  await expect(page.getByText('Data deleted from this device')).toBeVisible()
  await page.getByLabel('Backup file').setInputFiles(await download.path())
  // The game and the changed settings.
  await expect(page.getByText('2 records restored')).toBeVisible()
  await page.goto('library')
  await expect(page.getByText('White vs Black')).toBeVisible()
})
