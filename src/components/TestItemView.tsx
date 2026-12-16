import { useMemo, useState } from 'react'
import type { TestItem } from '../lib/types'
import { cx, normalizeAnswer, shuffle } from '../lib/utils'
import { Icon } from './Icon'
import { Md } from './StudyMaterials'

export type UserAnswer =
  | { type: 'single'; value: number }
  | { type: 'multiple'; value: number[] }
  | { type: 'truefalse'; value: boolean }
  | { type: 'matching'; value: Record<number, number> } // left index -> right index (original)
  | { type: 'short'; value: string }

export interface Prepared {
  item: TestItem
  order: number[] // option order (single/multiple) or right-column order (matching)
}

export function prepare(item: TestItem): Prepared {
  if (item.type === 'single' || item.type === 'multiple') return { item, order: shuffle(item.options.map((_, i) => i)) }
  if (item.type === 'matching') return { item, order: shuffle(item.pairs.map((_, i) => i)) }
  return { item, order: [] }
}

function lev(a: string, b: string) {
  const m = a.length,
    n = b.length
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)])
  for (let j = 1; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[m][n]
}

export function isCorrect(item: TestItem, a: UserAnswer | undefined): boolean {
  if (!a) return false
  switch (item.type) {
    case 'single':
      return a.type === 'single' && a.value === item.answer
    case 'multiple': {
      if (a.type !== 'multiple') return false
      const x = [...a.value].sort().join()
      return x === [...item.answer].sort().join()
    }
    case 'truefalse':
      return a.type === 'truefalse' && a.value === item.answer
    case 'matching':
      return a.type === 'matching' && item.pairs.every((_, i) => a.value[i] === i)
    case 'short': {
      if (a.type !== 'short') return false
      const v = normalizeAnswer(a.value)
      if (!v) return false
      return item.accept.some((acc) => {
        const t = normalizeAnswer(acc)
        if (v === t) return true
        // tolerate a small typo in longer words, never in numbers
        return /\D/.test(t) && t.length >= 6 && lev(v, t) <= 1
      })
    }
  }
}

export function isAnswered(a: UserAnswer | undefined, item: TestItem) {
  if (!a) return false
  if (a.type === 'multiple') return a.value.length > 0
  if (a.type === 'matching') return item.type === 'matching' && Object.keys(a.value).length === item.pairs.length
  if (a.type === 'short') return a.value.trim().length > 0
  return true
}

export const TYPE_LABEL: Record<TestItem['type'], string> = {
  single: 'Один правильный ответ',
  multiple: 'Несколько правильных ответов',
  truefalse: 'Верно или неверно',
  matching: 'Сопоставление',
  short: 'Короткий ответ',
}

export function correctAnswerText(item: TestItem): string {
  switch (item.type) {
    case 'single':
      return item.options[item.answer]
    case 'multiple':
      return item.answer.map((i) => item.options[i]).join('; ')
    case 'truefalse':
      return item.answer ? 'Верно' : 'Неверно'
    case 'matching':
      return item.pairs.map(([l, r]) => `${l} — ${r}`).join('; ')
    case 'short':
      return item.accept[0]
  }
}

export function userAnswerText(item: TestItem, a: UserAnswer | undefined): string {
  if (!a) return 'нет ответа'
  switch (a.type) {
    case 'single':
      return item.type === 'single' ? item.options[a.value] : ''
    case 'multiple':
      return item.type === 'multiple' ? a.value.map((i) => item.options[i]).join('; ') || 'нет ответа' : ''
    case 'truefalse':
      return a.value ? 'Верно' : 'Неверно'
    case 'matching':
      return item.type === 'matching' ? item.pairs.map(([l], i) => `${l} — ${a.value[i] !== undefined ? item.pairs[a.value[i]][1] : '?'}`).join('; ') : ''
    case 'short':
      return a.value || 'нет ответа'
  }
}

const optCls = (state: 'idle' | 'selected' | 'correct' | 'wrong' | 'missed') =>
  cx(
    'flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all sm:p-4',
    state === 'idle' && 'border-line bg-surface hover:border-line-strong active:scale-[0.995]',
    state === 'selected' && 'border-accent bg-accent-soft',
    state === 'correct' && 'border-good bg-good-soft',
    state === 'wrong' && 'border-bad bg-bad-soft',
    state === 'missed' && 'border-good border-dashed bg-surface',
  )

