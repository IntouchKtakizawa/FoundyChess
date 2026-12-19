import { expect, importPgn, placement, SCHOLAR, test, type } from './fixtures'

const ENDING = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'
const saved = (page: import('@playwright/test').Page) => expect(page.getByText('Saved to your library.')).toBeVisible()

test('a game from a position survives a reload, and a running game is not lost to a link', async ({ page }) => {
  await page.goto(`play?fen=${encodeURIComponent(ENDING)}`)
  await page.getByText('Two players').click()
  await page.getByRole('button', { name: 'Start game' }).click()
  await type(page, 'e4', 'Ke7')
  const position = await placement(page)
  await page.reload()
  await expect.poll(() => placement(page)).toBe(position)

  await page.goto(`play?fen=${encodeURIComponent(ENDING)}`)
  await page.getByRole('button', { name: 'Start game' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Continue it' }).click()
  await expect.poll(() => placement(page)).toBe(position)
})

test('returning to a finished game does not undo edits or a deletion', async ({ page }) => {
  await page.goto('play')
  await page.getByText('Two players').click()
  await page.getByRole('button', { name: 'Start game' }).click()
  await type(page, 'f3', 'e5', 'g4', 'Qh4')
  await saved(page)

  const stored = () =>
    page.evaluate(
      () =>
        new Promise<{ pgn: string; deleted?: boolean; updatedAt: number }[]>((resolve) => {
          const open = indexedDB.open('foundychess:guest')
          open.onsuccess = () => {
            const all = open.result.transaction('games').objectStore('games').getAll()
            all.onsuccess = () => resolve(all.result)
          }
        }),
    )
  const before = await stored()
  expect(before).toHaveLength(1)
  await page.goto('library')
  await page.goto('play')
  await saved(page)
  await page.waitForTimeout(500)
  expect(await stored()).toEqual(before)
})

test('analyzing a game again keeps your side and asks before notes are replaced', async ({ page }) => {
  await importPgn(page, SCHOLAR, 'Anna')
  await expect(page.getByLabel('Your side in this game')).toHaveValue('w')
  const paste = async (pgn: string) => {
    await page.goto('analysis')
    await page.getByRole('button', { name: 'Open', exact: true }).click()
    await page.getByRole('dialog').getByRole('textbox').first().fill(pgn)
    await page.getByRole('dialog').getByRole('button', { name: 'Open', exact: true }).click()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
  }
  await paste(SCHOLAR)
  await expect(page.getByLabel('Your side in this game')).toHaveValue('w')
  await paste(SCHOLAR.replace('3. Bc4', '3. Bc4 {Threatens mate.}'))
  await page.getByRole('dialog').getByRole('button', { name: 'Replace' }).click()
  await expect(page.getByLabel('Your side in this game')).toHaveValue('w')
  await page.goto('statistics')
  await expect(page.getByTestId('result-summary')).toContainText('1 finished game')
})
