import { key, useStore } from '../lib/store'
import type { Question } from '../lib/types'
import { questionLabel } from '../lib/data'
import { cx } from '../lib/utils'
import { Icon } from './Icon'
import { shareLink } from './Toast'

export function StudiedButton({ disc, qid, className, compact }: { disc: string; qid: string; className?: string; compact?: boolean }) {
  const on = useStore((s) => !!s.studied[key(disc, qid)])
  const toggle = useStore((s) => s.toggleStudied)
  return (
    <button
      type="button"
      onClick={() => toggle(disc, qid)}
      aria-pressed={on}
      className={cx(
        'inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-[0.95rem] font-medium transition-all active:scale-[0.98]',
        on ? 'bg-good-soft text-good' : 'border border-line bg-surface text-ink hover:border-line-strong',
        className,
      )}
    >
      <Icon name={on ? 'check-circle' : 'circle'} size={19} />
      {compact ? (on ? 'Изучено' : 'Изучил') : on ? 'Изучено' : 'Отметить изученным'}
    </button>
  )
}

export function FavButton({ disc, qid, className }: { disc: string; qid: string; className?: string }) {
  const on = useStore((s) => !!s.favorites[key(disc, qid)])
  const toggle = useStore((s) => s.toggleFavorite)
  return (
    <button
      type="button"
      onClick={() => toggle(disc, qid)}
      aria-pressed={on}
      aria-label={on ? 'Убрать из избранного' : 'Добавить в избранное'}
      title={on ? 'Убрать из избранного' : 'В избранное'}
      className={cx(
        'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-all active:scale-95',
        on ? 'bg-warn-soft text-warn' : 'border border-line bg-surface text-ink-2 hover:border-line-strong',
        className,
      )}
    >
      <Icon name="star" size={19} filled={on} />
    </button>
  )
}

export function ShareButton({ path, title, className }: { path: string; title: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => shareLink(path, title)}
      aria-label="Поделиться ссылкой"
      title="Поделиться ссылкой"
      className={cx('inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink-2 transition-all hover:border-line-strong active:scale-95', className)}
    >
      <Icon name="link" size={19} />
    </button>
  )
}

export function StatusDots({ disc, q }: { disc: string; q: Question }) {
  const studied = useStore((s) => !!s.studied[key(disc, q.id)])
  const fav = useStore((s) => !!s.favorites[key(disc, q.id)])
  return (
    <span className="flex shrink-0 items-center gap-1">
      {fav && <Icon name="star" size={15} filled className="text-warn" aria-label="В избранном" />}
      {studied ? <Icon name="check-circle" size={18} className="text-good" aria-label="Изучено" /> : <span className="h-[18px] w-[18px]" />}
    </span>
  )
}

export { questionLabel }
