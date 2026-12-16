import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Page } from '../components/Layout'
import { EmptyState, Segmented, Spinner } from '../components/ui'
import { useIndex } from '../lib/data'
import { highlight, searchAll, type Hit } from '../lib/search'
import { escapeHtml, plural } from '../lib/utils'

export default function Search() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const [disc, setDisc] = useState(params.get('d') ?? 'all')
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const index = useIndex()
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    document.title = 'Поиск — ExamPrep'
    if (!params.get('q')) input.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // follow external URL changes (e.g. a link to #/search?q=… while already on this page)
  const urlQ = params.get('q') ?? ''
  const urlD = params.get('d') ?? 'all'
  const lastUrl = useRef({ q: urlQ, d: urlD })
  useEffect(() => {
    if (urlQ !== lastUrl.current.q || urlD !== lastUrl.current.d) {
      lastUrl.current = { q: urlQ, d: urlD }
      if (urlQ !== q.trim()) setQ(urlQ)
      if (urlD !== disc) setDisc(urlD)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQ, urlD])

  useEffect(() => {
    const t = setTimeout(() => {
      const query = q.trim()
      lastUrl.current = { q: query, d: disc }
      setParams(query ? { q: query, ...(disc !== 'all' ? { d: disc } : {}) } : {}, { replace: true })
      if (query.length < 2) {
        setHits(null)
        return
      }
      setLoading(true)
      searchAll(query, disc === 'all' ? undefined : disc)
        .then((h) => {
          setHits(h)
          setErr(null)
        })
        .catch((e: Error) => setErr(e.message))
        .finally(() => setLoading(false))
    }, 180)
    return () => clearTimeout(t)
  }, [q, disc, setParams])

  const colors = new Map(index.data?.map((d) => [d.id, d.color]))

  return (
    <Page>
      <h1 className="mb-4 text-2xl font-semibold tracking-tight">Поиск</h1>
      <div className="sticky top-14 z-20 -mx-4 bg-bg/90 px-4 pt-1 pb-3 backdrop-blur-md">
        <label className="relative block">
          <span className="sr-only">Поисковый запрос</span>
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
          <input
            ref={input}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Термин, название, фраза из ответа…"
            className="h-13 w-full rounded-2xl border border-line bg-surface pr-4 pl-12 text-[1.05rem] shadow-card outline-none placeholder:text-faint focus:border-accent"
            enterKeyHint="search"
          />
        </label>
        <div className="mt-2.5 overflow-x-auto scrollbar-none">
          <Segmented
            ariaLabel="Дисциплина"
            value={disc}
            onChange={setDisc}
            options={[{ value: 'all', label: 'Все' }, ...(index.data ?? []).map((d) => ({ value: d.id, label: d.short }))]}
          />
        </div>
      </div>

      {err && <p className="mt-4 text-bad">{err}</p>}
      {loading && !hits && <Spinner />}
      {!q.trim() && (
        <EmptyState icon="search" title="Поиск по всем дисциплинам">
          Ищет по названиям вопросов и полному тексту оригинальных ответов. Учитываются словоформы: «топонимы» найдёт и «топонимов».
        </EmptyState>
      )}
      {hits && q.trim().length >= 2 && (
        <div className="mt-2">
          <p className="mb-3 text-sm text-muted" aria-live="polite">
            {hits.length ? `Найдено: ${hits.length}${hits.length >= 60 ? '+' : ''} ${plural(hits.length, 'вопрос', 'вопроса', 'вопросов')}` : ''}
          </p>
          {hits.length === 0 ? (
            <EmptyState icon="search" title="Ничего не найдено">
              Попробуйте другую формулировку или более короткий запрос.
            </EmptyState>
          ) : (
            <ul className="space-y-2.5">
              {hits.map((h) => (
                <li key={h.disc + h.qid}>
                  <Link to={`/d/${h.disc}/q/${h.qid}`} className="block rounded-2xl border border-line bg-surface p-4 transition-all hover:border-line-strong hover:shadow-card">
                    <div className="mb-1 flex items-center gap-2 text-xs font-medium text-muted">
                      <span className="h-2 w-2 rounded-full" style={{ background: colors.get(h.disc) }} />
                      {h.discTitle} · {h.qid.startsWith('t') ? h.qid.replace(/^t(\d+)-q(\d+)$/, 'билет $1, вопрос $2') : `вопрос ${h.qid.slice(1)}`}
                    </div>
                    <div className="font-semibold leading-snug" dangerouslySetInnerHTML={{ __html: highlight(escapeHtml(h.title), q) }} />
                    <p className="mt-1.5 line-clamp-3 text-sm text-ink-2" dangerouslySetInnerHTML={{ __html: highlight(escapeHtml(h.snippet), q) }} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Page>
  )
}
