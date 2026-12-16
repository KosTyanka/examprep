import MiniSearch from 'minisearch'
import { loadIndex, loadSearch } from './data'

/* ---------- Russian Snowball (Porter) stemmer, compact implementation ---------- */
const VOWELS = /[аеиоуыэюя]/
const PERFECTIVE = /((ив|ивши|ившись|ыв|ывши|ывшись)|((?<=[ая])(в|вши|вшись)))$/
const REFLEXIVE = /(с[яь])$/
const ADJECTIVE = /(ее|ие|ые|ое|ими|ыми|ей|ий|ый|ой|ем|им|ым|ом|его|ого|ему|ому|их|ых|ую|юю|ая|яя|ою|ею)$/
const PARTICIPLE = /((ивш|ывш|ующ)|((?<=[ая])(ем|нн|вш|ющ|щ)))$/
const VERB =
  /((ила|ыла|ена|ейте|уйте|ите|или|ыли|ей|уй|ил|ыл|им|ым|ен|ило|ыло|ено|ят|ует|уют|ит|ыт|ены|ить|ыть|ишь|ую|ю)|((?<=[ая])(ла|на|ете|йте|ли|й|л|ем|н|ло|но|ет|ют|ны|ть|ешь|нно)))$/
const NOUN =
  /(а|ев|ов|ие|ье|е|иями|ями|ами|еи|ии|и|ией|ей|ой|ий|й|иям|ям|ием|ем|ам|ом|о|у|ах|иях|ях|ы|ь|ию|ью|ю|ия|ья|я)$/
const DERIVATIONAL = /[^аеиоуыэюя][аеиоуыэюя]+[^аеиоуыэюя]+[аеиоуыэюя].*ость?$/
const SUPERLATIVE = /(ейше|ейш)$/

export function stemRu(word: string): string {
  const w = word.toLowerCase().replace(/ё/g, 'е')
  if (!/[а-я]/.test(w) || w.length < 4) return w
  const m = VOWELS.exec(w)
  if (!m) return w
  const pre = w.slice(0, m.index + 1)
  let rv = w.slice(m.index + 1)
  const before = rv
  rv = rv.replace(PERFECTIVE, '')
  if (rv === before) {
    rv = rv.replace(REFLEXIVE, '')
    const r2 = rv.replace(ADJECTIVE, '')
    if (r2 !== rv) rv = r2.replace(PARTICIPLE, '')
    else {
      const r3 = rv.replace(VERB, '')
      rv = r3 !== rv ? r3 : rv.replace(NOUN, '')
    }
  }
  rv = rv.replace(/и$/, '')
  if (DERIVATIONAL.test(rv)) rv = rv.replace(/ость?$/, '')
  rv = rv.replace(/ь$/, '')
  rv = rv.replace(SUPERLATIVE, '').replace(/нн$/, 'н')
  return pre + rv
}

export function tokenize(s: string) {
  return s.toLowerCase().replace(/ё/g, 'е').match(/[a-zа-я0-9әғқңөұүһі]+/gi) ?? []
}

/* ---------- Global search over all disciplines (loaded lazily on first use) ---------- */
export interface Hit {
  disc: string
  discTitle: string
  qid: string
  title: string
  score: number
  snippet: string
}

interface Doc {
  key: string
  disc: string
  qid: string
  title: string
  text: string
}

let enginePromise: Promise<{ ms: MiniSearch<Doc>; docs: Map<string, Doc>; titles: Map<string, string> }> | null = null

function processTerm(t: string) {
  const s = t.toLowerCase().replace(/ё/g, 'е')
  if (s.length < 2) return null
  return stemRu(s)
}

export function getEngine() {
  if (!enginePromise) {
    enginePromise = (async () => {
      const index = await loadIndex()
      const titles = new Map(index.map((d) => [d.id, d.short]))
      const parts = await Promise.all(index.map((d) => loadSearch(d.id).then((docs) => docs.map((x) => ({ ...x, disc: d.id })))))
      const ms = new MiniSearch<Doc>({
        idField: 'key',
        fields: ['title', 'text'],
        storeFields: ['disc', 'qid', 'title'],
        tokenize: (s) => tokenize(s),
        processTerm,
        searchOptions: { boost: { title: 3 }, prefix: (t) => t.length > 3, fuzzy: (t) => (t.length > 6 ? 0.15 : 0), combineWith: 'AND' },
      })
      const docs = new Map<string, Doc>()
      for (const part of parts)
        for (const d of part) {
          const doc = { key: `${d.disc}/${d.id}`, disc: d.disc, qid: d.id, title: d.title, text: d.text }
          docs.set(doc.key, doc)
        }
      await ms.addAllAsync([...docs.values()], { chunkSize: 50 })
      return { ms, docs, titles }
    })()
    enginePromise.catch(() => (enginePromise = null))
  }
  return enginePromise
}

export function makeSnippet(text: string, query: string, len = 220) {
  const qStems = tokenize(query).map((t) => stemRu(t)).filter((s) => s.length >= 2)
  const words = text.split(/(\s+)/)
  let pos = -1
  let acc = 0
  const lower = words.map((w) => w.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9әғқңөұүһі-]/gi, ''))
  for (let i = 0; i < words.length; i++) {
    if (lower[i] && qStems.some((s) => lower[i].startsWith(s))) {
      pos = acc
      break
    }
    acc += words[i].length
  }
  const start = Math.max(0, pos < 0 ? 0 : pos - 70)
  let snip = text.slice(start, start + len)
  if (start > 0) snip = '…' + snip.replace(/^\S*\s/, '')
  if (start + len < text.length) snip = snip.replace(/\s\S*$/, '') + '…'
  return snip
}

export function highlight(escaped: string, query: string) {
  const qStems = [...new Set(tokenize(query).map((t) => stemRu(t)).filter((s) => s.length >= 2))]
  if (!qStems.length) return escaped
  const re = new RegExp(`(^|[^a-zа-яё0-9])((?:${qStems.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/е/g, '[её]')).join('|')})[a-zа-яё0-9-]*)`, 'gi')
  return escaped.replace(re, '$1<mark class="hl">$2</mark>')
}

export async function searchAll(query: string, disc?: string, limit = 60): Promise<Hit[]> {
  const q = query.trim()
  if (q.length < 2) return []
  const { ms, docs, titles } = await getEngine()
  let res = ms.search(q, disc ? { filter: (r) => r.disc === disc } : undefined)
  if (!res.length) res = ms.search(q, { combineWith: 'OR', ...(disc ? { filter: (r) => r.disc === disc } : {}) })
  return res.slice(0, limit).map((r) => {
    const d = docs.get(r.id as string)!
    return { disc: d.disc, discTitle: titles.get(d.disc) ?? d.disc, qid: d.qid, title: d.title, score: r.score, snippet: makeSnippet(d.text, q) }
  })
}
