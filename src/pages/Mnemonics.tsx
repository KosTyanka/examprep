import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DiscGate } from '../components/DiscGate'
import { DiscHeader } from '../components/DiscHeader'
import { Icon } from '../components/Icon'
import { Page } from '../components/Layout'
import { KIND_LABEL, MnemonicItem } from '../components/StudyMaterials'
import { EmptyState, GeneratedLabel, Segmented, Spinner } from '../components/ui'
import { useStudy } from '../lib/data'
import type { Content, DisciplineMeta, Mnemonic, MnemonicKind } from '../lib/types'
import { cx, plural } from '../lib/utils'

const PART_ORDER = ['Весь мир', 'Европа', 'Азия', 'Африка', 'Северная Америка', 'Южная Америка', 'Австралия и Океания', 'Антарктида', 'Мировой океан']

type Mode = 'list' | 'quiz'
interface Row extends Mnemonic {
  qid: string
  qlabel: string
}

const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е')

function View({ meta, content }: { meta: DisciplineMeta; content: Content }) {
  const study = useStudy(meta.id)
  const [mode, setMode] = useState<Mode>('list')
  const [part, setPart] = useState('all')
  const [kind, setKind] = useState<'all' | MnemonicKind>('all')
  const [text, setText] = useState('')
  const [shown, setShown] = useState<Record<string, boolean>>({})

  const rows = useMemo<Row[]>(() => {
    if (!study.data) return []
    const out: Row[] = []
    for (const q of content.questions)
      for (const m of study.data[q.id]?.mnemonics ?? [])
        out.push({ ...m, qid: q.id, qlabel: q.ticket ? `Билет ${q.ticket}, вопрос ${q.n}` : `Вопрос ${q.n}` })
    return out
  }, [study.data, content])

  const parts = useMemo(() => PART_ORDER.filter((p) => rows.some((r) => r.part === p)), [rows])

  const visible = useMemo(() => {
    const t = norm(text.trim())
    return rows.filter(
      (r) =>
        (part === 'all' || r.part === part) &&
        (kind === 'all' || r.kind === kind) &&
        (!t || norm(`${r.toponym} ${r.country} ${r.meaning} ${r.hook}`).includes(t)),
    )
  }, [rows, part, kind, text])

  const groups = useMemo(() => {
    const g = new Map<string, Map<string, Row[]>>()
    for (const r of visible) {
      if (!g.has(r.part)) g.set(r.part, new Map())
      const byCountry = g.get(r.part)!
      if (!byCountry.has(r.country)) byCountry.set(r.country, [])
      byCountry.get(r.country)!.push(r)
    }
    return PART_ORDER.filter((p) => g.has(p)).map((p) => ({ part: p, countries: [...g.get(p)!.entries()] }))
  }, [visible])

  const quiz = mode === 'quiz'

  return (
    <Page wide>
      <DiscHeader meta={meta} />
      <div className="mb-4 flex flex-col items-start gap-2 text-sm text-muted sm:flex-row">
        <GeneratedLabel className="mt-0.5 shrink-0" />
        <span>
          Короткие ассоциации, чтобы запомнить, что означают названия. Значения взяты из оригинальных ответов. Метка{' '}
          <span className="font-medium text-warn">«только для запоминания»</span> означает, что созвучие придумано и происхождение названия не объясняет.
        </span>
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Найти топоним</span>
          <Icon name="search" size={17} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Найти топоним или страну"
            className="h-11 w-full rounded-xl border border-line bg-surface pr-3 pl-9 text-[0.95rem] outline-none placeholder:text-faint focus:border-accent"
          />
        </label>
        <Segmented
          ariaLabel="Режим"
          value={mode}
          onChange={(v) => {
            setMode(v)
            setShown({})
          }}
          options={[
            { value: 'list', label: 'Список' },
            { value: 'quiz', label: 'Проверь себя' },
          ]}
        />
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Часть света">
        {['all', ...parts].map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={part === p}
            onClick={() => setPart(p)}
            className={cx('h-9 rounded-full border px-3 text-sm transition-all', part === p ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-ink')}
          >
            {p === 'all' ? 'Все части света' : p}
          </button>
        ))}
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Тип ассоциации">
        {(['all', 'true', 'image', 'sound'] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={cx('h-8 rounded-full border px-3 text-xs font-medium transition-all', kind === k ? 'border-ink bg-ink text-bg' : 'border-line text-muted hover:text-ink')}
          >
            {k === 'all' ? 'Все типы' : KIND_LABEL[k].label}
          </button>
        ))}
        <span className="ml-auto text-sm text-muted tabular-nums">
          {visible.length} {plural(visible.length, 'топоним', 'топонима', 'топонимов')}
        </span>
      </div>

      {quiz && visible.length > 0 && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm">
          <span className="text-ink-2">Вспомните значение, затем откройте подсказку.</span>
          <button
            type="button"
            className="shrink-0 font-medium text-accent"
            onClick={() => setShown(Object.keys(shown).length ? {} : Object.fromEntries(visible.map((r) => [r.id, true])))}
          >
            {Object.keys(shown).length ? 'Скрыть все' : 'Открыть все'}
          </button>
        </div>
      )}

      {study.loading ? (
        <Spinner />
      ) : !rows.length ? (
        <EmptyState icon="sparkles" title="Ассоциаций пока нет" />
      ) : !visible.length ? (
        <EmptyState icon="search" title="Ничего не найдено">
          Измените фильтр или запрос.
        </EmptyState>
      ) : (
        <div className="space-y-8">
          {groups.map((g) => (
            <section key={g.part}>
              <h2 className="mb-3 text-lg font-semibold tracking-tight">{g.part}</h2>
              <div className="columns-1 gap-4 lg:columns-2 [&>*]:mb-4">
                {g.countries.map(([country, items]) => (
                  <div key={country} className="break-inside-avoid rounded-2xl border border-line bg-surface p-4">
                    <h3 className="mb-2.5 font-semibold">{country}</h3>
                    <div className="space-y-2">
                      {items.map((r) => (
                        <div key={r.id}>
                          <MnemonicItem m={r} hidden={quiz && !shown[r.id]} onReveal={() => setShown((s) => ({ ...s, [r.id]: true }))} />
                          <Link to={`/d/${meta.id}/q/${r.qid}`} className="mt-1 ml-1 inline-flex items-center gap-1 text-xs text-muted hover:text-accent">
                            {r.qlabel}
                            <Icon name="arrow-right" size={12} />
                          </Link>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </Page>
  )
}

export default function Mnemonics() {
  return <DiscGate title={() => 'Ассоциации'}>{(meta, content) => <View meta={meta} content={content} />}</DiscGate>
}
