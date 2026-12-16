import { useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Link, useSearchParams } from 'react-router-dom'
import { AnswerHtml } from '../components/AnswerHtml'
import { DiscGate } from '../components/DiscGate'
import { DiscHeader } from '../components/DiscHeader'
import { Icon } from '../components/Icon'
import { Page } from '../components/Layout'
import { Md } from '../components/StudyMaterials'
import { Badge, Button, Card, GeneratedLabel, OriginalLabel, Segmented } from '../components/ui'
import { useStudy } from '../lib/data'
import { key, useStore } from '../lib/store'
import type { Content, DisciplineMeta, Question } from '../lib/types'
import { cx, fmtDate, fmtDuration, plural, shuffle, uid } from '../lib/utils'

type Phase = 'setup' | 'prep' | 'answer' | 'done'
const GRADES = [
  { v: 0, label: 'Не ответил', cls: 'bg-bad-soft text-bad' },
  { v: 1, label: 'Частично', cls: 'bg-warn-soft text-warn' },
  { v: 2, label: 'Хорошо', cls: 'bg-accent-soft text-accent' },
  { v: 3, label: 'Отлично', cls: 'bg-good-soft text-good' },
]

function useCountdown(totalSec: number, running: boolean) {
  const [left, setLeft] = useState(totalSec)
  const endRef = useRef<number | null>(null)
  useEffect(() => setLeft(totalSec), [totalSec])
  useEffect(() => {
    if (!running) {
      endRef.current = null
      return
    }
    endRef.current = Date.now() + left * 1000
    const t = setInterval(() => setLeft(Math.round((endRef.current! - Date.now()) / 1000)), 250)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running])
  return [left, setLeft] as const
}

