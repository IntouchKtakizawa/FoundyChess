import { expect, test, type } from './fixtures'
import type { Page } from '@playwright/test'

// The reduced-motion setting. classification.spec.ts covers what the system preference does to a
// reviewed game; here are the switch, live moves and CSS. Each "nothing moves" check has a control
// with motion on, or it would also pass if nothing were ever drawn.

const badge = (page: Page) => page.locator('[data-square-badge="e4"]')
const effects = (page: Page) => page.locator('[data-effect]')

async function playE4(page: Page) {
  await page.goto('analysis')
  await type(page, 'e4')
  await expect(badge(page)).toBeVisible({ timeout: 20_000 })
}

/** The longest transition or animation on any element, in seconds. */
const longest = (page: Page) =>
  page.evaluate(() =>
    Math.max(
      ...[...document.querySelectorAll('*')].flatMap((element) => {
        const style = getComputedStyle(element)
        return `${style.transitionDuration},${style.animationDuration}`.split(',').map((value) => parseFloat(value) || 0)
      }),
    ),
  )

test('with motion on, a classified move is animated', async ({ page }) => {
  await playE4(page)
  await expect(effects(page)).toHaveCount(1)
  await expect(page.locator('html')).not.toHaveAttribute('data-reduce-motion', /.*/)
  expect(await longest(page)).toBeGreaterThan(0.05)
})

test('the Reduce motion switch stops the effects and stays on after a reload', async ({ page }) => {
  await page.goto('settings')
  const toggle = page.getByRole('switch', { name: /Reduce motion/ })
  await page.getByText('Reduce motion', { exact: true }).click()
  await expect(toggle).toBeChecked()
  await expect(page.locator('html')).toHaveAttribute('data-reduce-motion', '')
  await page.reload()
  await expect(toggle).toBeChecked()
  await expect(page.locator('html')).toHaveAttribute('data-reduce-motion', '')
  expect(await longest(page)).toBeLessThan(0.001)

  await playE4(page)
  await expect(effects(page)).toHaveCount(0)

  await page.goto('settings')
  await page.getByText('Reduce motion', { exact: true }).click()
  await expect(toggle).not.toBeChecked()
  await expect(page.locator('html')).not.toHaveAttribute('data-reduce-motion', /.*/)
})

test('the system preference also stops CSS transitions without the setting', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('settings')
  await expect(page.getByRole('switch', { name: /Reduce motion/ })).not.toBeChecked()
  expect(await longest(page)).toBeLessThan(0.001)
})

for (const reduceMotion of [false, true]) {
  test(`a live brilliant move ${reduceMotion ? 'is named but not celebrated with' : 'is celebrated without'} Reduce motion`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.addInitScript((value) => {
      localStorage.setItem('foundychess:settings', JSON.stringify({ reduceMotion: value, engineDepth: 14 }))
      // The burst is short, so every appearance is recorded rather than looked for afterwards.
      new MutationObserver(() => {
        if (document.querySelector('[data-testid="brilliant-burst"]')) Object.assign(window, { burstSeen: true })
      }).observe(document, { childList: true, subtree: true })
    }, reduceMotion)
    await page.goto(`analysis?fen=${encodeURIComponent('r3r1k1/pp3pbp/1qp3p1/2B5/2BP2b1/Q1n2N2/P4PPP/3R1K1R b - - 5 17')}`)
    await type(page, 'Be6')
    await expect(page.locator('[data-square-badge="e6"]')).toHaveAttribute('data-kind', 'brilliant', { timeout: 30_000 })
    // The celebration waits for the search to finish.
    await expect(page.getByRole('region', { name: 'Engine' })).toContainText('Depth 14', { timeout: 30_000 })
    await page.waitForTimeout(1000)
    expect(await page.evaluate(() => Boolean((window as unknown as { burstSeen?: boolean }).burstSeen))).toBe(!reduceMotion)
  })
}
