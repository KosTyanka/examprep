import { useState, type ReactNode } from 'react'
import type { Mnemonic, MnemonicKind, StudyMaterials as SM } from '../lib/types'
import { cx, mdInline } from '../lib/utils'
import { Icon } from './Icon'
import { Tex } from './Tex'

export function Md({ text, className }: { text: string; className?: string }) {
  return <span className={cx('gen-text', className)} dangerouslySetInnerHTML={{ __html: mdInline(text) }} />
}

function Block({ title, icon, children, tone }: { title: string; icon: string; children: ReactNode; tone?: string }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <h3 className="mb-3 flex items-center gap-2 text-[0.95rem] font-semibold">
        <span className={cx('flex h-7 w-7 items-center justify-center rounded-lg', tone ?? 'bg-surface-2 text-ink-2')}>
          <Icon name={icon} size={16} />
        </span>
        {title}
      </h3>
      {children}
    </section>
  )
}

export function FormulaView({ f }: { f: NonNullable<SM['formulas']>[number] }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3 sm:p-4">
      <div className="mb-2 text-sm font-medium text-ink-2">{f.name}</div>
      <div className="overflow-x-auto text-[1.05rem]">
        <Tex tex={f.tex} display />
      </div>
      {f.vars && f.vars.length > 0 && (
        <dl className="mt-3 grid gap-1.5 text-sm">
          {f.vars.map((v, i) => (
            <div key={i} className="flex gap-2">
              <dt className="min-w-12 shrink-0 font-medium">
                <Tex tex={v.sym} />
              </dt>
              <dd className="text-ink-2">— {v.desc}</dd>
            </div>
          ))}
        </dl>
      )}
      {f.note && <p className="mt-2 text-sm text-muted">{f.note}</p>}
    </div>
  )
}

export function FactChecks({ items }: { items: NonNullable<SM['factCheck']> }) {
  return (
    <div className="space-y-3">
      {items.map((f, i) => (
        <div key={i} className="rounded-2xl border border-warn/40 bg-warn-soft p-4">
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-warn">
            <Icon name="alert" size={16} /> Уточнение к оригинальному ответу
          </div>
          <p className="text-sm text-ink-2">
            <span className="font-medium text-ink">В ответе: </span>
            {f.original}
          </p>
          <p className="mt-1.5 text-sm text-ink-2">
            <span className="font-medium text-ink">Уточнение: </span>
            {f.comment}
          </p>
          <p className="mt-1.5 text-xs text-muted">Источники: {f.sources.join('; ')}</p>
        </div>
      ))}
    </div>
  )
}

function SelfCheck({ items }: { items: SM['selfCheck'] }) {
  const [open, setOpen] = useState<Record<number, boolean>>({})
  return (
    <ol className="space-y-2">
      {items.map((s, i) => (
        <li key={i} className="rounded-xl bg-surface-2">
          <button
            type="button"
            className="flex w-full items-start gap-3 px-3.5 py-3 text-left"
            aria-expanded={!!open[i]}
            onClick={() => setOpen((o) => ({ ...o, [i]: !o[i] }))}
          >
            <span className="mt-0.5 text-sm font-semibold text-muted tabular-nums">{i + 1}.</span>
            <span className="flex-1 font-medium">{s.q}</span>
            <Icon name={open[i] ? 'chevron-up' : 'chevron-down'} size={18} className="mt-0.5 shrink-0 text-muted" />
          </button>
          {open[i] && <p className="px-3.5 pb-3.5 pl-10 text-ink-2 anim-fade-up">{s.a}</p>}
        </li>
      ))}
    </ol>
  )
}

export const KIND_LABEL: Record<MnemonicKind, { label: string; title: string; cls: string }> = {
  true: { label: 'совпадает с происхождением', title: 'Созвучие отражает настоящее значение названия', cls: 'bg-good-soft text-good' },
  sound: { label: 'только для запоминания', title: 'Просто созвучие — это не этимология названия', cls: 'bg-warn-soft text-warn' },
  image: { label: 'образ', title: 'Картинка или сценка для запоминания', cls: 'bg-accent-soft text-accent' },
}

export function KindBadge({ kind }: { kind: MnemonicKind }) {
  const k = KIND_LABEL[kind]
  return (
    <span title={k.title} className={cx('inline-flex rounded-full px-2 py-0.5 text-[0.7rem] font-semibold tracking-wide whitespace-nowrap', k.cls)}>
      {k.label}
    </span>
  )
}

