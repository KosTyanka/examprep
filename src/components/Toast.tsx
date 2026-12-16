import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

type Listener = (msg: string) => void
const listeners = new Set<Listener>()

export function toast(msg: string) {
  listeners.forEach((l) => l(msg))
}

export function Toaster() {
  const [items, setItems] = useState<{ id: number; msg: string }[]>([])
  useEffect(() => {
    const l: Listener = (msg) => {
      const id = Date.now() + Math.random()
      setItems((xs) => [...xs.slice(-2), { id, msg }])
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 2600)
    }
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite" role="status">
      {items.map((t) => (
        <div key={t.id} className="rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-bg shadow-pop anim-pop">
          {t.msg}
        </div>
      ))}
    </div>,
    document.body,
  )
}

/** Share a deep link: native share sheet on phones, clipboard elsewhere. */
export async function shareLink(path: string, title: string) {
  const url = `${location.origin}${location.pathname}#${path}`
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title, url })
      return
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return // user closed the share sheet
    /* share not allowed in this browser: fall back to the clipboard below */
  }
  try {
    await navigator.clipboard.writeText(url)
    toast('Ссылка скопирована')
  } catch {
    window.prompt('Скопируйте ссылку', url)
  }
}
