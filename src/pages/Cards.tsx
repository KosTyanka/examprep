import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { DiscGate } from '../components/DiscGate'
import { DiscHeader } from '../components/DiscHeader'
import { Icon } from '../components/Icon'
import { Page } from '../components/Layout'
import { Md } from '../components/StudyMaterials'
import { Button, Card, ConfirmDialog, EmptyState, GeneratedLabel, ProgressBar, Segmented, Spinner } from '../components/ui'
import { useStudy } from '../lib/data'
import { key, useStore, type CardGrade, type CardState } from '../lib/store'
import type { Card as CardT, Content, DisciplineMeta } from '../lib/types'
import { cx, plural, shuffle } from '../lib/utils'

type Deck = 'smart' | 'hard' | 'new' | 'fav' | 'all' | 'mnemo'
const isMnemo = (id: string) => id.includes('#m')
interface Item extends CardT {
  qid: string
  qtitle: string
}

const isHard = (c?: CardState) => !!c && (c.box <= 1 || c.last !== 'good')

function buildQueue(items: Item[], states: Record<string, CardState>, disc: string, deck: Deck, favs: Record<string, number>, size: number) {
  const now = Date.now()
  const st = (it: Item) => states[key(disc, it.id)]
  let pool = items
  if (deck === 'hard') pool = items.filter((it) => isHard(st(it)))
  if (deck === 'new') pool = items.filter((it) => !st(it))
  if (deck === 'fav') pool = items.filter((it) => favs[key(disc, it.qid)])
  if (deck === 'mnemo') pool = items.filter((it) => isMnemo(it.id))
  if (deck === 'smart') {
    const due = shuffle(pool.filter((it) => st(it) && st(it)!.due <= now)).sort((a, b) => st(a)!.box - st(b)!.box)
    const fresh = pool.filter((it) => !st(it))
    const later = shuffle(pool.filter((it) => st(it) && st(it)!.due > now)).sort((a, b) => st(a)!.due - st(b)!.due)
    return [...due, ...fresh, ...later].slice(0, size)
  }
  return shuffle(pool).slice(0, size)
}

