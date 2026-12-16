import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnswerHtml } from '../components/AnswerHtml'
import { DiscGate } from '../components/DiscGate'
import { DiscHeader } from '../components/DiscHeader'
import { Icon } from '../components/Icon'
import { BackLink, Page } from '../components/Layout'
import { FavButton, ShareButton, StatusDots, StudiedButton } from '../components/QuestionActions'
import { FactChecks, Md, StudyMaterials } from '../components/StudyMaterials'
import { EmptyState, GeneratedLabel, LinkButton, OriginalLabel, Segmented, Spinner } from '../components/ui'
import { questionLabel, useStudy } from '../lib/data'
import { useStore } from '../lib/store'
import type { Content, DisciplineMeta } from '../lib/types'
import { cx } from '../lib/utils'

type Tab = 'answer' | 'study' | 'cards'

function JumpSheet({ meta, content, current, onClose }: { meta: DisciplineMeta; content: Content; current: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const o = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    setTimeout(() => document.getElementById(`jump-${current}`)?.scrollIntoView({ block: 'center' }), 20)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = o
    }
  }, [onClose, current])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Переход к вопросу">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative flex max-h-[82dvh] w-full max-w-xl flex-col rounded-t-3xl border border-line bg-surface shadow-pop anim-pop sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="font-semibold">Перейти к вопросу</h2>
          <button className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-surface-2" onClick={onClose} aria-label="Закрыть">
            <Icon name="x" />
          </button>
        </div>
        <ul className="overflow-y-auto overscroll-contain p-2 safe-bottom">
          {content.questions.map((q, i) => (
            <li key={q.id}>
              {q.ticket && (i === 0 || content.questions[i - 1].ticket !== q.ticket) && (
                <div className="px-3 pt-3 pb-1 text-xs font-semibold tracking-wide text-muted uppercase">Билет № {q.ticket}</div>
              )}
              <Link
                id={`jump-${q.id}`}
                to={`/d/${meta.id}/q/${q.id}`}
                onClick={onClose}
                className={cx('flex items-start gap-3 rounded-xl px-3 py-2.5 text-sm', q.id === current ? 'bg-accent-soft text-accent' : 'hover:bg-surface-2')}
              >
                <span className="w-6 shrink-0 text-right font-semibold tabular-nums text-muted">{q.n}</span>
                <span className="flex-1">{q.title}</span>
                <StatusDots disc={meta.id} q={q} />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function View({ meta, content }: { meta: DisciplineMeta; content: Content }) {
  const { qid } = useParams()
  const nav = useNavigate()
  const visit = useStore((s) => s.visit)
  const study = useStudy(meta.id)
  const [tab, setTab] = useState<Tab>('answer')
  const [jump, setJump] = useState(false)
  const idx = content.questions.findIndex((q) => q.id === qid)
  const q = content.questions[idx]
  const prev = content.questions[idx - 1]
  const next = content.questions[idx + 1]
  const m = q ? study.data?.[q.id] : undefined

  useEffect(() => {
    if (q) {
      visit(meta.id, q.id)
      document.title = `${q.title} · ${meta.short} — ExamPrep`
    }
  }, [q, meta, visit])
  useEffect(() => setTab('answer'), [qid])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,[role=dialog]')) return
      if (e.key === 'ArrowLeft' && prev) nav(`/d/${meta.id}/q/${prev.id}`)
      if (e.key === 'ArrowRight' && next) nav(`/d/${meta.id}/q/${next.id}`)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [prev, next, nav, meta.id])

  const tabs = useMemo(
    () => [
      { value: 'answer' as Tab, label: 'Ответ' },
      { value: 'study' as Tab, label: 'Конспект' },
      { value: 'cards' as Tab, label: `Карточки${m ? ` · ${m.cards.length}` : ''}` },
    ],
    [m],
  )

  if (!q)
    return (
      <Page>
        <EmptyState icon="alert" title="Вопрос не найден" action={<LinkButton to={`/d/${meta.id}/questions`}>Ко всем вопросам</LinkButton>} />
      </Page>
    )

  return (
    <Page className="pb-28">
      <div className="hidden sm:block">
        <DiscHeader meta={meta} compact />
      </div>
      <BackLink to={`/d/${meta.id}/questions?open=${q.id}`}>{meta.short} · все вопросы</BackLink>
      <article>
        <header className="mb-5">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {q.ticket ? (
              <Link to={`/d/${meta.id}/ticket/${q.ticket}`} className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold text-ink-2 hover:bg-surface-3">
                Билет № {q.ticket}
              </Link>
            ) : null}
            <span className="text-xs font-medium text-muted">{q.ticket ? `Вопрос ${q.n} из ${content.tickets.find((t) => t.n === q.ticket)?.questions.length}` : `Вопрос ${q.n} из ${content.questions.length}`}</span>
          </div>
          <h1 className="text-[1.45rem] leading-tight font-semibold tracking-tight text-balance sm:text-[1.9rem]">{q.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <StudiedButton disc={meta.id} qid={q.id} />
            <FavButton disc={meta.id} qid={q.id} />
            <ShareButton path={`/d/${meta.id}/q/${q.id}`} title={`${q.title} — ${questionLabel(q)}`} />
            <button type="button" onClick={() => setJump(true)} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-sm font-medium text-ink-2 hover:border-line-strong">
              <Icon name="list" size={17} /> К вопросу…
            </button>
          </div>
        </header>

        <Segmented value={tab} onChange={setTab} options={tabs} className="mb-5 w-full sm:w-auto" ariaLabel="Раздел вопроса" />

        {tab === 'answer' && (
          <section className="anim-fade-up" aria-label="Оригинальный ответ">
            <div className="mb-4 flex items-center justify-between gap-2">
              <OriginalLabel />
              <span className="text-xs text-faint">{Math.max(1, Math.round(q.chars / 1100))} мин чтения</span>
            </div>
            {m?.factCheck && m.factCheck.length > 0 && (
              <div className="mb-5">
                <FactChecks items={m.factCheck} />
              </div>
            )}
            <AnswerHtml html={q.html} math={q.math} />
          </section>
        )}
        {tab === 'study' && (
          <section className="anim-fade-up" aria-label="Учебные материалы">
            <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted">
              <GeneratedLabel /> составлено на основе оригинального ответа
            </div>
            {study.loading ? <Spinner /> : m ? <StudyMaterials m={m} /> : <EmptyState title="Материалы не найдены" />}
          </section>
        )}
        {tab === 'cards' && (
          <section className="anim-fade-up" aria-label="Карточки вопроса">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <GeneratedLabel />
              <Link to={`/d/${meta.id}/cards?q=${q.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
                Тренировать карточки <Icon name="arrow-right" size={15} />
              </Link>
            </div>
            {study.loading ? (
              <Spinner />
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {m?.cards.map((c) => (
                  <li key={c.id} className="rounded-2xl border border-line bg-surface p-4">
                    <div className="font-semibold">
                      <Md text={c.front} />
                    </div>
                    <div className="mt-2 border-t border-dashed border-line pt-2 text-ink-2">
                      <Md text={c.back} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </article>

      <div className="fixed inset-x-0 bottom-16 z-20 px-3 pb-2 md:bottom-4">
        <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-2xl border border-line bg-surface/95 p-1.5 shadow-pop backdrop-blur-md">
          <button
            type="button"
            disabled={!prev}
            onClick={() => prev && nav(`/d/${meta.id}/q/${prev.id}`)}
            className="flex h-11 min-w-0 flex-1 items-center gap-1.5 rounded-xl px-3 text-left text-sm font-medium hover:bg-surface-2 disabled:opacity-35"
            aria-label="Предыдущий вопрос"
          >
            <Icon name="chevron-left" size={18} className="shrink-0" />
            <span className="truncate">{prev ? prev.title : 'Начало'}</span>
          </button>
          <span className="shrink-0 px-1 text-xs font-medium text-muted tabular-nums">
            {idx + 1}/{content.questions.length}
          </span>
          <button
            type="button"
            disabled={!next}
            onClick={() => next && nav(`/d/${meta.id}/q/${next.id}`)}
            className="flex h-11 min-w-0 flex-1 items-center justify-end gap-1.5 rounded-xl px-3 text-right text-sm font-medium hover:bg-surface-2 disabled:opacity-35"
            aria-label="Следующий вопрос"
          >
            <span className="truncate">{next ? next.title : 'Конец'}</span>
            <Icon name="chevron-right" size={18} className="shrink-0" />
          </button>
        </div>
      </div>
      {jump && <JumpSheet meta={meta} content={content} current={q.id} onClose={() => setJump(false)} />}
    </Page>
  )
}

export default function QuestionPage() {
  return <DiscGate>{(meta, content) => <View meta={meta} content={content} />}</DiscGate>
}
