import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DiscGate } from '../components/DiscGate'
import { DiscHeader } from '../components/DiscHeader'
import { Icon } from '../components/Icon'
import { Page } from '../components/Layout'
import { FormulaView, Md } from '../components/StudyMaterials'
import { EmptyState, GeneratedLabel, Segmented, Spinner } from '../components/ui'
import { useStudy } from '../lib/data'
import { key, useStore } from '../lib/store'
import type { Content, DisciplineMeta } from '../lib/types'

type Depth = 'brief' | 'full'
type Scope = 'all' | 'todo' | 'fav'

function View({ meta, content }: { meta: DisciplineMeta; content: Content }) {
  const study = useStudy(meta.id)
  const [depth, setDepth] = useState<Depth>('brief')
  const [scope, setScope] = useState<Scope>('all')
  const studied = useStore((s) => s.studied)
  const favs = useStore((s) => s.favorites)
  const qs = useMemo(
    () =>
      content.questions.filter((q) => {
        if (scope === 'todo') return !studied[key(meta.id, q.id)]
        if (scope === 'fav') return !!favs[key(meta.id, q.id)]
        return true
      }),
    [content, scope, studied, favs, meta.id],
  )

  return (
    <Page wide>
      <DiscHeader meta={meta} />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-sm text-muted">
          <GeneratedLabel /> Сжатые конспекты для повторения перед экзаменом
        </div>
        <div className="flex flex-wrap gap-2">
          <Segmented
            ariaLabel="Подробность"
            value={depth}
            onChange={setDepth}
            options={[
              { value: 'brief', label: 'Кратко' },
              { value: 'full', label: 'Подробно' },
            ]}
          />
          <Segmented
            ariaLabel="Какие вопросы"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'all', label: 'Все' },
              { value: 'todo', label: 'Не изучено' },
              { value: 'fav', label: '★' },
            ]}
          />
        </div>
      </div>
      {study.loading ? (
        <Spinner />
      ) : !qs.length ? (
        <EmptyState icon="zap" title="Нет вопросов для повторения">
          Измените фильтр.
        </EmptyState>
      ) : (
        <div className="columns-1 gap-4 lg:columns-2 [&>*]:mb-4">
          {qs.map((q, i) => {
            const m = study.data?.[q.id]
            const showTicket = q.ticket && (i === 0 || qs[i - 1].ticket !== q.ticket)
            return (
              <div key={q.id} className="break-inside-avoid">
                {showTicket && <div className="mb-2 px-1 text-xs font-semibold tracking-wide text-muted uppercase">Билет № {q.ticket}</div>}
                <article className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                  <Link to={`/d/${meta.id}/q/${q.id}`} className="group flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-xs font-bold text-white tabular-nums" style={{ background: meta.color }}>
                      {q.n}
                    </span>
                    <h2 className="font-semibold leading-snug group-hover:text-accent">{q.title}</h2>
                  </Link>
                  {m ? (
                    <div className="mt-3 space-y-3 text-[0.95rem]">
                      <p className="leading-relaxed text-ink-2">
                        <Md text={m.summary} />
                      </p>
                      {m.terms.length > 0 && (
                        <dl className="space-y-1.5 rounded-xl bg-surface-2 p-3 text-sm">
                          {(depth === 'brief' ? m.terms.slice(0, 3) : m.terms).map((t, j) => (
                            <div key={j}>
                              <dt className="inline font-semibold">{t.term}</dt>
                              <dd className="inline text-ink-2">
                                {' '}
                                — <Md text={t.definition} />
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      {m.formulas?.map((f, j) => <FormulaView key={j} f={f} />)}
                      {depth === 'full' && (
                        <>
                          <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-2 marker:text-faint">
                            {m.keyPoints.map((k, j) => (
                              <li key={j}>
                                <Md text={k} />
                              </li>
                            ))}
                          </ol>
                          {m.classifications?.map((c, j) => (
                            <div key={j} className="text-sm">
                              <div className="font-semibold">{c.title}</div>
                              <ul className="mt-1 space-y-0.5 text-ink-2">
                                {c.items.map((it, k) => (
                                  <li key={k}>
                                    • <Md text={it} />
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                          {m.patterns && m.patterns.length > 0 && (
                            <ul className="space-y-1 text-sm text-ink-2">
                              {m.patterns.map((p, j) => (
                                <li key={j} className="flex gap-1.5">
                                  <Icon name="arrow-right" size={14} className="mt-1 shrink-0 text-faint" />
                                  <Md text={p} />
                                </li>
                              ))}
                            </ul>
                          )}
                        </>
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-muted">Конспект отсутствует.</p>
                  )}
                </article>
              </div>
            )
          })}
        </div>
      )}
    </Page>
  )
}

export default function Review() {
  return <DiscGate title={() => 'Быстрое повторение'}>{(meta, content) => <View meta={meta} content={content} />}</DiscGate>
}
