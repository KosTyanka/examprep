import { expect, test } from '@playwright/test'

// Integrity of the published static data (what the site actually serves).
interface Meta { id: string; questions: number; tickets: number; cards: number; tests: number; structure: string }

test('index lists five disciplines with expected structure', async ({ request }) => {
  const idx = await (await request.get('data/index.json')).json()
  const ds: Meta[] = idx.disciplines
  expect(ds.map((d) => d.id).sort()).toEqual(['geoecology', 'population', 'remote-sensing', 'toponymics', 'tourism'])
  for (const d of ds) {
    expect(d.questions).toBe(75)
    expect(d.tickets).toBe(d.structure === 'tickets' ? 25 : 0)
    expect(d.cards).toBeGreaterThan(200)
    expect(d.tests).toBeGreaterThan(300)
  }
})

for (const disc of ['toponymics', 'geoecology', 'tourism', 'population', 'remote-sensing']) {
  test(`content, study and tests are consistent: ${disc}`, async ({ request }) => {
    const content = await (await request.get(`data/${disc}/content.json`)).json()
    const study = await (await request.get(`data/${disc}/study.json`)).json()
    const tests = await (await request.get(`data/${disc}/tests.json`)).json()
    const search = await (await request.get(`data/${disc}/search.json`)).json()
    const ids = content.questions.map((q: { id: string }) => q.id)
    expect(new Set(ids).size).toBe(ids.length) // no duplicates
    expect(search.length).toBe(ids.length)
    // tickets: sequential, 3 questions each, every question in exactly one ticket
    if (content.structure === 'tickets') {
      expect(content.tickets.map((t: { n: number }) => t.n)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1))
      const inTickets = content.tickets.flatMap((t: { questions: string[] }) => t.questions)
      expect(inTickets.sort()).toEqual([...ids].sort())
      for (const t of content.tickets) expect(t.questions.length).toBe(3)
    } else {
      expect(content.questions.map((q: { n: number }) => q.n)).toEqual(Array.from({ length: 75 }, (_, i) => i + 1))
    }
    for (const q of content.questions) {
      expect(q.title.length, q.id).toBeGreaterThan(5)
      expect(q.chars, `${q.id} answer too short`).toBeGreaterThan(150)
      expect(q.html).not.toMatch(/<script|onerror=|javascript:/i)
    }
    // generated materials exist for every question
    expect(Object.keys(study).sort()).toEqual([...ids].sort())
    for (const t of tests) {
      expect(ids).toContain(t.qid)
      if (t.type === 'single') expect(t.answer).toBeLessThan(t.options.length)
      if (t.type === 'multiple') for (const a of t.answer) expect(a).toBeLessThan(t.options.length)
    }
    // every image referenced by an answer is served
    const srcs = new Set<string>()
    for (const q of content.questions) for (const m of q.html.matchAll(/src="([^"]+)"/g)) srcs.add(m[1])
    for (const s of srcs) {
      const r = await request.get(s)
      expect(r.status(), s).toBe(200)
      expect(r.headers()['content-type']).toContain('image/')
    }
  })
}

test('no source documents or personal data are published', async ({ request }) => {
  for (const p of ['pipeline/sources/toponymics.docx', 'data/sources', 'source_extract/doc0.docx']) {
    const r = await request.get(p)
    expect(r.status() === 404 || !(r.headers()['content-type'] ?? '').includes('officedocument')).toBeTruthy()
  }
  for (const disc of ['population', 'geoecology', 'tourism']) {
    const txt = await (await request.get(`data/${disc}/content.json`)).text()
    expect(txt).not.toMatch(/Разработчик билетов|Утверждаю|\/подпись\/|Протокол №/)
  }
})

test('third-party images with unconfirmed rights are withheld from the public build', async ({ request }) => {
  const { readFileSync, readdirSync } = await import('node:fs')
  const withheld = JSON.parse(readFileSync('pipeline/withheld_images.json', 'utf8')).items as { disc: string; sha1: string; qid: string }[]
  for (const w of withheld) {
    expect(readdirSync(`public/data/${w.disc}/img`).some((f) => f.includes(w.sha1))).toBe(false)
    const content = await (await request.get(`data/${w.disc}/content.json`)).json()
    const q = content.questions.find((x: { id: string }) => x.id === w.qid)
    expect(q.html).toContain('class="withheld"')
  }
})

test('tables keep only the first row as a header; no quote blocks inside cells', async ({ request }) => {
  for (const disc of ['toponymics', 'geoecology', 'tourism', 'population', 'remote-sensing']) {
    const content = await (await request.get(`data/${disc}/content.json`)).json()
    for (const q of content.questions as { id: string; html: string }[]) {
      for (const t of q.html.match(/<table[\s\S]*?<\/table>/g) ?? []) {
        expect(t, `${disc}/${q.id}`).not.toMatch(/<t[dh][^>]*>\s*<blockquote/)
        const head = t.match(/<thead>([\s\S]*?)<\/thead>/)?.[1] ?? ''
        expect((head.match(/<tr/g) ?? []).length, `${disc}/${q.id}`).toBeLessThanOrEqual(1)
      }
    }
  }
})

test('toponym associations are well-formed, honest-typed and unique', async ({ request }) => {
  const idx = await (await request.get('data/index.json')).json()
  const topo = idx.disciplines.find((d: { id: string }) => d.id === 'toponymics')
  expect(topo.mnemonics).toBeGreaterThan(100)
  const study = await (await request.get('data/toponymics/study.json')).json()
  const seen = new Set<string>()
  let n = 0
  for (const [qid, m] of Object.entries<{ mnemonics?: { id: string; toponym: string; meaning: string; hook: string; kind: string }[]; cards: { id: string }[] }>(study)) {
    for (const x of m.mnemonics ?? []) {
      n++
      expect(['true', 'sound', 'image']).toContain(x.kind)
      expect(x.meaning.length).toBeGreaterThan(2)
      expect(x.hook.length).toBeLessThanOrEqual(180)
      const k = x.toponym.toLowerCase().replace(/ё/g, 'е')
      expect(seen.has(k), `duplicate ${x.toponym} (${qid})`).toBe(false)
      seen.add(k)
      expect(m.cards.some((c) => c.id === x.id), `card for ${x.id}`).toBe(true)
    }
  }
  expect(n).toBe(topo.mnemonics)
})
