import { useEffect, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useStore, type Theme } from '../lib/store'
import { cx } from '../lib/utils'
import { Icon } from './Icon'
import { Toaster } from './Toast'

const NAV = [
  { to: '/', label: 'Главная', icon: 'home', end: true },
  { to: '/search', label: 'Поиск', icon: 'search' },
  { to: '/favorites', label: 'Избранное', icon: 'star' },
  { to: '/progress', label: 'Прогресс', icon: 'chart' },
]

export function useApplyTheme() {
  const theme = useStore((s) => s.theme)
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#16171b' : '#f6f5f1'))
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

const THEME_NEXT: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' }
const THEME_LABEL: Record<Theme, string> = { system: 'Тема: как в системе', light: 'Тема: светлая', dark: 'Тема: тёмная' }
const THEME_ICON: Record<Theme, string> = { system: 'monitor', light: 'sun', dark: 'moon' }

export function ThemeButton({ className }: { className?: string }) {
  const theme = useStore((s) => s.theme)
  const setTheme = useStore((s) => s.setTheme)
  return (
    <button
      type="button"
      onClick={() => setTheme(THEME_NEXT[theme])}
      className={cx('flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 transition-colors hover:bg-surface-2', className)}
      aria-label={`${THEME_LABEL[theme]}. Переключить`}
      title={THEME_LABEL[theme]}
    >
      <Icon name={THEME_ICON[theme]} />
    </button>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])
  return null
}

export function Layout() {
  useApplyTheme()
  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollToTop />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
        К содержимому
      </a>
      <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/85 backdrop-blur-md supports-[backdrop-filter]:bg-bg/70">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:px-5">
          <Link to="/" className="mr-auto flex items-center gap-2.5 rounded-lg py-1 pr-2 font-semibold tracking-tight" aria-label="ExamPrep — на главную">
            <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-accent text-accent-ink">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 6.5A1.5 1.5 0 0 1 6.5 5H15a4 4 0 0 1 4 4v10H9a4 4 0 0 1-4-4z" />
                <path d="M9 10h6M9 14h4" />
              </svg>
            </span>
            <span className="text-[1.05rem]">ExamPrep</span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Основная навигация">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  cx('flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors', isActive ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink hover:bg-surface-2/60')
                }
              >
                <Icon name={n.icon} size={17} />
                {n.label}
              </NavLink>
            ))}
          </nav>
          <Link to="/search" className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-2 hover:bg-surface-2 md:hidden" aria-label="Поиск">
            <Icon name="search" />
          </Link>
          <ThemeButton />
        </div>
      </header>
      <main id="main" className="flex-1 pb-24 md:pb-12">
        <Outlet />
      </main>
      <footer className="hidden border-t border-line py-6 text-center text-xs text-faint md:block">
        ExamPrep · учебные материалы для самоподготовки · прогресс хранится только в вашем браузере
      </footer>
      <BottomNav />
      <Toaster />
    </div>
  )
}

function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/92 backdrop-blur-md md:hidden safe-bottom" aria-label="Нижняя навигация">
      <div className="mx-auto grid max-w-md grid-cols-4">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => cx('flex h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium transition-colors', isActive ? 'text-accent' : 'text-muted')}
          >
            {({ isActive }) => (
              <>
                <Icon name={n.icon} size={22} filled={isActive && n.icon === 'star'} />
                {n.label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export function Page({ children, className, wide }: { children: ReactNode; className?: string; wide?: boolean }) {
  return <div className={cx('mx-auto w-full px-4 pt-5 sm:px-6 sm:pt-8', wide ? 'max-w-6xl' : 'max-w-3xl', className)}>{children}</div>
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="-ml-2 mb-3 inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink">
      <Icon name="chevron-left" size={18} />
      <span className="truncate">{children}</span>
    </Link>
  )
}
