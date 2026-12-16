import { expect, test } from '@playwright/test'

const PAGES = [
  './',
  './#/d/toponymics',
  './#/d/toponymics/questions',
  './#/d/toponymics/q/t9-q2',
  './#/d/geoecology/q/q2',
  './#/d/tourism/q/q10',
  './#/d/remote-sensing/ticket/3',
  './#/d/population/review',
  './#/d/population/cards',
  './#/d/remote-sensing/test',
  './#/d/geoecology/exam',
  './#/search?q=туризм',
  './#/progress',
]

for (const p of PAGES) {
  test(`no horizontal overflow at 360px: ${p}`, async ({ page }) => {
    await page.goto(p)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(300)
    const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
    expect(sw, `scrollWidth ${sw} > innerWidth ${iw}`).toBeLessThanOrEqual(iw)
  })
}

test('bottom navigation and touch targets on mobile', async ({ page }) => {
  await page.goto('./')
  const nav = page.getByRole('navigation', { name: 'Нижняя навигация' })
  await expect(nav).toBeVisible()
  for (const a of await nav.getByRole('link').all()) {
    const b = await a.boundingBox()
    expect(b!.height).toBeGreaterThanOrEqual(44)
  }
  await nav.getByRole('link', { name: 'Поиск' }).click()
  await expect(page).toHaveURL(/#\/search/)
})

test('wide tables scroll inside their container on mobile', async ({ page }) => {
  await page.goto('./#/d/remote-sensing/q/t1-q2')
  await page.waitForLoadState('networkidle')
  const wraps = page.locator('.table-wrap')
  if (await wraps.count()) {
    const ok = await wraps.evaluateAll((ws) => ws.every((w) => w.getBoundingClientRect().right <= window.innerWidth + 1))
    expect(ok).toBeTruthy()
  }
})
