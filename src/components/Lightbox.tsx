import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'

/** Full-screen image viewer with pinch / wheel / double-tap zoom and drag to pan. */
export function Lightbox({ src, alt, caption, onClose }: { src: string; alt: string; caption?: string; onClose: () => void }) {
  const [scale, setScale] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; scale: number } | null>(null)
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  const lastTap = useRef(0)
  const closeBtn = useRef<HTMLButtonElement>(null)

  const clamp = (s: number) => Math.max(1, Math.min(6, s))
  const reset = () => {
    setScale(1)
    setPos({ x: 0, y: 0 })
  }
  const zoomBy = useCallback((f: number) => {
    setScale((s) => {
      const ns = clamp(s * f)
      if (ns === 1) setPos({ x: 0, y: 0 })
      return ns
    })
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === '+' || e.key === '=') zoomBy(1.4)
      if (e.key === '-') zoomBy(1 / 1.4)
      if (e.key === '0') reset()
    }
    document.addEventListener('keydown', onKey)
    const o = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtn.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = o
    }
  }, [onClose, zoomBy])

  const onPointerDown = (e: React.PointerEvent) => {
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale }
      drag.current = null
    } else if (pointers.current.size === 1) {
      drag.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y }
      const now = Date.now()
      if (now - lastTap.current < 300) {
        if (scale > 1) reset()
        else setScale(2.5)
        lastTap.current = 0
      } else lastTap.current = now
    }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      setScale(clamp((pinch.current.scale * d) / pinch.current.dist))
    } else if (drag.current && scale > 1) {
      setPos({ x: drag.current.px + (e.clientX - drag.current.x), y: drag.current.py + (e.clientY - drag.current.y) })
    }
  }
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    if (pointers.current.size === 0) {
      drag.current = null
      if (scale <= 1.02) reset()
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col bg-black/92 text-white anim-fade-up" role="dialog" aria-modal="true" aria-label={alt || 'Просмотр изображения'}>
      <div className="flex items-center justify-between gap-2 p-2 sm:p-3">
        <div className="flex gap-1">
          <button className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-white/10" onClick={() => zoomBy(1 / 1.4)} aria-label="Уменьшить">
            <Icon name="minus" />
          </button>
          <button className="flex h-11 min-w-14 items-center justify-center rounded-xl px-2 text-sm tabular-nums hover:bg-white/10" onClick={reset} aria-label="Сбросить масштаб">
            {Math.round(scale * 100)}%
          </button>
          <button className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-white/10" onClick={() => zoomBy(1.4)} aria-label="Увеличить">
            <Icon name="plus" />
          </button>
        </div>
        <button ref={closeBtn} className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-white/10" onClick={onClose} aria-label="Закрыть">
          <Icon name="x" />
        </button>
      </div>
      <div
        className="relative flex flex-1 touch-none items-center justify-center overflow-hidden select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={(e) => zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15)}
        onClick={(e) => {
          if (e.target === e.currentTarget && scale === 1) onClose()
        }}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="max-h-full max-w-full rounded-lg bg-white object-contain"
          style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})`, transition: pointers.current.size ? 'none' : 'transform .2s ease', cursor: scale > 1 ? 'grab' : 'zoom-in' }}
        />
      </div>
      {caption && <p className="mx-auto max-w-3xl px-4 pt-2 pb-4 text-center text-sm text-white/75 safe-bottom">{caption}</p>}
    </div>,
    document.body,
  )
}
