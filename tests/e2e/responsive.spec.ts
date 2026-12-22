import { ROUTE_PATHS } from '../../src/routes'
import { expect, importPgn, OPERA, SCHOLAR, test } from './fixtures'
import type { Page } from '@playwright/test'

// No route may scroll sideways at any common width. mobile.spec.ts checks one phone with an empty
// library; here every route has games to show, and an open game is measured too.

const WIDTHS = [320, 375, 390, 430, 768, 1024, 1440, 1920]

async function overflow(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const extra = document.documentElement.scrollWidth - width
    // Names the widest culprits, so a failure says where to look.
    const culprits = extra
      ? [...document.querySelectorAll('body *')]
          .filter((element) => element.getBoundingClientRect().right > width + 1)
          .slice(0, 5)
          .map((element) => `${element.tagName.toLowerCase()}.${String(element.getAttribute('class')).slice(0, 80)}`)
      : []
    return { extra, culprits }
  })
}

for (const width of WIDTHS) {
  test(`no page scrolls sideways at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width, height: 900 })
    await importPgn(page, `${OPERA}\n\n${SCHOLAR}`, 'paul morphy')
    await expect(page.getByText('2 games added.')).toBeVisible()
    const found: Record<string, unknown> = {}
    const check = async (name: string) => {
      const result = await overflow(page)
      if (result.extra > 0) found[name] = result
    }
    for (const path of ROUTE_PATHS) {
      // Without the slash, so that the address stays under the base path.
      await page.goto(path.slice(1))
      await check(path)
    }
    await page.goto('library')
    await page.getByText('Anna').first().click()
    await expect(page).toHaveURL(/\/analysis\?game=/)
    await expect(page.getByTestId('move-sheet')).toContainText('Qxf7#')
    await check('/analysis with a game')
    expect(found).toEqual({})
  })
}
