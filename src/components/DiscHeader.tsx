import { NavLink } from 'react-router-dom'
import type { DisciplineMeta } from '../lib/types'
import { cx } from '../lib/utils'
import { Icon } from './Icon'

export const MODES = [
  { path: '', label: 'Обзор', icon: 'grid' },
  { path: '/questions', label: 'Все вопросы', icon: 'list' },
  { path: '/review', label: 'Повторение', icon: 'zap' },
  { path: '/cards', label: 'Карточки', icon: 'cards' },
  { path: '/test', label: 'Тесты', icon: 'test' },
  { path: '/exam', label: 'Экзамен', icon: 'timer' },
  { path: '/mnemonics', label: 'Ассоциации', icon: 'sparkles', optional: true },
]

/** Modes available for a discipline (optional ones only when it has that content). */
export function modesFor(meta: DisciplineMeta) {
  return MODES.filter((m) => !('optional' in m) || (m.path === '/mnemonics' && (meta.mnemonics ?? 0) > 0))
}

export function DiscIcon({ meta, size = 44 }: { meta: Pick<DisciplineMeta, 'icon' | 'color'>; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-2xl"
      style={{ width: size, height: size, color: meta.color, background: `color-mix(in srgb, ${meta.color} 14%, transparent)` }}
    >
      <Icon name={meta.icon} size={Math.round(size * 0.5)} />
    </span>
  )
}

/** Discipline title + horizontally scrollable mode switcher. */
export function DiscHeader({ meta, compact }: { meta: DisciplineMeta; compact?: boolean }) {
  const base = `/d/${meta.id}`
  return (
    <div className="mb-5 sm:mb-7">
      {!compact && (
        <div className="mb-4 flex items-center gap-3">
          <DiscIcon meta={meta} size={40} />
          <div className="min-w-0">
            <div className="text-xs font-medium tracking-wide text-muted uppercase">Дисциплина</div>
            <h1 className="truncate text-lg leading-tight font-semibold sm:text-xl">{meta.title}</h1>
          </div>
        </div>
      )}
      <nav className="-mx-4 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:px-0" aria-label="Режимы обучения">
        <div className="flex w-max gap-1.5 rounded-2xl sm:w-full sm:bg-surface-2 sm:p-1">
          {modesFor(meta).map((m) => (
            <NavLink
              key={m.path}
              to={base + m.path}
              end
              className={({ isActive }) =>
                cx(
                  'flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap transition-all sm:flex-1 sm:justify-center',
                  isActive ? 'bg-ink text-bg sm:bg-surface sm:text-ink sm:shadow-sm' : 'bg-surface-2 text-muted hover:text-ink sm:bg-transparent',
                )
              }
            >
              <Icon name={m.icon} size={16} />
              {m.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
