import { expect, test, type Page } from '@playwright/test'

function trackErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

test('home shows five disciplines, stats and no console errors', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Основы топонимики' })).toBeVisible()
  for (const t of ['Геоэкологическое нормирование и экспертиза', 'География туризма', 'География населения с основами демографии', 'Дистанционное зондирование Земли'])
    await expect(page.getByRole('heading', { name: t })).toBeVisible()
  await expect(page.getByText('0 из 375')).toBeVisible()
  await expect(page.getByText('25 билетов · 75 вопросов').first()).toBeVisible()
  expect(errors).toEqual([])
})

test('all questions: expand answer, mark studied, persists after reload', async ({ page }) => {
  await page.goto('./#/d/toponymics/questions')
  const first = page.getByRole('button', { name: /Предмет и место топонимики/ })
  await first.click()
  await expect(page.locator('.answer').first()).toContainText('Топонимика')
  await page.getByRole('button', { name: 'Отметить изученным' }).first().click()
  await expect(page.getByRole('button', { name: 'Изучено' }).first()).toBeVisible()
  await page.reload()
  await page.goto('./#/')
  await expect(page.getByText('1 из 375')).toBeVisible()
})

test('ticket navigation chips and ticket deep link', async ({ page }) => {
  await page.goto('./#/d/remote-sensing/ticket/7')
  await expect(page.getByRole('heading', { name: 'Билет № 7' })).toBeVisible()
  await expect(page.locator('ol > li')).toHaveCount(3)
  await page.getByRole('link', { name: 'Билет 8' }).click()
  await expect(page.getByRole('heading', { name: 'Билет № 8' })).toBeVisible()
  await page.goto('./#/d/remote-sensing/questions?t=20')
  await expect(page.locator('#ticket-20')).toBeInViewport({ timeout: 5000 })
})

test('question page: tabs, favorite, prev/next, share link', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const errors = trackErrors(page)
  await page.goto('./#/d/population/q/t1-q1')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('География населения и демография')
  await page.getByRole('radio', { name: 'Конспект' }).click()
  await expect(page.getByText('Краткий конспект')).toBeVisible()
  await expect(page.getByText('Тезисы для устного ответа')).toBeVisible()
  await page.getByRole('radio', { name: /Карточки/ }).click()
  await expect(page.getByText('Тренировать карточки')).toBeVisible()
  await page.getByRole('button', { name: 'Добавить в избранное' }).click()
  await page.getByRole('button', { name: 'Поделиться ссылкой' }).click()
  await expect(page.getByText('Ссылка скопирована')).toBeVisible()
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  expect(clip).toContain('#/d/population/q/t1-q1')
  await page.getByRole('button', { name: 'Следующий вопрос' }).click()
  await expect(page).toHaveURL(/t1-q2$/)
  await page.goto('./#/favorites')
  await expect(page.getByText('География населения и демография: объект и предмет')).toBeVisible()
  expect(errors).toEqual([])
})

test('images open in a zoomable lightbox', async ({ page }) => {
  await page.goto('./#/d/toponymics/q/t1-q2')
  const img = page.locator('.answer img').first()
  await img.scrollIntoViewIfNeeded()
  await expect(img).toBeVisible()
  expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(100)
  await img.click()
  const dlg = page.getByRole('dialog')
  await expect(dlg).toBeVisible()
  await dlg.getByRole('button', { name: 'Увеличить' }).click()
  await expect(dlg.getByRole('button', { name: 'Сбросить масштаб' })).toHaveText('140%')
  await page.keyboard.press('Escape')
  await expect(dlg).toBeHidden()
})

test('formulas render with KaTeX', async ({ page }) => {
  await page.goto('./#/d/geoecology/q/q2')
  await expect(page.locator('.answer .katex').first()).toBeVisible()
  await page.getByRole('radio', { name: 'Конспект' }).click()
  await expect(page.locator('.katex-display').first()).toBeVisible()
})

test('global search finds titles and answer text with word forms', async ({ page }) => {
  await page.goto('./#/search')
  await page.getByPlaceholder('Термин, название, фраза из ответа…').fill('Экибастуз')
  await expect(page.getByText(/Найдено: \d+/)).toBeVisible()
  await expect(page.locator('main a[href*="#/d/"]').first()).toBeVisible()
  await page.getByPlaceholder('Термин, название, фраза из ответа…').fill('топонимов')
  await expect(page.locator('mark.hl').first()).toBeVisible()
  await page.getByRole('radio', { name: 'ДЗЗ' }).click()
  await page.getByPlaceholder('Термин, название, фраза из ответа…').fill('NDVI')
  await expect(page.getByText(/Найдено/)).toBeVisible()
  const first = page.locator('main ul a').first()
  await expect(first).toHaveAttribute('href', /remote-sensing/)
  await first.click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('flashcards: flip, grade, state persisted', async ({ page }) => {
  await page.goto('./#/d/tourism/cards')
  await page.getByRole('button', { name: 'Начать' }).click()
  await page.getByRole('button', { name: 'Показать ответ' }).click()
  await page.getByRole('button', { name: /^Знаю/ }).click()
  await expect(page.getByText(/Карточка 2 из/)).toBeVisible()
  await page.keyboard.press('Space')
  await page.keyboard.press('1')
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('examprep-v1')!).state.cards)
  expect(Object.keys(stored).length).toBe(2)
  await page.getByRole('button', { name: 'Завершить' }).click()
  await expect(page.getByText('Изучаются')).toBeVisible()
})