function Session({ meta, queue: initial, onDone }: { meta: DisciplineMeta; queue: Item[]; onDone: (r: Record<CardGrade, number>) => void }) {
  const grade = useStore((s) => s.gradeCard)
  const [queue, setQueue] = useState(initial)
  const [i, setI] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [res, setRes] = useState<Record<CardGrade, number>>({ again: 0, hard: 0, good: 0 })
  const [anim, setAnim] = useState<'' | 'left' | 'right'>('')
  const start = useRef<{ x: number; y: number } | null>(null)
  const [dx, setDx] = useState(0)
  const card = queue[i]
  const uniqueTotal = initial.length

  const answer = useCallback(
    (g: CardGrade) => {
      if (!card || !flipped) return
      grade(meta.id, card.id, g)
      setRes((r) => ({ ...r, [g]: r[g] + 1 }))
      setAnim(g === 'good' ? 'right' : 'left')
      setTimeout(() => {
        setQueue((q) => {
          const nq = q.slice()
          // failed cards come back later in the same session
          if (g === 'again') nq.splice(Math.min(nq.length, i + 4), 0, card)
          else if (g === 'hard' && nq.slice(i + 1).filter((x) => x.id === card.id).length === 0) nq.push(card)
          if (i + 1 >= nq.length) setTimeout(() => onDone({ ...res, [g]: res[g] + 1 }), 0)
          return nq
        })
        setI((x) => x + 1)
        setFlipped(false)
        setAnim('')
        setDx(0)
      }, 180)
    },
    [card, flipped, grade, meta.id, i, onDone, res],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        setFlipped((f) => !f)
      }
      if (e.key === '1') answer('again')
      if (e.key === '2') answer('hard')
      if (e.key === '3') answer('good')
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [answer])

  if (!card) return null
  const done = Math.min(i, queue.length)
  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-3 flex items-center justify-between text-sm text-muted">
        <span className="tabular-nums">
          Карточка {Math.min(i + 1, queue.length)} из {queue.length}
          {queue.length > uniqueTotal && <span className="text-faint"> (+{queue.length - uniqueTotal} повтор)</span>}
        </span>
        <span className="flex gap-3 tabular-nums">
          <span className="text-bad">✕ {res.again}</span>
          <span className="text-warn">↻ {res.hard}</span>
          <span className="text-good">✓ {res.good}</span>
        </span>
      </div>
      <ProgressBar value={(done / queue.length) * 100} color={meta.color} className="mb-5" />
      <div
        className="flip-scene touch-pan-y select-none"
        onPointerDown={(e) => (start.current = { x: e.clientX, y: e.clientY })}
        onPointerMove={(e) => {
          if (!start.current || !flipped) return
          const d = e.clientX - start.current.x
          if (Math.abs(d) > 10) setDx(d)
        }}
        onPointerUp={(e) => {
          const s = start.current
          start.current = null
          if (!s) return
          const d = e.clientX - s.x
          if (flipped && Math.abs(d) > 90) answer(d > 0 ? 'good' : 'again')
          else {
            setDx(0)
            if (Math.abs(d) < 8 && Math.abs(e.clientY - s.y) < 8) setFlipped((f) => !f)
          }
        }}
        onPointerCancel={() => {
          start.current = null
          setDx(0)
        }}
        style={{
          transform: `translateX(${anim === 'right' ? 60 : anim === 'left' ? -60 : dx}px) rotate(${(anim ? (anim === 'right' ? 60 : -60) : dx) / 30}deg)`,
          opacity: anim ? 0 : 1,
          transition: anim || dx === 0 ? 'transform .18s ease, opacity .18s ease' : 'none',
        }}
      >
        <div className={cx('flip-card cursor-pointer', flipped && 'is-flipped')} role="button" tabIndex={0} aria-label={flipped ? 'Ответ. Нажмите, чтобы перевернуть' : 'Вопрос. Нажмите, чтобы увидеть ответ'}>
          <div className="flip-face flex min-h-[300px] flex-col rounded-3xl border border-line bg-surface p-6 shadow-card sm:min-h-[340px] sm:p-8">
            <div className="mb-4 text-xs font-medium text-muted">{card.qtitle}</div>
            <div className="my-auto text-center text-[1.3rem] leading-snug font-semibold text-balance sm:text-[1.5rem]">
              <Md text={card.front} />
            </div>
            <div className="mt-6 flex items-center justify-center gap-1.5 text-sm text-faint">
              <Icon name="refresh" size={15} /> Нажмите, чтобы перевернуть
            </div>
          </div>
          <div className="flip-face flip-back flex min-h-[300px] flex-col rounded-3xl border p-6 shadow-card sm:min-h-[340px] sm:p-8" style={{ borderColor: meta.color, background: `color-mix(in srgb, ${meta.color} 6%, var(--surface))` }}>
            <div className="mb-3 text-sm font-semibold text-ink-2">
              <Md text={card.front} />
            </div>
            <div className="my-auto text-[1.1rem] leading-relaxed sm:text-[1.15rem]">
              <Md text={card.back} />
            </div>
            <Link to={`/d/${meta.id}/q/${card.qid}`} onPointerUp={(e) => e.stopPropagation()} className="mt-5 inline-flex items-center gap-1 self-start text-sm font-medium text-accent hover:underline">
              Открыть вопрос <Icon name="arrow-right" size={14} />
            </Link>
          </div>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2">
        {(
          [
            ['again', 'Не знаю', 'bg-bad-soft text-bad', '1'],
            ['hard', 'Нужно повторить', 'bg-warn-soft text-warn', '2'],
            ['good', 'Знаю', 'bg-good-soft text-good', '3'],
          ] as const
        ).map(([g, label, cls, k]) => (
          <button
            key={g}
            type="button"
            disabled={!flipped}
            onClick={() => answer(g)}
            className={cx('flex min-h-14 flex-col items-center justify-center rounded-2xl px-2 py-2 text-sm leading-tight font-semibold transition-all active:scale-95 disabled:opacity-40', cls)}
          >
            {label}
            <span className="mt-0.5 hidden text-[0.68rem] font-normal opacity-70 sm:block">клавиша {k}</span>
          </button>
        ))}
      </div>
      {!flipped && (
        <Button variant="primary" size="lg" className="mt-3 w-full" onClick={() => setFlipped(true)}>
          Показать ответ
        </Button>
      )}
      <p className="mt-3 text-center text-xs text-faint">Свайп вправо — «Знаю», влево — «Не знаю»</p>
    </div>
  )
}

