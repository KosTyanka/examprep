import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { DiscIcon } from '../components/DiscHeader'
import { Icon } from '../components/Icon'
import { Page } from '../components/Layout'
import { toast } from '../components/Toast'
import { Button, Card, ConfirmDialog, ProgressBar, SectionTitle, Segmented } from '../components/ui'
import { useIndex } from '../lib/data'
import { countPrefix, exportState, sanitizeImport, useStore, type Theme } from '../lib/store'
import { cx, fmtDate, fmtDuration, pct } from '../lib/utils'

export default function Progress() {
  const index = useIndex()
  const s = useStore()
  const [confirm, setConfirm] = useState<null | 'all' | string>(null)
  const [pendingImport, setPendingImport] = useState<ReturnType<typeof sanitizeImport> | null>(null)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    document.title = 'Прогресс — ExamPrep'
  }, [])

  const doExport = () => {
    const blob = new Blob([exportState()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `examprep-progress-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    toast('Файл прогресса сохранён')
  }
  const onFile = async (f: File | undefined) => {
    if (!f) return
    try {
      if (f.size > 5_000_000) throw new Error('Файл слишком большой')
      const data = sanitizeImport(JSON.parse(await f.text()))
      setPendingImport(data)
    } catch (e) {
      toast(`Не удалось импортировать: ${(e as Error).message}`)
    } finally {
      if (file.current) file.current.value = ''
    }
  }

  const discTitle = new Map(index.data?.map((d) => [d.id, d.short]))
  const runs = s.testHistory
  const exams = s.exams

  return (
    <Page wide>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Прогресс и статистика</h1>
      <p className="mb-6 text-muted">Данные хранятся только в этом браузере. Сохраните файл прогресса, чтобы перенести его на другое устройство.</p>

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section>
            <SectionTitle>По дисциплинам</SectionTitle>
            <div className="space-y-3">
              {index.data?.map((d) => {
                const studied = countPrefix(s.studied, d.id)
                const known = Object.entries(s.cards).filter(([k, c]) => k.startsWith(d.id + '/') && c.box >= 3).length
                const dr = runs.filter((r) => r.disc === d.id)
                const avg = dr.length ? Math.round((dr.reduce((a, r) => a + r.correct / Math.max(1, r.total), 0) / dr.length) * 100) : null
                const mistakes = countPrefix(s.mistakes, d.id)
                return (
                  <Card key={d.id} className="p-4 sm:p-5">
                    <div className="flex items-center gap-3">
                      <DiscIcon meta={d} size={38} />
                      <Link to={`/d/${d.id}`} className="min-w-0 flex-1 font-semibold leading-snug hover:text-accent">
                        {d.title}
                      </Link>
                      <button type="button" onClick={() => setConfirm(d.id)} className="flex h-10 w-10 items-center justify-center rounded-xl text-faint hover:bg-surface-2 hover:text-bad" aria-label={`Сбросить прогресс: ${d.title}`} title="Сбросить прогресс дисциплины">
                        <Icon name="trash" size={18} />
                      </button>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
                      <div>
                        <div className="text-xs text-muted">Вопросы</div>
                        <div className="font-semibold tabular-nums">
                          {studied}/{d.questions}
                        </div>
                        <ProgressBar value={pct(studied, d.questions)} color={d.color} className="mt-1.5 h-1.5" />
                      </div>
                      <div>
                        <div className="text-xs text-muted">Карточки освоены</div>
                        <div className="font-semibold tabular-nums">
                          {known}/{d.cards}
                        </div>
                        <ProgressBar value={pct(known, d.cards)} color={d.color} className="mt-1.5 h-1.5" />
                      </div>
                      <div>
                        <div className="text-xs text-muted">Тесты</div>
                        <div className="font-semibold tabular-nums">
                          {dr.length}
                          {avg !== null && <span className="font-normal text-muted"> · {avg}%</span>}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-muted">Ошибки</div>
                        {mistakes ? (
                          <Link to={`/d/${d.id}/test?mode=mistakes`} className="font-semibold text-bad hover:underline">
                            {mistakes} → повторить
                          </Link>
                        ) : (
                          <div className="font-semibold text-good">0</div>
                        )}
                      </div>
                    </div>
                  </Card>
                )
              })}
            </div>
          </section>

          <section>
            <SectionTitle>История тестирований</SectionTitle>
            {runs.length === 0 ? (
              <Card className="p-5 text-sm text-muted">Вы ещё не проходили тесты.</Card>
            ) : (
              <Card className="divide-y divide-line">
                {runs.slice(0, 30).map((r) => {
                  const sc = pct(r.correct, r.total)
                  return (
                    <div key={r.id} className="flex items-center gap-3 p-3.5">
                      <span className={cx('w-14 shrink-0 rounded-lg py-1 text-center text-sm font-semibold tabular-nums', sc >= 85 ? 'bg-good-soft text-good' : sc >= 60 ? 'bg-warn-soft text-warn' : 'bg-bad-soft text-bad')}>{sc}%</span>
                      <div className="min-w-0 flex-1 text-sm">
                        <div className="font-medium">{discTitle.get(r.disc) ?? r.disc}</div>
                        <div className="text-xs text-muted">
                          {fmtDate(r.date)} · {r.correct}/{r.total} · {fmtDuration(r.durationSec)}
                          {r.mode === 'mistakes' || r.mode === 'retry' ? ' · работа над ошибками' : ''}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </Card>
            )}
          </section>

          {exams.length > 0 && (
            <section>
              <SectionTitle>Симуляции экзамена</SectionTitle>
              <Card className="divide-y divide-line">
                {exams.slice(0, 20).map((e) => {
                  const v = Object.values(e.grades)
                  const avg = v.reduce((a, b) => a + b, 0) / Math.max(1, v.length)
                  return (
                    <div key={e.id} className="flex items-center justify-between gap-3 p-3.5 text-sm">
                      <div>
                        <div className="font-medium">
                          {discTitle.get(e.disc)} · {e.ticket ? `билет № ${e.ticket}` : 'набор вопросов'}
                        </div>
                        <div className="text-xs text-muted">
                          {fmtDate(e.date)} · подготовка {fmtDuration(e.prepSec)}
                        </div>
                      </div>
                      <span className="font-semibold tabular-nums">{avg.toFixed(1)} / 3</span>
                    </div>
                  )
                })}
              </Card>
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <Card className="p-5">
            <div className="mb-3 font-semibold">Оформление</div>
            <div className="flex items-center justify-between gap-2">
              <Segmented<Theme>
                ariaLabel="Тема"
                value={s.theme}
                onChange={s.setTheme}
                options={[
                  { value: 'light', label: 'Светлая' },
                  { value: 'dark', label: 'Тёмная' },
                  { value: 'system', label: 'Авто' },
                ]}
              />

            </div>
          </Card>
          <Card className="p-5">
            <div className="mb-1 font-semibold">Перенос прогресса</div>
            <p className="mb-4 text-sm text-muted">Экспорт создаёт JSON-файл со всеми отметками, карточками и историей.</p>
            <div className="grid gap-2">
              <Button icon="download" onClick={doExport}>
                Экспортировать прогресс
              </Button>
              <Button icon="upload" onClick={() => file.current?.click()}>
                Импортировать из файла
              </Button>
              <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Файл прогресса" />
            </div>
          </Card>
          <Card className="p-5">
            <div className="mb-1 font-semibold text-bad">Сброс</div>
            <p className="mb-4 text-sm text-muted">Удаляет весь прогресс во всех дисциплинах. Действие необратимо — сначала сделайте экспорт.</p>
            <Button variant="danger" icon="trash" className="w-full" onClick={() => setConfirm('all')}>
              Сбросить весь прогресс
            </Button>
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        danger
        title={confirm === 'all' ? 'Сбросить весь прогресс?' : 'Сбросить прогресс дисциплины?'}
        text={
          confirm === 'all'
            ? 'Будут удалены отметки изученного, избранное, состояние карточек, история тестов и экзаменов. Отменить это действие нельзя.'
            : `Будет удалён весь прогресс по дисциплине «${index.data?.find((d) => d.id === confirm)?.title ?? ''}». Отменить это действие нельзя.`
        }
        confirmLabel="Сбросить"
        onConfirm={() => {
          if (confirm === 'all') s.resetAll()
          else if (confirm) s.resetDiscipline(confirm)
          toast('Прогресс сброшен')
        }}
      />
      <ConfirmDialog
        open={pendingImport !== null}
        onClose={() => setPendingImport(null)}
        title="Импортировать прогресс?"
        text={`Текущий прогресс в этом браузере будет заменён данными из файла (изучено вопросов: ${Object.keys(pendingImport?.studied ?? {}).length}, карточек: ${Object.keys(pendingImport?.cards ?? {}).length}, тестов: ${pendingImport?.testHistory?.length ?? 0}).`}
        confirmLabel="Импортировать"
        onConfirm={() => {
          if (pendingImport) s.importState(pendingImport)
          toast('Прогресс импортирован')
        }}
      />
    </Page>
  )
}
