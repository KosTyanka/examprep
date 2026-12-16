import { lazy, Suspense } from 'react'
import { createHashRouter, RouterProvider, useRouteError } from 'react-router-dom'
import { Layout } from './components/Layout'
import { ErrorState, PageSkeleton } from './components/ui'
import Home from './pages/Home'

const Discipline = lazy(() => import('./pages/Discipline'))
const Questions = lazy(() => import('./pages/Questions'))
const QuestionPage = lazy(() => import('./pages/QuestionPage'))
const TicketPage = lazy(() => import('./pages/TicketPage'))
const Review = lazy(() => import('./pages/Review'))
const Mnemonics = lazy(() => import('./pages/Mnemonics'))
const Cards = lazy(() => import('./pages/Cards'))
const Tests = lazy(() => import('./pages/Tests'))
const Exam = lazy(() => import('./pages/Exam'))
const Search = lazy(() => import('./pages/Search'))
const Favorites = lazy(() => import('./pages/Favorites'))
const Progress = lazy(() => import('./pages/Progress'))
const NotFound = lazy(() => import('./pages/NotFound'))

const s = (el: React.ReactNode) => <Suspense fallback={<PageSkeleton />}>{el}</Suspense>

// Hash routing: deep links (questions, tickets) work on any static host without server rewrites.
function RouteError() {
  const err = useRouteError()
  console.error(err)
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <ErrorState error={err instanceof Error ? err : new Error('Ошибка при отображении страницы')} />
    </div>
  )
}

const router = createHashRouter([
  {
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/d/:disc', element: s(<Discipline />) },
      { path: '/d/:disc/questions', element: s(<Questions />) },
      { path: '/d/:disc/q/:qid', element: s(<QuestionPage />) },
      { path: '/d/:disc/ticket/:n', element: s(<TicketPage />) },
      { path: '/d/:disc/review', element: s(<Review />) },
      { path: '/d/:disc/mnemonics', element: s(<Mnemonics />) },
      { path: '/d/:disc/cards', element: s(<Cards />) },
      { path: '/d/:disc/test', element: s(<Tests />) },
      { path: '/d/:disc/exam', element: s(<Exam />) },
      { path: '/search', element: s(<Search />) },
      { path: '/favorites', element: s(<Favorites />) },
      { path: '/progress', element: s(<Progress />) },
      { path: '*', element: s(<NotFound />) },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