async function answerCurrent(page: Page) {
  const card = page.locator('main')
  const input = card.getByPlaceholder('Введите ответ')
  if (await input.count()) return input.fill('ответ')
  const selects = card.locator('select')
  const n = await selects.count()
  if (n) {
    for (let i = 0; i < n; i++) {
      const opts = await selects.nth(i).locator('option:not([disabled])').all()
      for (const o of opts) {
        const v = await o.getAttribute('value')
        if (v) {
          await selects.nth(i).selectOption(v)
          break
        }
      }
    }
    return
  }
  const radio = card.getByRole('radio').first()
  if (await radio.count()) return radio.click()
  const cbs = card.getByRole('checkbox')
  await cbs.nth(0).click()
  await cbs.nth(1).click()
}

test('test mode: run 10 items, results, history and mistakes', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto('./#/d/geoecology/test')
  await page.getByRole('radio', { name: '10' }).click()
  await page.getByRole('button', { name: /^Начать/ }).click()
  for (let i = 0; i < 10; i++) {
    await expect(page.getByText(`Задание ${i + 1} из 10`)).toBeVisible()
    await answerCurrent(page)
    await page.getByRole('button', { name: 'Проверить' }).click()
    await expect(page.getByRole('status').filter({ hasText: /Верно|Неверно/ })).toBeVisible()
    await page.getByRole('button', { name: /Следующее задание|Завершить тест/ }).click()
  }
  await expect(page.getByRole('button', { name: 'Новый тест' })).toBeVisible()
  const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('examprep-v1')!).state.testHistory)
  expect(hist.length).toBe(1)
  expect(hist[0].total).toBe(10)
  if (hist[0].correct < 10) {
    await expect(page.getByText('Разбор ошибок')).toBeVisible()
    await page.getByRole('button', { name: 'Новый тест' }).click()
    await page.getByRole('button', { name: /Работа над ошибками/ }).click()
    await expect(page.getByRole('button', { name: /^Начать/ })).toBeEnabled()
  }
  expect(errors).toEqual([])
})

test('exam simulation: draw ticket, prepare, reveal, self-grade', async ({ page }) => {
  await page.goto('./#/d/toponymics/exam')
  await page.getByRole('radio', { name: '5', exact: true }).click()
  await page.getByRole('button', { name: 'Вытянуть билет' }).click()
  await expect(page.getByText('Экзаменационный билет')).toBeVisible()
  await expect(page.getByText(/^\d+:\d\d$/)).toBeVisible()
  await page.getByPlaceholder('План ответа (черновик)…').first().fill('план')
  await page.getByRole('button', { name: 'Готов отвечать' }).click()
  const reveal = page.getByRole('button', { name: 'Показать эталонный ответ' })
  await expect(reveal).toHaveCount(3)
  await reveal.first().click()
  await expect(page.getByText('Ключевые тезисы')).toBeVisible()
  for (const g of ['Отлично', 'Частично', 'Не ответил']) await page.getByRole('radio', { name: g }).nth(['Отлично', 'Частично', 'Не ответил'].indexOf(g)).click()
  await page.getByRole('button', { name: 'Завершить экзамен' }).click()
  await expect(page.getByText('Ориентировочная оценка по самооценке')).toBeVisible()
  await expect(page.getByRole('button', { name: /Повторить сложные/ })).toBeVisible()
})

test('list discipline exam builds a training set; quick review renders', async ({ page }) => {
  await page.goto('./#/d/tourism/exam')
  await expect(page.getByText('формируется тренировочный набор')).toBeVisible()
  await page.getByRole('button', { name: 'Сформировать набор' }).click()
  await expect(page.getByText('Тренировочный набор')).toBeVisible()
  await page.goto('./#/d/tourism/review')
  await expect(page.locator('article').first()).toBeVisible()
  expect(await page.locator('article').count()).toBe(75)
})

test('progress: export, reset with confirmation, import', async ({ page }) => {
  await page.goto('./#/d/population/q/t2-q1')
  await page.getByRole('button', { name: 'Отметить изученным' }).click()
  await page.goto('./#/progress')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Экспортировать прогресс' }).click()])
  const path = await download.path()
  await page.getByRole('button', { name: 'Сбросить весь прогресс' }).click()
  await expect(page.getByRole('dialog')).toContainText('Отменить это действие нельзя')
  await page.getByRole('dialog').getByRole('button', { name: 'Сбросить' }).click()
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('examprep-v1')!).state.studied).length)).toBe(0)
  await page.locator('input[type=file]').setInputFiles(path!)
  await page.getByRole('dialog').getByRole('button', { name: 'Импортировать' }).click()
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('examprep-v1')!).state.studied).length)).toBe(1)
})