function View({ meta, content }: { meta: DisciplineMeta; content: Content }) {
  const study = useStudy(meta.id)
  const [params] = useSearchParams()
  const onlyQ = params.get('q')
  const states = useStore((s) => s.cards)
  const favs = useStore((s) => s.favorites)
  const resetCards = useStore((s) => s.resetCards)
  const [deck, setDeck] = useState<Deck>('smart')
  const [size, setSize] = useState(20)
  const [queue, setQueue] = useState<Item[] | null>(null)
  const [result, setResult] = useState<Record<CardGrade, number> | null>(null)
  const [confirm, setConfirm] = useState(false)

  const items = useMemo<Item[]>(() => {
    if (!study.data) return []
    const out: Item[] = []
    for (const q of content.questions) {
      if (onlyQ && q.id !== onlyQ) continue
      for (const c of study.data[q.id]?.cards ?? []) out.push({ ...c, qid: q.id, qtitle: q.ticket ? `Билет ${q.ticket} · ${q.title}` : `${q.n}. ${q.title}` })
    }
    return out
  }, [study.data, content, onlyQ])

  const nMnemo = useMemo(() => items.filter((it) => isMnemo(it.id)).length, [items])

  const stats = useMemo(() => {
    const now = Date.now()
    let fresh = 0,
      learning = 0,
      known = 0,
      due = 0,
      hard = 0
    for (const it of items) {
      const s = states[key(meta.id, it.id)]
      if (!s) fresh++
      else {
        if (s.box >= 3) known++
        else learning++
        if (s.due <= now) due++
        if (isHard(s)) hard++
      }
    }
    return { fresh, learning, known, due, hard }
  }, [items, states, meta.id])

  const start = (d: Deck = deck) => {
    const q = buildQueue(items, states, meta.id, d, favs, onlyQ ? items.length : size)
    setResult(null)
    setQueue(q.length ? q : [])
  }

  if (study.loading) return <Spinner />

  return (
    <Page wide>
      <DiscHeader meta={meta} />
      {queue && queue.length > 0 && !result ? (
        <>
          <div className="mx-auto mb-4 flex max-w-xl items-center justify-between">
            <GeneratedLabel />
            <button type="button" onClick={() => setQueue(null)} className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm text-muted hover:bg-surface-2">
              <Icon name="x" size={16} /> Завершить
            </button>
          </div>
          <Session key={queue.map((q) => q.id).join()} meta={meta} queue={queue} onDone={(r) => setResult(r)} />
        </>
      ) : result ? (
        <Card className="mx-auto max-w-xl p-6 text-center anim-pop sm:p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-good-soft text-good">
            <Icon name="check" size={28} />
          </div>
          <h2 className="text-xl font-semibold">Сессия завершена</h2>
          <div className="mt-5 grid grid-cols-3 gap-2 text-sm">
            <div className="rounded-xl bg-bad-soft p-3 text-bad">
              <div className="text-2xl font-semibold">{result.again}</div>Не знаю
            </div>
            <div className="rounded-xl bg-warn-soft p-3 text-warn">
              <div className="text-2xl font-semibold">{result.hard}</div>Повторить
            </div>
            <div className="rounded-xl bg-good-soft p-3 text-good">
              <div className="text-2xl font-semibold">{result.good}</div>Знаю
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button variant="primary" icon="refresh" onClick={() => start('smart')}>
              Следующая сессия
            </Button>
            <Button icon="target" onClick={() => start('hard')} disabled={stats.hard === 0}>
              Повторить сложные
            </Button>
          </div>
        </Card>
      ) : (
        <div className="mx-auto max-w-2xl">
          {onlyQ && (
            <div className="mb-4 rounded-2xl bg-accent-soft p-4 text-sm text-accent">
              Карточки одного вопроса: {content.questions.find((q) => q.id === onlyQ)?.title}.{' '}
              <Link to={`/d/${meta.id}/cards`} className="font-semibold underline">
                Все карточки
              </Link>
            </div>
          )}
          <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Всего', items.length, ''],
              ['Новые', stats.fresh, ''],
              ['Изучаются', stats.learning, 'text-warn'],
              ['Освоено', stats.known, 'text-good'],
            ].map(([l, v, c]) => (
              <div key={l as string} className="rounded-2xl border border-line bg-surface p-3.5">
                <div className={cx('text-2xl font-semibold tabular-nums', c as string)}>{v}</div>
                <div className="text-sm text-muted">{l}</div>
              </div>
            ))}
          </div>
          <Card className="p-5 sm:p-6">
            <h2 className="font-semibold">Новая сессия</h2>
            <p className="mt-1 text-sm text-muted">
              Карточки, которые вы отметили «Не знаю» или «Нужно повторить», возвращаются чаще. «Знаю» увеличивает интервал повторения
              (10 мин → 1 день → 3 дня → неделя).
            </p>
            <div className="mt-5 space-y-4">
              <div>
                <div className="mb-2 text-sm font-medium">Набор</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ['smart', 'Умное повторение', `к повторению сейчас: ${stats.due}, новых: ${stats.fresh}`],
                      ['hard', 'Сложные', `${stats.hard} ${plural(stats.hard, 'карточка', 'карточки', 'карточек')} с ошибками`],
                      ['new', 'Только новые', `${stats.fresh} ещё не показывались`],
                      ['fav', 'Из избранных вопросов', 'вопросы со звёздочкой'],
                      ['all', 'Случайные', 'вперемешку из всех'],
                      ['mnemo', 'Ассоциации', `${nMnemo} ${plural(nMnemo, 'топоним', 'топонима', 'топонимов')} с подсказками`],
                    ] as const
                  )
                    .filter(([v]) => v !== 'mnemo' || nMnemo > 0)
                    .map(([v, l, d]) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setDeck(v)}
                      aria-pressed={deck === v}
                      className={cx('rounded-xl border p-3 text-left transition-all', deck === v ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong')}
                    >
                      <div className={cx('text-sm font-semibold', deck === v && 'text-accent')}>{l}</div>
                      <div className="text-xs text-muted">{d}</div>
                    </button>
                  ))}
                </div>
              </div>
              {!onlyQ && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium">Карточек за сессию</span>
                  <Segmented
                    ariaLabel="Размер сессии"
                    value={String(size)}
                    onChange={(v) => setSize(Number(v))}
                    options={['10', '20', '40', '9999'].map((v) => ({ value: v, label: v === '9999' ? 'Все' : v }))}
                  />
                </div>
              )}
            </div>
            <Button variant="primary" size="lg" className="mt-6 w-full" iconRight="arrow-right" onClick={() => start()}>
              Начать
            </Button>
            {queue && queue.length === 0 && <p className="mt-3 text-center text-sm text-warn">В выбранном наборе нет карточек — выберите другой.</p>}
          </Card>
          <div className="mt-4 text-center">
            <button type="button" className="text-sm text-muted underline-offset-2 hover:text-bad hover:underline" onClick={() => setConfirm(true)}>
              Сбросить прогресс карточек по дисциплине
            </button>
          </div>
          <ConfirmDialog
            open={confirm}
            onClose={() => setConfirm(false)}
            danger
            title="Сбросить прогресс карточек?"
            text={`Статистика повторения всех карточек дисциплины «${meta.title}» будет удалена. Остальной прогресс сохранится.`}
            confirmLabel="Сбросить"
            onConfirm={() => resetCards(meta.id)}
          />
        </div>
      )}
      {items.length === 0 && !study.loading && <EmptyState title="Карточек пока нет" />}
    </Page>
  )
}

export default function Cards() {
  return <DiscGate title={() => 'Карточки'}>{(meta, content) => <View meta={meta} content={content} />}</DiscGate>
}
