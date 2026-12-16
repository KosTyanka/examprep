import { useEffect, useState } from 'react'

type Katex = typeof import('katex').default
let katexPromise: Promise<Katex> | null = null

/** KaTeX is loaded only when a page actually contains formulas. */
export function loadKatex() {
  if (!katexPromise) {
    katexPromise = Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([m]) => m.default)
  }
  return katexPromise
}

export function Tex({ tex, display }: { tex: string; display?: boolean }) {
  const [html, setHtml] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    loadKatex().then((k) => {
      if (!alive) return
      try {
        setHtml(k.renderToString(tex, { displayMode: !!display, throwOnError: false, strict: 'ignore', output: 'htmlAndMathml' }))
      } catch {
        setHtml(null)
      }
    })
    return () => {
      alive = false
    }
  }, [tex, display])
  if (html === null) return <code className="text-sm text-muted">{tex}</code>
  return <span className={display ? 'block overflow-x-auto overflow-y-hidden py-1' : undefined} dangerouslySetInnerHTML={{ __html: html }} />
}

/** Render \( … \) and \[ … \] delimiters inside an already-rendered DOM subtree. */
export async function renderMathIn(el: HTMLElement) {
  const k = await loadKatex()
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) {
    const t = walker.currentNode as Text
    if (/\\\(|\\\[/.test(t.data)) nodes.push(t)
  }
  for (const node of nodes) {
    const parts = node.data.split(/(\\\(.+?\\\)|\\\[.+?\\\])/s)
    if (parts.length < 2) continue
    const frag = document.createDocumentFragment()
    for (const p of parts) {
      const m = /^\\([([])(.+)\\[)\]]$/s.exec(p)
      if (m) {
        const span = document.createElement('span')
        span.innerHTML = k.renderToString(m[2], { displayMode: m[1] === '[', throwOnError: false, strict: 'ignore' })
        frag.appendChild(span)
      } else if (p) frag.appendChild(document.createTextNode(p))
    }
    node.parentNode?.replaceChild(frag, node)
  }
}
