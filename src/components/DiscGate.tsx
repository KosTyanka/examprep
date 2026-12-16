import { useEffect, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { useDiscipline } from '../lib/data'
import type { Content, DisciplineMeta } from '../lib/types'
import { Page } from './Layout'
import { ErrorState, LinkButton, EmptyState, PageSkeleton } from './ui'

/** Loads the discipline from the :disc route param and renders children once ready. */
export function DiscGate({ children, title }: { children: (meta: DisciplineMeta, content: Content) => ReactNode; title?: (m: DisciplineMeta) => string }) {
  const { disc } = useParams()
  const { meta, content, loading, error } = useDiscipline(disc)
  useEffect(() => {
    if (meta) document.title = `${title ? title(meta) + ' · ' : ''}${meta.short} — ExamPrep`
    return () => {
      document.title = 'ExamPrep — подготовка к экзаменам'
    }
  }, [meta, title])
  if (error)
    return (
      <Page>
        {error.message.includes('не найдена') ? (
          <EmptyState icon="alert" title="Дисциплина не найдена" action={<LinkButton to="/">На главную</LinkButton>} />
        ) : (
          <ErrorState error={error} />
        )}
      </Page>
    )
  if (loading || !meta || !content) return <PageSkeleton />
  return <>{children(meta, content)}</>
}