test('theme toggle switches dark class and persists', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('./')
  const btn = page.getByRole('button', { name: /Тема:/ })
  await btn.click() // system -> light
  await btn.click() // light -> dark
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
})

test('unknown routes show not-found pages', async ({ page }) => {
  await page.goto('./#/nope')
  await expect(page.getByText('Страница не найдена')).toBeVisible()
  await page.goto('./#/d/unknown')
  await expect(page.getByText('Дисциплина не найдена')).toBeVisible()
  await page.goto('./#/d/toponymics/q/t99-q9')
  await expect(page.getByText('Вопрос не найден')).toBeVisible()
})

test('internal links on hub pages all resolve', async ({ page }) => {
  const seen = new Set<string>()
  for (const start of ['./', './#/d/toponymics', './#/d/geoecology', './#/d/population/questions', './#/progress']) {
    await page.goto('about:blank')
    await page.goto(start)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('main a[href^="#/d/"]').first()).toBeVisible()
    for (const h of await page.locator('a[href^="#/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!))) seen.add(h)
  }
  expect(seen.size).toBeGreaterThan(80)
  const sample = [...seen]
  for (const h of sample) {
    await page.goto('./' + h)
    await expect(page.locator('main')).not.toContainText(/не найден|Что-то пошло не так/, { timeout: 8000 })
  }
})

test('range inputs in test setup accept typed numbers (clamped on blur)', async ({ page }) => {
  await page.goto('./#/d/geoecology/test')
  await page.getByRole('button', { name: /Диапазон вопросов/ }).click()
  const to = page.getByLabel('По номер')
  await to.fill('')
  await to.pressSequentially('20')
  await expect(to).toHaveValue('20')
  const from = page.getByLabel('С номера')
  await from.fill('')
  await from.pressSequentially('15')
  await from.blur()
  await expect(from).toHaveValue('15')
  await to.fill('999')
  await to.blur()
  await expect(to).toHaveValue('75')
})

test('search follows URL changes while on the search page', async ({ page }) => {
  await page.goto('./#/search?q=' + encodeURIComponent('климат'))
  await expect(page.getByText(/Найдено:/)).toBeVisible()
  await page.goto('./#/search?q=' + encodeURIComponent('перепись населения'))
  await expect(page.getByRole('searchbox').or(page.locator('input[type=search], main input').first())).toHaveValue('перепись населения')
  await expect(page.locator('main mark').first()).toContainText(/перепис/i)
})

test('toponym associations: mode page, filters, self-check, question block and card deck', async ({ page }) => {
  const errors = trackErrors(page)
  await page.goto('./#/d/toponymics')
  await page.getByRole('link', { name: /Ассоциации/ }).first().click()
  await expect(page).toHaveURL(/\/mnemonics$/)
  const count = page.getByText(/\d+ топоним(а|ов)?$/)
  const num = async () => Number((await count.textContent())!.match(/\d+/)![0])
  await expect.poll(num).toBeGreaterThan(100)
  const total = await num()
  await page.getByRole('button', { name: 'Европа', exact: true }).click()
  await expect.poll(num).toBeLessThan(total)
  expect(await num()).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'только для запоминания' }).click()
  await expect(page.locator('main').getByText('только для запоминания', { exact: true }).nth(1)).toBeVisible()
  await page.getByRole('button', { name: 'Все типы' }).click()
  await page.getByRole('radio', { name: 'Проверь себя' }).click()
  const reveal = page.getByRole('button', { name: 'Что означает?' })
  const before = await reveal.count()
  await reveal.first().click()
  await expect(reveal).toHaveCount(before - 1)
  await page.getByPlaceholder('Найти топоним или страну').fill('Исланд')
  await expect(page.getByRole('heading', { name: 'Исландия' })).toBeVisible()
  // block on the question page
  await page.goto('./#/d/toponymics/q/t25-q2')
  await page.getByRole('radio', { name: 'Конспект' }).click()
  await expect(page.getByText('Ассоциации для запоминания')).toBeVisible()
  // card deck
  await page.goto('./#/d/toponymics/cards')
  await page.getByRole('button', { name: /^Ассоциации/ }).click()
  await page.getByRole('button', { name: /^Начать/ }).first().click()
  await expect(page.getByText(/Что означает топоним/).first()).toBeVisible()
  // other disciplines have no associations mode
  await page.goto('./#/d/geoecology')
  await expect(page.getByRole('navigation', { name: 'Режимы обучения' }).getByRole('link', { name: /Ассоциации/ })).toHaveCount(0)
  expect(errors).toEqual([])
})
