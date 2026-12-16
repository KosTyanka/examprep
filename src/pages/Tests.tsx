import { useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Link, useSearchParams } from 'react-router-dom'
import { DiscGate } from '../components/DiscGate'
import { DiscHeader } from '../components/DiscHeader'
import { Icon } from '../components/Icon'
import { Page } from '../components/Layout'
import { Md } from '../components/StudyMaterials'
import { correctAnswerText, isAnswered, isCorrect, prepare, TestItemView, TYPE_LABEL, userAnswerText, type Prepared, type UserAnswer } from '../components/TestItemView'
import { Badge, Button, Card, EmptyState, GeneratedLabel, ProgressBar, Ring, Segmented, Spinner } from '../components/ui'
import { useTests } from '../lib/data'
import { key, useStore } from '../lib/store'
import type { Content, DisciplineMeta, TestItem } from '../lib/types'
import { cx, fmtDate, fmtDuration, pct, plural, shuffle, uid } from '../lib/utils'

type Source = 'all' | 'mistakes' | 'fav' | 'todo' | 'range'
const ALL_TYPES: TestItem['type'][] = ['single', 'multiple', 'truefalse', 'matching', 'short']

interface RunState {
  items: Prepared[]
  answers: Record<string, UserAnswer>
  checked: Record<string, boolean>
  i: number
  started: number
  mode: string
  finished?: number
}

