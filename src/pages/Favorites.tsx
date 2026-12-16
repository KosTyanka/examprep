import { useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { DiscIcon } from '../components/DiscHeader'
import { Icon } from '../components/Icon'
import { Page } from '../components/Layout'
import { FavButton } from '../components/QuestionActions'
import { EmptyState, LinkButton, Spinner } from '../components/ui'
import { loadContent, useAsync, useIndex } from '../lib/data'
import { useStore } from '../lib/store'

export default function Favorites() {
  const favs = useStore((s) => s.favorites)
  const index = useIndex()
  const discs = useMemo(() => [...new Set(Object.keys(favs).map((k) => k.split('/')[0]))].sort(), [favs])
  const contents = useAsync(() => Promise.all(discs.map((d) => loadContent(d).catch(() => null))), [discs.join()])
  useEffect(() => {
    document.title = 'Избранное — ExamPrep'
  }, [])

  return (
    <Page>
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Избранное</h1>
      <p className="mb-6 text-muted">Вопросы, отмеченные звёздочкой, из всех дисциплин.</p>
      {discs.length === 0 ? (
        <EmptyState icon="star" title="Пока пусто" action={<LinkButton to="/">К дисциплинам</LinkButton>}>
          Нажмите ☆ на странице вопроса, чтобы сохранить его сюда.
        </EmptyState>
      ) : contents.loading || index.loading ? (
        <Spinner />
      ) : (
        <div className="space-y-7">
          {discs.map((d, i) => {
            const meta = index.data?.find((x) => x.id === d)
            const content = contents.data?.[i]
            if (!meta || !content) return null
            const qs = content.questions.filter((q) => favs[`${d}/${q.id}`])
            if (!qs.length) return null
            return (
              <section key={d}>
                <div className="mb-3 flex items-center gap-3">
                  <DiscIcon meta={meta} size={34} />
                  <h2 className="font-semibold">{meta.title}</h2>
                  <Link to={`/d/${d}/test`} className="ml-auto hidden text-sm font-medium text-accent hover:underline sm:inline">
                    Тест по избранному
                  </Link>
                </div>
                <ul className="space-y-2">
                  {qs.map((q) => (
                    <li key={q.id} className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-2 pl-4">
                      <Link to={`/d/${d}/q/${q.id}`} className="min-w-0 flex-1 py-2">
                        <span className="block text-xs text-muted">{q.ticket ? `Билет ${q.ticket} · вопрос ${q.n}` : `Вопрос ${q.n}`}</span>
                        <span className="block leading-snug font-medium">{q.title}</span>
                      </Link>
                      <FavButton disc={d} qid={q.id} />
                      <Link to={`/d/${d}/q/${q.id}`} className="hidden h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-surface-2 sm:flex" aria-label="Открыть">
                        <Icon name="chevron-right" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}
    </Page>
  )
}
