// Captures screenshots of the main pages at 360/390/768/1440 px into docs/screenshots/.
// Usage: npm run build && npm run screenshots
import { chromium } from '@playwright/test'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const PORT = 4174
const BASE = `http://localhost:${PORT}/`
const OUT = 'docs/screenshots'
const WIDTHS = [360, 390, 768, 1440]

const PAGES = [
  { name: 'home', url: '' },
  { name: 'discipline', url: '#/d/population' },
  { name: 'questions', url: '#/d/toponymics/questions' },
  { name: 'question', url: '#/d/remote-sensing/q/t3-q2' },
  { name: 'question-formulas', url: '#/d/geoecology/q/q2' },
  { name: 'ticket', url: '#/d/toponymics/ticket/7' },
  { name: 'review', url: '#/d/tourism/review' },
  { name: 'mnemonics', url: '#/d/toponymics/mnemonics' },
  { name: 'cards', url: '#/d/geoecology/cards', act: async (p) => { await p.getByRole('button', { name: /^Начать/ }).first().click(); await p.waitForTimeout(300) } },
  { name: 'test', url: '#/d/population/test', act: async (p) => { await p.getByRole('button', { name: /^Начать/ }).click(); await p.waitForTimeout(300) } },
  { name: 'exam', url: '#/d/toponymics/exam' },
  { name: 'search', url: '#/search?q=' + encodeURIComponent('рекреационная нагрузка') },
  { name: 'progress', url: '#/progress' },
]

function localChromium() {
  if (process.env.PW_CHROMIUM) return process.env.PW_CHROMIUM
  const root = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'ms-playwright') : ''
  if (!root || !existsSync(root)) return undefined
  for (const dir of readdirSync(root).filter((d) => d.startsWith('chromium-')).sort().reverse())
    for (const sub of ['chrome-win64', 'chrome-win']) {
      const exe = join(root, dir, sub, 'chrome.exe')
      if (existsSync(exe)) return exe
    }
}

async function waitServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(BASE)).ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error('preview server did not start')
}

mkdirSync(OUT, { recursive: true })
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { shell: true, stdio: 'ignore' })
try {
  await waitServer()
  const executablePath = process.env.CI ? undefined : localChromium()
  const browser = await chromium.launch(executablePath ? { executablePath } : {})
  for (const theme of ['light', 'dark']) {
    for (const w of theme === 'light' ? WIDTHS : [390, 1440]) {
      const mobile = w < 768
      const ctx = await browser.newContext({
        viewport: { width: w, height: mobile ? 800 : w === 768 ? 1024 : 900 },
        deviceScaleFactor: mobile ? 2 : 1,
        isMobile: mobile,
        hasTouch: mobile,
        colorScheme: theme,
      })
      const page = await ctx.newPage()
      for (const pg of theme === 'light' ? PAGES : PAGES.filter((p) => ['home', 'question', 'cards'].includes(p.name))) {
        await page.goto('about:blank')
        await page.goto(BASE + pg.url)
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(400)
        if (pg.act) await pg.act(page)
        const file = join(OUT, `${pg.name}-${w}${theme === 'dark' ? '-dark' : ''}.png`)
        await page.screenshot({ path: file })
        console.log(file)
      }
      await ctx.close()
    }
  }
  await browser.close()
} finally {
  // kill the whole process tree first (npx -> node vite), then the shell itself
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
  server.kill()
}
