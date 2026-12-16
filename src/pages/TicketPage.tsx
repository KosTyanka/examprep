import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AnswerHtml } from '../components/AnswerHtml'
import { DiscGate } from '../components/DiscGate'
import { DiscHeader } from '../components/DiscHeader'
import { Icon } from '../components/Icon'
import { BackLink, Page } from '../components/Layout'
import { FavButton, ShareButton, StatusDots, StudiedButton } from '../components/QuestionActions'
import { EmptyState, LinkButton, OriginalLabel } from '../components/ui'
import type { Content, DisciplineMeta } from '../lib/types'
import { cx } from '../lib/utils'

function View({ meta, content }: { meta: DisciplineMeta; content: Content }) {
  const { n } = useParams()
  const num = Number(n)
  const ticket = content.tickets.find((t) => t.n === num)
  const [open, setOpen] = useState<Record<string, boolean>>({})
  if (!ticket)
    return (
      <Page>
        <EmptyState icon="alert" title="Билет не найден" action={<LinkButton to={`/d/${meta.id}`}>К дисциплине</LinkButton>} />
      </Page>
    )
  const qs = ticket.questions.map((id) => content.questions.find((q) => q.id === id)!)
  const prev = content.tickets.find((t) => t.n === num - 1)
  const next = content.tickets.find((t) => t.n === num + 1)
  return (
    <Page>
      <div className="hidden sm:block">
        <DiscHeader meta={meta} compact />
      </div>
      <BackLink to={`/d/${meta.id}/questions?t=${num}`}>{meta.short} · все билеты</BackLink>
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-medium text-muted">{meta.title}</div>
          <h1 className="mt-1 text-[1.75rem] font-semibold tracking-tight sm:text-[2.1rem]">Билет № {ticket.n}</h1>
        </div>
        <ShareButton path={`/d/${meta.id}/ticket/${ticket.n}`} title={`${meta.short}: билет № ${ticket.n}`} />
      </div>
      <ol className="space-y-3">
        {qs.map((q) => (
          <li key={q.id} className={cx('rounded-2xl border bg-surface', open[q.id] ? 'border-line-strong shadow-card' : 'border-line')}>
            <button type="button" className="flex w-full items-start gap-3 p-4 text-left sm:p-5" aria-expanded={!!open[q.id]} onClick={() => setOpen((o) => ({ ...o, [q.id]: !o[q.id] }))}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white" style={{ background: meta.color }}>
                {q.n}
              </span>
              <span className="flex-1 pt-1 text-[1.05rem] leading-snug font-medium">{q.title}</span>
              <StatusDots disc={meta.id} q={q} />
              <Icon name={open[q.id] ? 'chevron-up' : 'chevron-down'} className="mt-1 shrink-0 text-muted" />
            </button>
            {open[q.id] && (
              <div className="border-t border-line px-4 pt-4 pb-5 sm:px-6 anim-fade-up">
                <OriginalLabel className="mb-3" />
                <AnswerHtml html={q.html} math={q.math} />
                <div className="mt-6 flex flex-wrap items-center gap-2">
                  <StudiedButton disc={meta.id} qid={q.id} />
                  <FavButton disc={meta.id} qid={q.id} />
                  <Link to={`/d/${meta.id}/q/${q.id}`} className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-accent hover:bg-accent-soft">
                    Открыть вопрос <Icon name="arrow-right" size={16} />
                  </Link>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="mt-6 grid grid-cols-2 gap-2">
        {prev ? (
          <LinkButton to={`/d/${meta.id}/ticket/${prev.n}`} icon="chevron-left">
            Билет {prev.n}
          </LinkButton>
        ) : (
          <span />
        )}
        {next ? (
          <LinkButton to={`/d/${meta.id}/ticket/${next.n}`} iconRight="chevron-right">
            Билет {next.n}
          </LinkButton>
        ) : (
          <span />
        )}
      </div>
      <div className="mt-3">
        <LinkButton to={`/d/${meta.id}/exam?ticket=${ticket.n}`} variant="soft" icon="timer" className="w-full">
          Сдать этот билет в режиме экзамена
        </LinkButton>
      </div>
    </Page>
  )
}

export default function TicketPage() {
  return <DiscGate title={() => 'Билет'}>{(meta, content) => <View meta={meta} content={content} />}</DiscGate>
}
