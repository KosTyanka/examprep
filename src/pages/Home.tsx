import { Link } from 'react-router-dom'
import { DiscIcon } from '../components/DiscHeader'
import { Icon } from '../components/Icon'
import { Page } from '../components/Layout'
import { Card, ErrorState, ProgressBar } from '../components/ui'
import { useIndex } from '../lib/data'
import { countPrefix, useStore } from '../lib/store'
import type { DisciplineMeta } from '../lib/types'
import { pct, plural } from '../lib/utils'

function Stat({ value, label, sub }: { value: string; label: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-surface p-4 ring-1 ring-line">
      <div className="text-2xl font-semibold tracking-tight tabular-nums sm:text-[1.7rem]">{value}</div>
      <div className="mt-0.5 text-sm text-muted">{label}</div>
      {sub && <div className="mt-1 text-xs text-faint">{sub}</div>}
    </div>
  )
}

function DisciplineCard({ d, i }: { d: DisciplineMeta; i: number }) {
  const studied = useStore((s) => countPrefix(s.studied, d.id))
  const fav = useStore((s) => countPrefix(s.favorites, d.id))
  const last = useStore((s) => s.lastVisited[d.id])
  const known = useStore((s) => {
    let n = 0
    for (const k in s.cards) if (k.startsWith(d.id + '/') && s.cards[k].box >= 3) n++
    return n
  })
  const p = pct(studied, d.questions)
  const cont = last ? `/d/${d.id}/q/${last}` : `/d/${d.id}/questions`
  return (
    <Card className="group relative flex flex-col overflow-hidden p-5 transition-shadow hover:shadow-pop anim-fade-up" style={{ animationDelay: `${i * 45}ms` }}>
      <div aria-hidden="true" className="pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full opacity-[0.07] blur-2xl transition-opacity group-hover:opacity-[0.12]" style={{ background: d.color }} />
      <div className="flex items-start gap-3.5">
        <DiscIcon meta={d} size={48} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[1.05rem] leading-snug font-semibold">
            <Link to={`/d/${d.id}`} className="after:absolute after:inset-0 after:content-['']">
              {d.title}
            </Link>
          </h3>
          <p className="mt-1 text-sm text-muted">
            {d.tickets > 0 ? `${d.tickets} ${plural(d.tickets, 'билет', 'билета', 'билетов')} · ` : ''}
            {d.questions} {plural(d.questions, 'вопрос', 'вопроса', 'вопросов')}
          </p>
        </div>
      </div>
      <p className="mt-3 line-clamp-2 text-sm text-ink-2">{d.description}</p>
      <div className="mt-auto pt-5">
        <div className="mb-1.5 flex items-baseline justify-between text-sm">
          <span className="text-muted">Изучено</span>
          <span className="font-medium tabular-nums">
            {studied}/{d.questions} · {p}%
          </span>
        </div>
        <ProgressBar value={p} color={d.color} label={`Прогресс: ${d.title}`} />
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-faint">
          <span>{d.cards} карточек · освоено {known}</span>
          <span>{d.tests} тестовых заданий</span>
          {fav > 0 && <span>★ {fav}</span>}
        </div>
        <Link
          to={cont}
          className="relative z-10 mt-4 flex h-11 items-center justify-center gap-2 rounded-xl text-[0.95rem] font-medium text-white transition-[filter] hover:brightness-110 active:scale-[0.99]"
          style={{ background: d.color }}
        >
          {studied > 0 || last ? 'Продолжить обучение' : 'Начать обучение'}
          <Icon name="arrow-right" size={18} />
        </Link>
      </div>
    </Card>
  )
}

export default function Home() {
  const { data, error } = useIndex()
  const studiedTotal = useStore((s) => Object.keys(s.studied).length)
  const cardsKnown = useStore((s) => Object.values(s.cards).filter((c) => c.box >= 3).length)
  const runs = useStore((s) => s.testHistory)
  const exams = useStore((s) => s.exams.length)
  const totalQ = data?.reduce((a, d) => a + d.questions, 0) ?? 0
  const totalCards = data?.reduce((a, d) => a + d.cards, 0) ?? 0
  const avg = runs.length ? Math.round(runs.reduce((a, r) => a + r.correct / Math.max(1, r.total), 0) / runs.length * 100) : 0

  return (
    <Page wide>
      <section className="mb-8 sm:mb-10">
        <p className="mb-2 text-sm font-medium text-accent">Подготовка к сессии</p>
        <h1 className="max-w-2xl text-[1.85rem] leading-[1.15] font-semibold tracking-tight text-balance sm:text-[2.6rem]">
          Билеты, ответы и тренировки — в одном месте
        </h1>
        <p className="mt-3 max-w-2xl text-[1.02rem] text-ink-2">
          Полные оригинальные ответы, краткие конспекты, карточки с интервальным повторением, тесты и симуляция экзамена. Прогресс сохраняется в вашем браузере.
        </p>
        <Link
          to="/search"
          className="mt-6 flex h-12 max-w-xl items-center gap-3 rounded-2xl border border-line bg-surface px-4 text-muted shadow-card transition-colors hover:border-line-strong"
        >
          <Icon name="search" size={19} />
          <span className="truncate">Поиск по всем вопросам и ответам…</span>
        </Link>
      </section>

      <section aria-label="Общая статистика" className="mb-9 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat value={`${pct(studiedTotal, totalQ)}%`} label="Вопросов изучено" sub={`${studiedTotal} из ${totalQ}`} />
        <Stat value={`${cardsKnown}`} label="Карточек освоено" sub={`из ${totalCards}`} />
        <Stat value={`${runs.length}`} label={plural(runs.length, 'Тест пройден', 'Теста пройдено', 'Тестов пройдено')} sub={runs.length ? `средний результат ${avg}%` : 'пока нет попыток'} />
        <Stat value={`${exams}`} label="Симуляций экзамена" sub="самооценка ответов" />
      </section>

      <h2 className="mb-4 text-[0.8rem] font-semibold tracking-[0.08em] text-muted uppercase">Дисциплины</h2>
      {error && <ErrorState error={error} />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data
          ? data.map((d, i) => <DisciplineCard key={d.id} d={d} i={i} />)
          : Array.from({ length: 5 }, (_, i) => <div key={i} className="skeleton h-72" />)}
      </div>
    </Page>
  )
}
