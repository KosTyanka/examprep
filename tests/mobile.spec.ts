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
  './#/d/toponymics/exam',
  './#/d/geoecology/test',
  './#/d/tourism/questions',
  './#/d/toponymics/mnemonics',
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
    // body has overflow-x: hidden, so also look for visible elements clipped at the right edge
    // (ignoring content of horizontal scrollers, which is reachable by scrolling)
    const clipped = await page.evaluate(() => {
      const out: string[] = []
      const inScroller = (el: Element) => {
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const ox = getComputedStyle(p).overflowX
          if ((ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth) return true
        }
        return false
      }
      for (const el of document.querySelectorAll('main *, header *')) {
        const r = el.getBoundingClientRect()
        if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue
        if (el.closest('[aria-hidden="true"], .katex-mathml')) continue // decorative / screen-reader-only
        if (r.right > window.innerWidth + 1 && !inScroller(el)) out.push(`${el.tagName.toLowerCase()}.${(el.className || '').toString().slice(0, 40)} right=${Math.round(r.right)}`)
      }
      return out.slice(0, 5)
    })
    expect(clipped, clipped.join('\n')).toEqual([])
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
