import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './fixtures'

const GROUPS = [
  ['', 'play', 'analysis', 'puzzles'],
  ['openings', 'training', 'training?section=endgames&id=rook-lucena', 'training?section=calculation'],
  ['statistics', 'profile', 'settings', 'import', 'library'],
]

for (const theme of ['dark', 'light'] as const) {
  for (const routes of GROUPS) {
    test(`no WCAG A or AA violations, ${theme}: ${routes.map((route) => route || 'overview').join(', ')}`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('foundychess:settings', JSON.stringify({ theme: value })), theme)
      const found: string[] = []
      for (const route of routes) {
        await page.goto(route)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await page.waitForLoadState('networkidle')
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
        for (const violation of violations) found.push(`${route || 'overview'}: ${violation.id} ${violation.nodes.slice(0, 2).map((node) => node.html.slice(0, 160)).join(' | ')}`)
      }
      expect(found).toEqual([])
    })
  }
}
