import { Page } from '../components/Layout'
import { EmptyState, LinkButton } from '../components/ui'

export default function NotFound() {
  return (
    <Page>
      <EmptyState icon="alert" title="Страница не найдена" action={<LinkButton to="/" variant="primary">На главную</LinkButton>}>
        Возможно, ссылка устарела или содержит опечатку.
      </EmptyState>
    </Page>
  )
}