export function TestItemView({ p, answer, onAnswer, checked }: { p: Prepared; answer: UserAnswer | undefined; onAnswer: (a: UserAnswer) => void; checked: boolean }) {
  const { item, order } = p
  const rightOptions = useMemo(() => (item.type === 'matching' ? order.map((i) => ({ i, text: item.pairs[i][1] })) : []), [item, order])
  const [focusLeft, setFocusLeft] = useState<number | null>(null)

  if (item.type === 'single' || item.type === 'multiple') {
    const multi = item.type === 'multiple'
    const sel = answer?.type === 'single' ? [answer.value] : answer?.type === 'multiple' ? answer.value : []
    const correctSet = multi ? item.answer : [item.answer]
    return (
      <div className="space-y-2" role={multi ? 'group' : 'radiogroup'}>
        {order.map((oi, k) => {
          const isSel = sel.includes(oi)
          const isRight = (correctSet as number[]).includes(oi)
          const state = !checked ? (isSel ? 'selected' : 'idle') : isRight ? (isSel ? 'correct' : 'missed') : isSel ? 'wrong' : 'idle'
          return (
            <button
              key={oi}
              type="button"
              role={multi ? 'checkbox' : 'radio'}
              aria-checked={isSel}
              disabled={checked}
              onClick={() => {
                if (multi) onAnswer({ type: 'multiple', value: isSel ? sel.filter((x) => x !== oi) : [...sel, oi] })
                else onAnswer({ type: 'single', value: oi })
              }}
              className={optCls(state)}
            >
              <span
                className={cx(
                  'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border-2 text-xs font-bold',
                  multi ? 'rounded-md' : 'rounded-full',
                  isSel ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong text-muted',
                  checked && isRight && 'border-good bg-good text-white',
                  checked && isSel && !isRight && 'border-bad bg-bad text-white',
                )}
              >
                {checked && isRight ? <Icon name="check" size={14} /> : checked && isSel ? <Icon name="x" size={14} /> : isSel && multi ? <Icon name="check" size={14} /> : String.fromCharCode(1040 + k)}
              </span>
              <span className="flex-1 leading-snug">
                <Md text={item.options[oi]} />
              </span>
            </button>
          )
        })}
        {multi && !checked && <p className="pt-1 text-xs text-muted">Выберите все верные варианты.</p>}
      </div>
    )
  }

  if (item.type === 'truefalse') {
    const v = answer?.type === 'truefalse' ? answer.value : undefined
    return (
      <div className="grid grid-cols-2 gap-2" role="radiogroup">
        {[true, false].map((b) => {
          const isSel = v === b
          const state = !checked ? (isSel ? 'selected' : 'idle') : b === item.answer ? (isSel ? 'correct' : 'missed') : isSel ? 'wrong' : 'idle'
          return (
            <button key={String(b)} type="button" role="radio" aria-checked={isSel} disabled={checked} onClick={() => onAnswer({ type: 'truefalse', value: b })} className={cx(optCls(state), 'justify-center py-4 font-semibold')}>
              <Icon name={b ? 'check' : 'x'} size={18} />
              {b ? 'Верно' : 'Неверно'}
            </button>
          )
        })}
      </div>
    )
  }

  if (item.type === 'matching') {
    const val = answer?.type === 'matching' ? answer.value : {}
    const used = new Set(Object.values(val))
    return (
      <div className="space-y-2.5">
        {item.pairs.map(([left], li) => {
          const chosen = val[li]
          const ok = checked && chosen === li
          return (
            <div key={li} className={cx('rounded-2xl border p-3 sm:p-3.5', checked ? (ok ? 'border-good bg-good-soft' : 'border-bad bg-bad-soft') : focusLeft === li ? 'border-accent' : 'border-line bg-surface')}>
              <div className="mb-2 font-medium leading-snug">
                <Md text={left} />
              </div>
              <label className="sr-only" htmlFor={`m-${item.id}-${li}`}>
                Соответствие для «{left}»
              </label>
              <select
                id={`m-${item.id}-${li}`}
                disabled={checked}
                value={chosen ?? ''}
                onFocus={() => setFocusLeft(li)}
                onBlur={() => setFocusLeft(null)}
                onChange={(e) => {
                  const nv = { ...val }
                  if (e.target.value === '') delete nv[li]
                  else nv[li] = Number(e.target.value)
                  onAnswer({ type: 'matching', value: nv })
                }}
                className="h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-[0.95rem] text-ink outline-none focus:border-accent disabled:opacity-90"
              >
                <option value="">— выберите —</option>
                {rightOptions.map((r) => (
                  <option key={r.i} value={r.i} disabled={used.has(r.i) && chosen !== r.i}>
                    {r.text}
                  </option>
                ))}
              </select>
              {checked && !ok && (
                <div className="mt-2 text-sm text-good">
                  Верно: <Md text={item.pairs[li][1]} />
                </div>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  // short
  const v = answer?.type === 'short' ? answer.value : ''
  const ok = checked && isCorrect(item, answer)
  return (
    <div>
      <label htmlFor={`s-${item.id}`} className="sr-only">
        Ваш ответ
      </label>
      <input
        id={`s-${item.id}`}
        value={v}
        disabled={checked}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="done"
        onChange={(e) => onAnswer({ type: 'short', value: e.target.value })}
        placeholder="Введите ответ"
        className={cx(
          'h-13 w-full rounded-2xl border bg-surface px-4 text-[1.05rem] outline-none',
          !checked && 'border-line focus:border-accent',
          checked && (ok ? 'border-good bg-good-soft' : 'border-bad bg-bad-soft'),
        )}
      />
      {checked && !ok && (
        <p className="mt-2 text-sm text-good">
          Правильный ответ: <b>{item.accept[0]}</b>
          {item.accept.length > 1 && <span className="text-muted"> (принимается также: {item.accept.slice(1).join(', ')})</span>}
        </p>
      )}
    </div>
  )
}