function Session({ meta, content, qs, ticket, onExit }: { meta: DisciplineMeta; content: Content; qs: Question[]; ticket: number | null; onExit: (hard: Question[]) => void }) {
  const settings = useStore((s) => s.examSettings)
  const addExam = useStore((s) => s.addExam)
  const study = useStudy(meta.id)
  const [phase, setPhase] = useState<Phase>('prep')
  const [running, setRunning] = useState(true)
  const [left, setLeft] = useCountdown(settings.prepMinutes * 60, running && phase === 'prep')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [shown, setShown] = useState<Record<string, boolean>>(() => (settings.hideAnswers ? {} : Object.fromEntries(qs.map((q) => [q.id, true]))))
  const [grades, setGrades] = useState<Record<string, number>>({})
  const [started] = useState(Date.now())
  const [prepSec, setPrepSec] = useState(0)
  const buzzed = useRef(false)

  useEffect(() => {
    if (left <= 0 && !buzzed.current && phase === 'prep') {
      buzzed.current = true
      navigator.vibrate?.([200, 100, 200])
    }
  }, [left, phase])

  const toAnswer = () => {
    setPrepSec(Math.round((Date.now() - started) / 1000))
    setPhase('answer')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const finish = () => {
    addExam({ id: uid(), disc: meta.id, date: Date.now(), ticket, qids: qs.map((q) => q.id), grades, prepSec })
    setPhase('done')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const allGraded = qs.every((q) => grades[q.id] !== undefined)
  const avg = qs.reduce((a, q) => a + (grades[q.id] ?? 0), 0) / qs.length
  const mark = avg >= 2.6 ? 5 : avg >= 1.8 ? 4 : avg >= 1 ? 3 : 2

  const header = (
    <div className="mb-5 rounded-2xl border border-line bg-surface p-5 text-center sm:p-6">
      <div className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">{ticket ? 'Экзаменационный билет' : 'Тренировочный набор'}</div>
      <div className="mt-1 text-2xl font-semibold tracking-tight">{ticket ? `№ ${ticket}` : `${qs.length} ${plural(qs.length, 'вопрос', 'вопроса', 'вопросов')}`}</div>
      <div className="mt-1 text-sm text-muted">по дисциплине «{meta.title}»</div>
    </div>
  )

  if (phase === 'prep')
    return (
      <div className="mx-auto max-w-2xl">
        <div className="sticky top-14 z-20 -mx-4 mb-4 flex items-center justify-between gap-3 border-b border-line/70 bg-bg/90 px-4 py-2.5 backdrop-blur-md sm:mx-0 sm:rounded-2xl sm:border sm:px-4">
          <div className="flex items-center gap-2">
            <Icon name="timer" className={left <= 0 ? 'text-bad' : left < 120 ? 'text-warn' : 'text-muted'} />
            <span className={cx('text-xl font-semibold tabular-nums', left <= 0 ? 'text-bad' : left < 120 && 'text-warn')} aria-live="off">
              {left < 0 ? '+' : ''}
              {fmtDuration(Math.abs(left))}
            </span>
            {left <= 0 && <Badge tone="bad">Время вышло</Badge>}
          </div>
          <div className="flex gap-1">
            <button type="button" className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-surface-2" onClick={() => setRunning((r) => !r)} aria-label={running ? 'Пауза' : 'Продолжить'}>
              <Icon name={running ? 'pause' : 'play'} size={18} />
            </button>
            <button type="button" className="flex h-10 items-center rounded-xl px-2.5 text-sm font-medium hover:bg-surface-2" onClick={() => setLeft((l) => l + 300)}>
              +5 мин
            </button>
          </div>
        </div>
        {header}
        <ol className="space-y-3">
          {qs.map((q, i) => (
            <li key={q.id} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <div className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white" style={{ background: meta.color }}>
                  {ticket ? q.n : i + 1}
                </span>
                <h3 className="pt-0.5 text-[1.05rem] leading-snug font-medium">{q.title}</h3>
              </div>
              <label className="mt-3 block">
                <span className="sr-only">Черновик ответа</span>
                <textarea
                  value={notes[q.id] ?? ''}
                  onChange={(e) => setNotes((n) => ({ ...n, [q.id]: e.target.value }))}
                  placeholder="План ответа (черновик)…"
                  rows={3}
                  className="w-full resize-y rounded-xl border border-line bg-surface-2 p-3 text-[0.95rem] outline-none placeholder:text-faint focus:border-accent"
                />
              </label>
            </li>
          ))}
        </ol>
        <Button variant="primary" size="lg" className="mt-5 w-full" iconRight="arrow-right" onClick={toAnswer}>
          Готов отвечать
        </Button>
        <button type="button" className="mt-3 w-full text-center text-sm text-muted hover:text-ink" onClick={() => onExit([])}>
          Отменить
        </button>
      </div>
    )

  if (phase === 'answer')
    return (
      <div className="mx-auto max-w-3xl">
        {header}
        <p className="mb-4 text-sm text-muted">Ответьте устно на каждый вопрос, затем сравните с эталоном и честно оцените себя.</p>
        <div className="space-y-5">
          {qs.map((q, i) => {
            const m = study.data?.[q.id]
            return (
              <Card key={q.id} className="p-4 sm:p-6">
                <div className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white" style={{ background: meta.color }}>
                    {ticket ? q.n : i + 1}
                  </span>
                  <h3 className="pt-0.5 text-[1.08rem] leading-snug font-semibold">{q.title}</h3>
                </div>
                {notes[q.id] && <div className="mt-3 rounded-xl bg-surface-2 p-3 text-sm whitespace-pre-wrap text-ink-2">{notes[q.id]}</div>}
                {!shown[q.id] ? (
                  <Button className="mt-4 w-full" icon="eye" onClick={() => setShown((s) => ({ ...s, [q.id]: true }))}>
                    Показать эталонный ответ
                  </Button>
                ) : (
                  <div className="mt-4 space-y-4 anim-fade-up">
                    {m && (
                      <div className="rounded-xl border border-gen/30 bg-gen-soft/50 p-4">
                        <div className="mb-2 flex items-center gap-2">
                          <GeneratedLabel /> <span className="text-sm font-semibold">Ключевые тезисы</span>
                        </div>
                        <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-2 marker:text-faint">
                          {m.keyPoints.map((k, j) => (
                            <li key={j}>
                              <Md text={k} />
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                    <details className="group rounded-xl border border-line">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-3.5 font-medium">
                        <span className="flex items-center gap-2">
                          <OriginalLabel /> Полный ответ
                        </span>
                        <Icon name="chevron-down" size={18} className="text-muted transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="border-t border-line p-4">
                        <AnswerHtml html={q.html} math={q.math} />
                      </div>
                    </details>
                  </div>
                )}
                <div className="mt-4">
                  <div className="mb-2 text-sm font-medium">Самооценка</div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={`Самооценка: ${q.title}`}>
                    {GRADES.map((g) => (
                      <button
                        key={g.v}
                        type="button"
                        role="radio"
                        aria-checked={grades[q.id] === g.v}
                        onClick={() => setGrades((x) => ({ ...x, [q.id]: g.v }))}
                        className={cx('h-11 rounded-xl text-sm font-semibold transition-all active:scale-95', grades[q.id] === g.v ? g.cls + ' ring-2 ring-current' : 'bg-surface-2 text-ink-2 hover:bg-surface-3')}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
        <Button variant="primary" size="lg" className="mt-5 w-full" disabled={!allGraded} onClick={finish}>
          {allGraded ? 'Завершить экзамен' : 'Оцените все вопросы'}
        </Button>
      </div>
    )

  const hard = qs.filter((q) => (grades[q.id] ?? 0) <= 1)
  return (
    <div className="mx-auto max-w-xl anim-fade-up">
      <Card className="p-6 text-center sm:p-8">
        <div className="text-sm text-muted">Ориентировочная оценка по самооценке</div>
        <div className={cx('mt-2 text-6xl font-semibold', mark >= 5 ? 'text-good' : mark === 4 ? 'text-accent' : mark === 3 ? 'text-warn' : 'text-bad')}>{mark}</div>
        <div className="mt-2 text-sm text-muted">Подготовка: {fmtDuration(prepSec)}</div>
        <ul className="mt-5 space-y-2 text-left">
          {qs.map((q) => {
            const g = GRADES[grades[q.id] ?? 0]
            return (
              <li key={q.id} className="flex items-start gap-3 rounded-xl bg-surface-2 p-3 text-sm">
                <span className={cx('shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold', g.cls)}>{g.label}</span>
                <Link to={`/d/${meta.id}/q/${q.id}`} className="flex-1 hover:text-accent">
                  {q.title}
                </Link>
              </li>
            )
          })}
        </ul>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {hard.length > 0 && (
            <Button variant="primary" icon="refresh" onClick={() => onExit(hard)}>
              Повторить сложные ({hard.length})
            </Button>
          )}
          <Button icon="shuffle" onClick={() => onExit([])}>
            {content.structure === 'tickets' ? 'Другой билет' : 'Новый набор'}
          </Button>
        </div>
      </Card>
    </div>
  )
}

function View({ meta, content }: { meta: DisciplineMeta; content: Content }) {
  const [params, setParams] = useSearchParams()
  const settings = useStore((s) => s.examSettings)
  const setSettings = useStore((s) => s.setExamSettings)
  const examGrades = useStore((s) => s.examGrades)
  const exams = useStore(useShallow((s) => s.exams.filter((e) => e.disc === meta.id)))
  const [session, setSession] = useState<{ qs: Question[]; ticket: number | null; k: number } | null>(null)
  const [pick, setPick] = useState<string>('random')
  const hardQs = useMemo(() => content.questions.filter((q) => (examGrades[key(meta.id, q.id)]?.grade ?? 9) <= 1), [content, examGrades, meta.id])

  const startTicket = (n: number) => {
    const t = content.tickets.find((x) => x.n === n)
    if (!t) return
    setSession({ qs: t.questions.map((id) => content.questions.find((q) => q.id === id)!), ticket: n, k: Date.now() })
  }
  const startRandom = () => {
    if (content.structure === 'tickets') {
      const t = content.tickets[Math.floor(Math.random() * content.tickets.length)]
      startTicket(t.n)
    } else setSession({ qs: shuffle(content.questions).slice(0, 3).sort((a, b) => a.n - b.n), ticket: null, k: Date.now() })
  }
  const startHard = (list = hardQs) => list.length && setSession({ qs: shuffle(list).slice(0, 3), ticket: null, k: Date.now() })

  useEffect(() => {
    const t = params.get('ticket')
    const mode = params.get('mode')
    if (t) startTicket(Number(t))
    else if (mode === 'hard' && hardQs.length) startHard()
    if (t || mode) setParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Page wide>
      <DiscHeader meta={meta} />
      {session ? (
        <Session
          key={session.k}
          meta={meta}
          content={content}
          qs={session.qs}
          ticket={session.ticket}
          onExit={(hard) => {
            if (hard.length) startHard(hard)
            else setSession(null)
            window.scrollTo({ top: 0 })
          }}
        />
      ) : (
        <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_320px] [&>*]:min-w-0">
          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Симуляция экзамена</h2>
            <p className="mt-1 text-sm text-muted">
              {content.structure === 'tickets'
                ? `Вы получите билет с ${content.tickets[0]?.questions.length ?? 3} вопросами в исходной структуре, время на подготовку и возможность сравнить ответ с эталоном.`
                : 'В исходных материалах нет билетов — формируется тренировочный набор из 3 случайных вопросов.'}
            </p>
            {content.structure === 'tickets' && (
              <label className="mt-5 block">
                <span className="mb-2 block text-sm font-medium">Билет</span>
                <select value={pick} onChange={(e) => setPick(e.target.value)} className="h-11 w-full rounded-xl border border-line bg-surface px-3">
                  <option value="random">Случайный билет</option>
                  {content.tickets.map((t) => (
                    <option key={t.n} value={t.n}>
                      Билет № {t.n}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">Время на подготовку, мин</span>
              <Segmented
                className="w-full sm:w-auto"
                ariaLabel="Время подготовки"
                value={String(settings.prepMinutes)}
                onChange={(v) => setSettings({ prepMinutes: Number(v) })}
                options={['5', '10', '20', '30', '45'].map((v) => ({ value: v, label: v }))}
              />
            </div>
            <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-surface-2 p-3.5">
              <span>
                <span className="block text-sm font-medium">Скрывать ответы</span>
                <span className="block text-xs text-muted">Эталон открывается только по кнопке после подготовки</span>
              </span>
              <input type="checkbox" checked={settings.hideAnswers} onChange={(e) => setSettings({ hideAnswers: e.target.checked })} className="h-5 w-5 accent-[var(--accent)]" />
            </label>
            <Button variant="primary" size="lg" className="mt-6 w-full" icon="play" onClick={() => (pick === 'random' ? startRandom() : startTicket(Number(pick)))}>
              {pick === 'random' ? (content.structure === 'tickets' ? 'Вытянуть билет' : 'Сформировать набор') : `Начать билет № ${pick}`}
            </Button>
            {hardQs.length > 0 && (
              <Button className="mt-2 w-full" icon="target" onClick={() => startHard()}>
                Повторить сложные вопросы ({hardQs.length})
              </Button>
            )}
          </Card>
          <aside>
            <Card className="p-5">
              <div className="mb-3 flex items-center gap-2 font-semibold">
                <Icon name="history" size={18} /> Прошлые попытки
              </div>
              {exams.length === 0 ? (
                <p className="text-sm text-muted">Пока нет попыток.</p>
              ) : (
                <ul className="space-y-2.5 text-sm">
                  {exams.slice(0, 8).map((e) => {
                    const vals = Object.values(e.grades)
                    const avg = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length)
                    return (
                      <li key={e.id} className="flex items-center justify-between gap-2">
                        <span>
                          {e.ticket ? `Билет № ${e.ticket}` : 'Набор вопросов'}
                          <span className="block text-xs text-muted">{fmtDate(e.date)}</span>
                        </span>
                        <span className="font-semibold tabular-nums">{avg.toFixed(1)} / 3</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>
          </aside>
        </div>
      )}
    </Page>
  )
}

export default function Exam() {
  return <DiscGate title={() => 'Симуляция экзамена'}>{(meta, content) => <View meta={meta} content={content} />}</DiscGate>
}
