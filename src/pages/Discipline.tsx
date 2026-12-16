import { Link } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { DiscGate } from '../components/DiscGate'
import { DiscHeader } from '../components/DiscHeader'
import { Icon } from '../components/Icon'
import { Page } from '../components/Layout'
import { Card, ProgressBar, Ring, SectionTitle } from '../components/ui'
import { countPrefix, key, useStore } from '../lib/store'
import type { Content, DisciplineMeta } from '../lib/types'
import { cx, pct, plural } from '../lib/utils'

const MODE_CARDS = [
  { path: '/questions', icon: 'list', title: 'Все вопросы', text: 'Полные оригинальные ответы с таблицами, картами и схемами' },
  { path: '/review', icon: 'zap', title: 'Быстрое повторение', text: 'Конспекты, определения и формулы — перед экзаменом' },
  { path: '/cards', icon: 'cards', title: 'Карточки', text: 'Интервальное повторение: «не знаю», «повторить», «знаю»' },
  { path: '/test', icon: 'test', title: 'Тестирование', text: 'Пять форматов заданий, разбор ошибок и история' },
  { path: '/exam', icon: 'timer', title: 'Симуляция экзамена', text: 'Случайный билет, таймер подготовки и самооценка' },
  { path: '/mnemonics', icon: 'sparkles', title: 'Ассоциации', text: 'Смешные и запоминающиеся подсказки к значениям топонимов', optional: true },
]