/** One association: toponym, meaning from the original answer, the hook and its honest type. */
export function MnemonicItem({ m, hidden, onReveal }: { m: Mnemonic; hidden?: boolean; onReveal?: () => void }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <span className="font-semibold">{m.toponym}</span>
          {m.country !== m.toponym && <span className="ml-2 text-xs text-muted">{m.country}</span>}
        </div>
        {!hidden && <KindBadge kind={m.kind} />}
      </div>
      {hidden ? (
        <button type="button" onClick={onReveal} className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-medium text-ink-2 hover:border-line-strong">
          <Icon name="eye" size={15} />
          Что означает?
        </button>
      ) : (
        <>
          <p className="mt-1 text-ink-2">{m.meaning}</p>
          <p className="mt-2 flex gap-2 rounded-lg bg-surface px-3 py-2 text-[0.95rem]">
            <Icon name="sparkles" size={16} className="mt-0.5 shrink-0 text-gen" />
            <span>{m.hook}</span>
          </p>
        </>
      )}
    </div>
  )
}

/** All generated materials for one question. */
export function StudyMaterials({ m }: { m: SM }) {
  return (
    <div className="space-y-4">
      {m.factCheck && m.factCheck.length > 0 && <FactChecks items={m.factCheck} />}
      <Block title="Краткий конспект" icon="zap" tone="bg-accent-soft text-accent">
        <p className="leading-relaxed text-ink-2">
          <Md text={m.summary} />
        </p>
      </Block>
      {m.mnemonics && m.mnemonics.length > 0 && (
        <Block title="Ассоциации для запоминания" icon="sparkles" tone="bg-gen-soft text-gen">
          <p className="mb-3 text-sm text-muted">
            Значения — из оригинального ответа. Метка «только для запоминания» означает, что созвучие придумано и происхождение названия не объясняет.
          </p>
          <div className="space-y-2">
            {m.mnemonics.map((x) => (
              <MnemonicItem key={x.id} m={x} />
            ))}
          </div>
        </Block>
      )}
      <Block title="Тезисы для устного ответа" icon="list">
        <ol className="space-y-2">
          {m.keyPoints.map((k, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold text-ink-2 tabular-nums">{i + 1}</span>
              <span className="text-ink-2">
                <Md text={k} />
              </span>
            </li>
          ))}
        </ol>
      </Block>
      <Block title="Понятия и определения" icon="book">
        <dl className="divide-y divide-line">
          {m.terms.map((t, i) => (
            <div key={i} className="py-2.5 first:pt-0 last:pb-0">
              <dt className="font-semibold">{t.term}</dt>
              <dd className="mt-0.5 text-ink-2">
                <Md text={t.definition} />
              </dd>
            </div>
          ))}
        </dl>
      </Block>
      {m.classifications && m.classifications.length > 0 && (
        <Block title="Классификации" icon="grid">
          <div className="grid gap-3 sm:grid-cols-2">
            {m.classifications.map((c, i) => (
              <div key={i} className="rounded-xl bg-surface-2 p-3.5">
                <div className="mb-1.5 font-semibold">{c.title}</div>
                <ul className="space-y-1 text-sm text-ink-2">
                  {c.items.map((it, j) => (
                    <li key={j} className="flex gap-2">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-faint" />
                      <Md text={it} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Block>
      )}
      {m.patterns && m.patterns.length > 0 && (
        <Block title="Закономерности" icon="target">
          <ul className="space-y-2 text-ink-2">
            {m.patterns.map((p, i) => (
              <li key={i} className="flex gap-2">
                <Icon name="arrow-right" size={16} className="mt-1 shrink-0 text-faint" />
                <Md text={p} />
              </li>
            ))}
          </ul>
        </Block>
      )}
      {m.formulas && m.formulas.length > 0 && (
        <Block title="Формулы" icon="sparkles">
          <div className="space-y-3">
            {m.formulas.map((f, i) => (
              <FormulaView key={i} f={f} />
            ))}
          </div>
        </Block>
      )}
      <Block title="Примеры" icon="flag">
        <ul className="space-y-2 text-ink-2">
          {m.examples.map((e, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-faint" />
              <Md text={e} />
            </li>
          ))}
        </ul>
      </Block>
      <Block title="Вопросы для самопроверки" icon="target">
        <SelfCheck items={m.selfCheck} />
      </Block>
    </div>
  )
}
