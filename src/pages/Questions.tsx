import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AnswerHtml } from '../components/AnswerHtml'
import { DiscGate } from '../components/DiscGate'
import { DiscHeader } from '../components/DiscHeader'
import { Icon } from '../components/Icon'
import { Page } from '../components/Layout'
import { FavButton, ShareButton, StatusDots, StudiedButton } from '../components/QuestionActions'
import { EmptyState, OriginalLabel, Segmented } from '../components/ui'
import { key, useStore } from '../lib/store'
import type { Content, DisciplineMeta, Question } from '../lib/types'
import { cx } from '../lib/utils'

type Filter = 'all' | 'todo' | 'fav'

function Row({ meta, q, open, onToggle }: { meta: DisciplineMeta; q: Question; open: boolean; onToggle: () => void }) {
  return (
    <li id={`q-${q.id}`} className={cx('scroll-mt-32 rounded-2xl border bg-surface transition-shadow', open ? 'border-line-strong shadow-card' : 'border-line')}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 p-4 text-left">
        <span className="mt-0.5 flex h-7 min-w-7 items-center justify-center rounded-lg bg-surface-2 px-1.5 text-sm font-semibold text-ink-2 tabular-nums">
          {q.n}
        </span>
        <span className="min-w-0 flex-1 pt-0.5 leading-snug font-medium">{q.title}</span>
        <StatusDots disc={meta.id} q={q} />
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} className="mt-0.5 shrink-0 text-muted" />
      </button>
      {open && (
        <div className="border-t border-line px-4 pt-4 pb-5 sm:px-6 anim-fade-up">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted">
            <OriginalLabel />
            {q.images > 0 && <span>· {q.images} илл.</span>}
            {q.tables > 0 && <span>· {q.tables} табл.</span>}
          </div>
          <AnswerHtml html={q.html} math={q.math} />
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <StudiedButton disc={meta.id} qid={q.id} />
            <FavButton disc={meta.id} qid={q.id} />
            <ShareButton path={`/d/${meta.id}/q/${q.id}`} title={q.title} />
            <Link to={`/d/${meta.id}/q/${q.id}`} className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-accent hover:bg-accent-soft">
              Конспект и карточки <Icon name="arrow-right" size={16} />
            </Link>
          </div>
        </div>
      )}
    </li>
  )
}

function List({ meta, content }: { meta: DisciplineMeta; content: Content }) {
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>('all')
  const [text, setText] = useState('')
  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    const q = params.get('open')
    return q ? { [q]: true } : {}
  })
  const studied = useStore((s) => s.studied)
  const favs = useStore((s) => s.favorites)

  const visible = useMemo(() => {
    const t = text.trim().toLowerCase().replace(/ё/g, 'е')
    return content.questions.filter((q) => {
      if (filter === 'todo' && studied[key(meta.id, q.id)]) return false
      if (filter === 'fav' && !favs[key(meta.id, q.id)]) return false
      if (t && !q.title.toLowerCase().replace(/ё/g, 'е').includes(t) && !String(q.n).startsWith(t)) return false
      return true
    })
  }, [content, filter, text, studied, favs, meta.id])

  useEffect(() => {
    const t = params.get('t')
    const o = params.get('open')
    const target = t ? `ticket-${t}` : o ? `q-${o}` : null
    if (target) setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }, [params])

  const groups = useMemo(() => {
    if (content.structure === 'tickets') {
      const byT = new Map<number, Question[]>()
      for (const q of visible) byT.set(q.ticket!, [...(byT.get(q.ticket!) ?? []), q])
      return [...byT.entries()].map(([n, qs]) => ({ id: `ticket-${n}`, label: `Билет № ${n}`, chip: String(n), link: `/d/${meta.id}/ticket/${n}`, qs }))
    }
    const out: { id: string; label: string; chip: string; link?: string; qs: Question[] }[] = []
    for (const q of visible) {
      const g = Math.floor((q.n - 1) / 10)
      const id = `group-${g}`
      if (!out.length || out[out.length - 1].id !== id) out.push({ id, label: `Вопросы ${g * 10 + 1}–${g * 10 + 10}`, chip: `${g * 10 + 1}–${g * 10 + 10}`, qs: [] })
      out[out.length - 1].qs.push(q)
    }
    return out
  }, [visible, content.structure, meta.id])

  const allOpen = visible.length > 0 && visible.every((q) => open[q.id])

  return (
    <Page wide>
      <DiscHeader meta={meta} />
      <div className="sticky top-14 z-20 -mx-4 mb-4 border-b border-line/60 bg-bg/90 px-4 pt-1 pb-3 backdrop-blur-md sm:mx-0 sm:rounded-b-2xl sm:px-0">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Фильтр по названию вопроса</span>
            <Icon name="search" size={17} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Найти вопрос по названию или номеру"
              className="h-11 w-full rounded-xl border border-line bg-surface pr-3 pl-9 text-[0.95rem] outline-none placeholder:text-faint focus:border-accent"
            />
          </label>
          <div className="flex min-w-0 gap-2">
            <Segmented
              ariaLabel="Фильтр"
              value={filter}
              onChange={setFilter}
              className="flex-1 sm:flex-none"
              options={[
                { value: 'all', label: 'Все' },
                { value: 'todo', label: 'Не изучено' },
                { value: 'fav', label: '★ Избранное' },
              ]}
            />
            <button
              type="button"
              onClick={() => setOpen(allOpen ? {} : Object.fromEntries(visible.map((q) => [q.id, true])))}
              aria-label={allOpen ? 'Свернуть все' : 'Раскрыть все'}
              title={allOpen ? 'Свернуть все' : 'Раскрыть все'}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-sm font-medium text-ink-2 hover:border-line-strong"
            >
              <Icon name={allOpen ? 'minus' : 'plus'} size={16} />
              <span className="hidden sm:inline">{allOpen ? 'Свернуть' : 'Раскрыть все'}</span>
            </button>
          </div>
        </div>
        {groups.length > 1 && (
          <nav className="mt-2.5 -mb-1 flex gap-1.5 overflow-x-auto pb-1 scrollbar-none" aria-label="Быстрый переход">
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => document.getElementById(g.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="h-8 shrink-0 rounded-lg bg-surface-2 px-2.5 text-xs font-medium text-ink-2 tabular-nums hover:bg-surface-3"
              >
                {content.structure === 'tickets' ? `№ ${g.chip}` : g.chip}
              </button>
            ))}
          </nav>
        )}
      </div>

      {visible.length === 0 ? (
        <EmptyState icon="search" title="Ничего не найдено">
          Измените фильтр или текст поиска.
        </EmptyState>
      ) : (
        <div className="space-y-7">
          {groups.map((g) => (
            <section key={g.id} id={g.id} className="scroll-mt-44">
              <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
                <h2 className="text-sm font-semibold text-muted">{g.label}</h2>
                {g.link && (
                  <Link to={g.link} className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
                    Открыть билет <Icon name="arrow-right" size={14} />
                  </Link>
                )}
              </div>
              <ul className="space-y-2">
                {g.qs.map((q) => (
                  <Row
                    key={q.id}
                    meta={meta}
                    q={q}
                    open={!!open[q.id]}
                    onToggle={() => {
                      setOpen((o) => ({ ...o, [q.id]: !o[q.id] }))
                      if (params.get('open') || params.get('t')) setParams({}, { replace: true })
                    }}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Page>
  )
}

export default function Questions() {
  return <DiscGate title={() => 'Все вопросы'}>{(meta, content) => <List meta={meta} content={content} />}</DiscGate>
}