function Overview({ meta, content }: { meta: DisciplineMeta; content: Content }) {
  const studied = useStore((s) => s.studied)
  const favorites = useStore((s) => s.favorites)
  const cards = useStore((s) => s.cards)
  const runs = useStore(useShallow((s) => s.testHistory.filter((r) => r.disc === meta.id)))
  const mistakes = useStore((s) => countPrefix(s.mistakes, meta.id))
  const examGrades = useStore((s) => s.examGrades)
  const nStudied = countPrefix(studied, meta.id)
  const known = Object.entries(cards).filter(([k, c]) => k.startsWith(meta.id + '/') && c.box >= 3).length
  const avg = runs.length ? Math.round((runs.reduce((a, r) => a + r.correct / Math.max(1, r.total), 0) / runs.length) * 100) : null
  const hard = content.questions.filter((q) => (examGrades[key(meta.id, q.id)]?.grade ?? 9) <= 1)

  return (
    <Page wide>
      <DiscHeader meta={meta} />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card className="flex items-center gap-5 p-5">
            <Ring value={pct(nStudied, meta.questions)} size={76} stroke={7} color={meta.color}>
              {pct(nStudied, meta.questions)}%
            </Ring>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">Прогресс подготовки</div>
              <div className="mt-1 text-sm text-muted">
                Изучено {nStudied} из {meta.questions} {plural(meta.questions, 'вопроса', 'вопросов', 'вопросов')} · карточек освоено {known} из {meta.cards}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                <span>Тестов: {runs.length}{avg !== null ? ` · средний ${avg}%` : ''}</span>
                {mistakes > 0 && (
                  <Link to={`/d/${meta.id}/test?mode=mistakes`} className="font-medium text-bad hover:underline">
                    Ошибок к повторению: {mistakes}
                  </Link>
                )}
              </div>
            </div>
          </Card>

          <section>
            <SectionTitle>Режимы обучения</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              {MODE_CARDS.filter((m) => !('optional' in m) || (meta.mnemonics ?? 0) > 0).map((m) => (
                <Link
                  key={m.path}
                  to={`/d/${meta.id}${m.path}`}
                  className="group flex items-start gap-3.5 rounded-2xl border border-line bg-surface p-4 transition-all hover:border-line-strong hover:shadow-card active:scale-[0.99]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ color: meta.color, background: `color-mix(in srgb, ${meta.color} 12%, transparent)` }}>
                    <Icon name={m.icon} />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 font-semibold">
                      {m.title}
                      <Icon name="chevron-right" size={16} className="text-faint transition-transform group-hover:translate-x-0.5" />
                    </span>
                    <span className="mt-0.5 block text-sm text-muted">{m.text}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {content.structure === 'tickets' ? (
            <section>
              <SectionTitle>Билеты</SectionTitle>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-7 lg:grid-cols-9">
                {content.tickets.map((t) => {
                  const done = t.questions.filter((q) => studied[key(meta.id, q)]).length
                  return (
                    <Link
                      key={t.n}
                      to={`/d/${meta.id}/ticket/${t.n}`}
                      className={cx(
                        'flex aspect-square flex-col items-center justify-center rounded-xl border text-sm transition-all hover:border-line-strong active:scale-95',
                        done === t.questions.length ? 'border-transparent text-white' : 'border-line bg-surface',
                      )}
                      style={done === t.questions.length ? { background: meta.color } : undefined}
                      aria-label={`Билет ${t.n}, изучено ${done} из ${t.questions.length}`}
                    >
                      <span className="text-base font-semibold tabular-nums">{t.n}</span>
                      <span className={cx('text-[0.68rem]', done === t.questions.length ? 'text-white/85' : 'text-faint')}>
                        {done}/{t.questions.length}
                      </span>
                    </Link>
                  )
                })}
              </div>
            </section>
          ) : (
            <section>
              <SectionTitle>Вопросы</SectionTitle>
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-12">
                {content.questions.map((q) => (
                  <Link
                    key={q.id}
                    to={`/d/${meta.id}/q/${q.id}`}
                    title={q.title}
                    className={cx(
                      'flex aspect-square items-center justify-center rounded-xl border text-sm font-medium tabular-nums transition-all active:scale-95',
                      studied[key(meta.id, q.id)] ? 'border-transparent text-white' : 'border-line bg-surface hover:border-line-strong',
                    )}
                    style={studied[key(meta.id, q.id)] ? { background: meta.color } : undefined}
                  >
                    {q.n}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <Card className="p-5">
            <div className="mb-3 font-semibold">О материалах</div>
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              {meta.tickets > 0 && (
                <>
                  <dt className="text-muted">Билетов</dt>
                  <dd className="text-right font-medium">{meta.tickets}</dd>
                </>
              )}
              <dt className="text-muted">Вопросов</dt>
              <dd className="text-right font-medium">{meta.questions}</dd>
              <dt className="text-muted">Изображений и карт</dt>
              <dd className="text-right font-medium">{meta.images}</dd>
              <dt className="text-muted">Таблиц</dt>
              <dd className="text-right font-medium">{meta.tables}</dd>
              <dt className="text-muted">Карточек</dt>
              <dd className="text-right font-medium">{meta.cards}</dd>
              <dt className="text-muted">Тестовых заданий</dt>
              <dd className="text-right font-medium">{meta.tests}</dd>
            </dl>
            {meta.structure === 'list' && <p className="mt-3 text-xs text-muted">В исходном документе вопросы даны списком, без билетов. Для симуляции экзамена формируются тренировочные наборы.</p>}
          </Card>
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-semibold">Избранное</span>
              <span className="text-sm text-muted">{countPrefix(favorites, meta.id)}</span>
            </div>
            {countPrefix(favorites, meta.id) === 0 ? (
              <p className="text-sm text-muted">Отмечайте сложные вопросы звёздочкой, чтобы быстро к ним вернуться.</p>
            ) : (
              <ul className="space-y-1.5">
                {content.questions
                  .filter((q) => favorites[key(meta.id, q.id)])
                  .slice(0, 6)
                  .map((q) => (
                    <li key={q.id}>
                      <Link to={`/d/${meta.id}/q/${q.id}`} className="line-clamp-2 text-sm hover:text-accent">
                        ★ {q.title}
                      </Link>
                    </li>
                  ))}
              </ul>
            )}
          </Card>
          {hard.length > 0 && (
            <Card className="p-5">
              <div className="mb-2 font-semibold">Сложные вопросы</div>
              <p className="mb-3 text-sm text-muted">По вашей самооценке на симуляции экзамена.</p>
              <ProgressBar value={pct(hard.length, meta.questions)} color="var(--bad)" />
              <Link to={`/d/${meta.id}/exam?mode=hard`} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
                Повторить {hard.length} {plural(hard.length, 'вопрос', 'вопроса', 'вопросов')} <Icon name="arrow-right" size={15} />
              </Link>
            </Card>
          )}
        </aside>
      </div>
    </Page>
  )
}

export default function Discipline() {
  return <DiscGate>{(meta, content) => <Overview meta={meta} content={content} />}</DiscGate>
}