function Runner({ meta, content, run, setRun, onExit }: { meta: DisciplineMeta; content: Content; run: RunState; setRun: (r: RunState) => void; onExit: () => void }) {
  const addRun = useStore((s) => s.addTestRun)
  const p = run.items[run.i]
  const a = run.answers[p.item.id]
  const checked = !!run.checked[p.item.id]
  const ok = checked && isCorrect(p.item, a)
  const q = content.questions.find((x) => x.id === p.item.qid)
  const top = useRef<HTMLDivElement>(null)

  const check = () => setRun({ ...run, checked: { ...run.checked, [p.item.id]: true } })
  const finish = () => {
    const now = Date.now()
    const res = run.items.map((x) => ({ id: x.item.id, correct: isCorrect(x.item, run.answers[x.item.id]) }))
    addRun(
      {
        id: uid(),
        disc: meta.id,
        date: now,
        total: res.length,
        correct: res.filter((r) => r.correct).length,
        durationSec: Math.round((now - run.started) / 1000),
        mode: run.mode,
        wrong: res.filter((r) => !r.correct).map((r) => r.id),
      },
      res,
    )
    setRun({ ...run, finished: now })
  }
  const next = () => {
    if (run.i + 1 >= run.items.length) finish()
    else {
      setRun({ ...run, i: run.i + 1 })
      top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || (e.target as HTMLElement).tagName === 'SELECT') return
      e.preventDefault()
      if (!checked && isAnswered(a, p.item)) check()
      else if (checked) next()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  return (
    <div ref={top} className="mx-auto max-w-2xl scroll-mt-20">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-muted tabular-nums">
          Задание {run.i + 1} из {run.items.length}
        </span>
        <button type="button" onClick={onExit} className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm text-muted hover:bg-surface-2">
          <Icon name="x" size={16} /> Прервать
        </button>
      </div>
      <ProgressBar value={((run.i + (checked ? 1 : 0)) / run.items.length) * 100} color={meta.color} className="mb-5" />
      <Card className="p-5 sm:p-7" key={p.item.id}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge tone="accent">{TYPE_LABEL[p.item.type]}</Badge>
          {q && <span className="truncate text-xs text-muted">{q.ticket ? `Билет ${q.ticket}, вопрос ${q.n}` : `Вопрос ${q.n}`}</span>}
        </div>
        <h2 className="mb-5 text-[1.12rem] leading-snug font-semibold sm:text-[1.25rem]">
          <Md text={p.item.prompt} />
        </h2>
        <TestItemView p={p} answer={a} checked={checked} onAnswer={(v) => setRun({ ...run, answers: { ...run.answers, [p.item.id]: v } })} />
        {checked && (
          <div className={cx('mt-5 rounded-2xl p-4 anim-fade-up', ok ? 'bg-good-soft' : 'bg-bad-soft')} role="status">
            <div className={cx('mb-1 flex items-center gap-2 font-semibold', ok ? 'text-good' : 'text-bad')}>
              <Icon name={ok ? 'check-circle' : 'alert'} size={18} /> {ok ? 'Верно' : 'Неверно'}
            </div>
            <p className="text-ink-2">
              <Md text={p.item.explanation} />
            </p>
            {q && (
              <Link to={`/d/${meta.id}/q/${q.id}`} target="_blank" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
                Материал: {q.title} <Icon name="arrow-right" size={14} />
              </Link>
            )}
          </div>
        )}
      </Card>
      <div className="sticky bottom-[4.5rem] mt-4 md:bottom-4">
        {!checked ? (
          <Button variant="primary" size="lg" className="w-full shadow-pop" disabled={!isAnswered(a, p.item)} onClick={check}>
            Проверить
          </Button>
        ) : (
          <Button variant="primary" size="lg" className="w-full shadow-pop" iconRight="arrow-right" onClick={next}>
            {run.i + 1 >= run.items.length ? 'Завершить тест' : 'Следующее задание'}
          </Button>
        )}
      </div>
    </div>
  )
}

function Results({ meta, content, run, onRetryWrong, onNew }: { meta: DisciplineMeta; content: Content; run: RunState; onRetryWrong: () => void; onNew: () => void }) {
  const res = run.items.map((p) => ({ p, ok: isCorrect(p.item, run.answers[p.item.id]) }))
  const correct = res.filter((r) => r.ok).length
  const score = pct(correct, res.length)
  const wrong = res.filter((r) => !r.ok)
  return (
    <div className="mx-auto max-w-2xl anim-fade-up">
      <Card className="p-6 text-center sm:p-8">
        <div className="flex justify-center">
          <Ring value={score} size={110} stroke={9} color={score >= 85 ? 'var(--good)' : score >= 60 ? 'var(--warn)' : 'var(--bad)'}>
            <span className="text-2xl">{score}%</span>
          </Ring>
        </div>
        <h2 className="mt-4 text-xl font-semibold">{score >= 85 ? 'Отличный результат!' : score >= 60 ? 'Хороший результат' : 'Стоит повторить материал'}</h2>
        <p className="mt-1 text-muted">
          Верно {correct} из {res.length} · время {fmtDuration(((run.finished ?? Date.now()) - run.started) / 1000)}
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {wrong.length > 0 && (
            <Button variant="primary" icon="refresh" onClick={onRetryWrong}>
              Повторить ошибки ({wrong.length})
            </Button>
          )}
          <Button icon="shuffle" onClick={onNew}>
            Новый тест
          </Button>
        </div>
      </Card>
      {wrong.length > 0 && (
        <section className="mt-6">
          <h3 className="mb-3 text-[0.8rem] font-semibold tracking-[0.08em] text-muted uppercase">Разбор ошибок</h3>
          <ul className="space-y-3">
            {wrong.map(({ p }) => {
              const q = content.questions.find((x) => x.id === p.item.qid)
              return (
                <li key={p.item.id} className="rounded-2xl border border-line bg-surface p-4">
                  <div className="font-medium">
                    <Md text={p.item.prompt} />
                  </div>
                  <div className="mt-2 grid gap-1 text-sm">
                    <div className="text-bad">
                      <span className="font-medium">Ваш ответ:</span> {userAnswerText(p.item, run.answers[p.item.id])}
                    </div>
                    <div className="text-good">
                      <span className="font-medium">Правильно:</span> {correctAnswerText(p.item)}
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-ink-2">
                    <Md text={p.item.explanation} />
                  </p>
                  {q && (
                    <Link to={`/d/${meta.id}/q/${q.id}`} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
                      {q.title} <Icon name="arrow-right" size={14} />
                    </Link>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}

function View({ meta, content }: { meta: DisciplineMeta; content: Content }) {
  const tests = useTests(meta.id)
  const [params] = useSearchParams()
  const mistakes = useStore((s) => s.mistakes)
  const favs = useStore((s) => s.favorites)
  const studied = useStore((s) => s.studied)
  const history = useStore(useShallow((s) => s.testHistory.filter((r) => r.disc === meta.id)))
  const [source, setSource] = useState<Source>(params.get('mode') === 'mistakes' ? 'mistakes' : 'all')
  const [count, setCount] = useState(20)
  const [types, setTypes] = useState<TestItem['type'][]>(ALL_TYPES)
  const [from, setFrom] = useState(1)
  const [to, setTo] = useState(meta.structure === 'tickets' ? meta.tickets : meta.questions)
  const [run, setRun] = useState<RunState | null>(null)
  const onlyQ = params.get('q')

  const mistakeIds = useMemo(() => new Set(Object.keys(mistakes).filter((k) => k.startsWith(meta.id + '/')).map((k) => k.slice(meta.id.length + 1))), [mistakes, meta.id])

  const pool = useMemo(() => {
    const all = tests.data ?? []
    const qById = new Map(content.questions.map((q) => [q.id, q]))
    return all.filter((t) => {
      if (!types.includes(t.type)) return false
      const q = qById.get(t.qid)
      if (!q) return false
      if (onlyQ) return t.qid === onlyQ
      if (source === 'mistakes') return mistakeIds.has(t.id)
      if (source === 'fav') return !!favs[key(meta.id, t.qid)]
      if (source === 'todo') return !studied[key(meta.id, t.qid)]
      if (source === 'range') {
        const n = meta.structure === 'tickets' ? q.ticket! : q.n
        return n >= Math.min(from, to) && n <= Math.max(from, to)
      }
      return true
    })
  }, [tests.data, types, source, mistakeIds, favs, studied, meta, content, from, to, onlyQ])

  const startWith = (items: TestItem[], mode: string) => {
    if (!items.length) return
    setRun({ items: items.map(prepare), answers: {}, checked: {}, i: 0, started: Date.now(), mode })
    window.scrollTo({ top: 0 })
  }
  const start = () => {
    // spread picks across questions: shuffle, then prefer one item per question first
    const sh = shuffle(pool)
    const seen = new Set<string>()
    const first: TestItem[] = []
    const rest: TestItem[] = []
    for (const t of sh) (seen.has(t.qid) ? rest : (seen.add(t.qid), first)).push(t)
    startWith(shuffle([...first, ...rest].slice(0, count)), onlyQ ? 'question' : source)
  }

  if (tests.loading) return <Spinner />
  const maxN = meta.structure === 'tickets' ? meta.tickets : meta.questions

  return (
    <Page wide>
      <DiscHeader meta={meta} />
      {run && !run.finished ? (
        <Runner meta={meta} content={content} run={run} setRun={setRun} onExit={() => setRun(null)} />
      ) : run && run.finished ? (
        <Results
          meta={meta}
          content={content}
          run={run}
          onNew={() => setRun(null)}
          onRetryWrong={() => startWith(shuffle(run.items.filter((p) => !isCorrect(p.item, run.answers[p.item.id])).map((p) => p.item)), 'retry')}
        />
      ) : (
        <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[1fr_320px]">
          <Card className="p-5 sm:p-6">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Новый тест</h2>
              <GeneratedLabel />
            </div>
            <p className="text-sm text-muted">
              {tests.data?.length ?? 0} заданий по материалам дисциплины. Порядок заданий и вариантов ответа перемешивается.
            </p>
            {onlyQ ? (
              <div className="mt-4 rounded-xl bg-accent-soft p-3 text-sm text-accent">
                Задания по вопросу: {content.questions.find((q) => q.id === onlyQ)?.title}.{' '}
                <Link className="font-semibold underline" to={`/d/${meta.id}/test`}>
                  Все задания
                </Link>
              </div>
            ) : (
              <div className="mt-5">
                <div className="mb-2 text-sm font-medium">Источник заданий</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ['all', 'Все вопросы', `${tests.data?.length ?? 0} заданий`],
                      ['mistakes', 'Работа над ошибками', `${mistakeIds.size} ${plural(mistakeIds.size, 'ошибка', 'ошибки', 'ошибок')}`],
                      ['todo', 'Неизученные вопросы', 'ещё не отмечены изученными'],
                      ['fav', 'Избранные вопросы', 'отмеченные звёздочкой'],
                      ['range', meta.structure === 'tickets' ? 'Диапазон билетов' : 'Диапазон вопросов', 'выберите номера'],
                    ] as const
                  ).map(([v, l, d]) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={source === v}
                      onClick={() => setSource(v)}
                      className={cx('rounded-xl border p-3 text-left transition-all', source === v ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong')}
                    >
                      <div className={cx('text-sm font-semibold', source === v && 'text-accent')}>{l}</div>
                      <div className="text-xs text-muted">{d}</div>
                    </button>
                  ))}
                </div>
                {source === 'range' && (
                  <div className="mt-3 flex items-center gap-2 text-sm">
                    <span>с</span>
                    <NumberField value={from} max={maxN} onCommit={setFrom} label="С номера" />
                    <span>по</span>
                    <NumberField value={to} max={maxN} onCommit={setTo} label="По номер" />
                    <span className="text-muted">{meta.structure === 'tickets' ? 'билет' : 'вопрос'}</span>
                  </div>
                )}
              </div>
            )}
            <div className="mt-5">
              <div className="mb-2 text-sm font-medium">Типы заданий</div>
              <div className="flex flex-wrap gap-2">
                {ALL_TYPES.map((t) => {
                  const on = types.includes(t)
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setTypes(on ? (types.length > 1 ? types.filter((x) => x !== t) : types) : [...types, t])}
                      className={cx('inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-all', on ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted')}
                    >
                      {on && <Icon name="check" size={14} />}
                      {TYPE_LABEL[t]}
                    </button>
                  )
                })}
              </div>
            </div>
            {!onlyQ && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">Количество заданий</span>
                <Segmented ariaLabel="Количество" value={String(count)} onChange={(v) => setCount(Number(v))} options={['10', '20', '30', '9999'].map((v) => ({ value: v, label: v === '9999' ? 'Все' : v }))} />
              </div>
            )}
            <Button variant="primary" size="lg" className="mt-6 w-full" iconRight="arrow-right" disabled={!pool.length} onClick={start}>
              {pool.length ? `Начать · ${Math.min(onlyQ ? pool.length : count, pool.length)} ${plural(Math.min(count, pool.length), 'задание', 'задания', 'заданий')}` : 'Нет заданий для выбранных условий'}
            </Button>
          </Card>
          <aside>
            <Card className="p-5">
              <div className="mb-3 flex items-center gap-2 font-semibold">
                <Icon name="history" size={18} /> История
              </div>
              {history.length === 0 ? (
                <p className="text-sm text-muted">Здесь появятся результаты ваших тестов.</p>
              ) : (
                <ul className="space-y-2.5">
                  {history.slice(0, 8).map((r) => {
                    const s = pct(r.correct, r.total)
                    return (
                      <li key={r.id} className="flex items-center gap-3 text-sm">
                        <span className={cx('w-12 shrink-0 rounded-lg py-1 text-center font-semibold tabular-nums', s >= 85 ? 'bg-good-soft text-good' : s >= 60 ? 'bg-warn-soft text-warn' : 'bg-bad-soft text-bad')}>{s}%</span>
                        <span className="min-w-0 flex-1">
                          <span className="block">
                            {r.correct}/{r.total} · {fmtDuration(r.durationSec)}
                          </span>
                          <span className="block text-xs text-muted">{fmtDate(r.date)}</span>
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>
          </aside>
        </div>
      )}
      {!tests.loading && !tests.data?.length && <EmptyState title="Тестовых заданий пока нет" />}
    </Page>
  )
}

export default function Tests() {
  return <DiscGate title={() => 'Тестирование'}>{(meta, content) => <View meta={meta} content={content} />}</DiscGate>
}

/** Number input that lets the user type freely and clamps to 1..max only on blur / Enter. */
function NumberField({ value, max, onCommit, label }: { value: number; max: number; onCommit: (n: number) => void; label: string }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const commit = () => {
    const n = Math.max(1, Math.min(max, Math.round(Number(text)) || value))
    setText(String(n))
    onCommit(n)
  }
  return (
    <input
      type="number"
      inputMode="numeric"
      min={1}
      max={max}
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        const n = Number(e.target.value)
        if (e.target.value !== '' && Number.isInteger(n) && n >= 1 && n <= max) onCommit(n)
      }}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
      className="h-11 w-20 rounded-xl border border-line bg-surface px-3"
      aria-label={label}
    />
  )
}
