import AxeBuilder from '@axe-core/playwright'
import { expect, importPgn, OPERA, SCHOLAR, test } from './fixtures'
import type { Page } from '@playwright/test'

// accessibility.spec.ts scans every page empty. These scan the states that only exist with data:
// the overview of a used library, and settings with a look waiting to be applied.

async function violations(page: Page) {
  await page.waitForLoadState('networkidle')
  // Colours are read while they are at rest, not half way through a transition.
  await page.waitForTimeout(600)
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return result.violations.map((violation) => `${violation.id} ${violation.nodes.slice(0, 2).map((node) => node.html.slice(0, 160)).join(' | ')}`)
}

for (const theme of ['dark', 'light'] as const) {
  test.describe(theme, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('foundychess:settings', JSON.stringify({ theme: value })), theme)
    })

    test(`no WCAG A or AA violations on the overview with imported games, ${theme}`, async ({ page }) => {
      await importPgn(page, `${OPERA}\n\n${SCHOLAR}`, 'paul morphy')
      await expect(page.getByText('2 games added.')).toBeVisible()
      await page.goto('')
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      await expect(page.getByTestId('performance')).toContainText('50%')
      expect(await violations(page)).toEqual([])
    })

    test(`no WCAG A or AA violations in settings with an unapplied look, ${theme}`, async ({ page }) => {
      await page.goto('settings')
      await page.getByRole('group', { name: 'Board', exact: true }).getByRole('button', { name: 'Walnut' }).click()
      await expect(page.getByRole('group', { name: 'Unapplied board and pieces' })).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      expect(await violations(page)).toEqual([])
    })
  })
}
