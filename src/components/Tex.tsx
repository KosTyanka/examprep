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

const TEXT_CMDS = /\\(?:text|textrm|textit|textbf|mathrm|mathit|mathbf|operatorname|mbox)\s*$/

/**
 * Cyrillic letters are not valid in KaTeX math mode (they render in a fallback font and trigger warnings).
 * Wrap runs of Cyrillic outside \text{…}-like groups into \text{…}.
 */
export function wrapCyrillic(tex: string): string {
  let out = ''
  const stack: boolean[] = [] // per open brace: is it a text group?
  let i = 0
  while (i < tex.length) {
    const c = tex[i]
    if (c === '\\' && i + 1 < tex.length) {
      const m = /^\\[a-zA-Z]+|^\\./.exec(tex.slice(i))!
      out += m[0]
      i += m[0].length
      continue
    }
    if (c === '{') {
      stack.push(TEXT_CMDS.test(out) || stack.includes(true))
      out += c
      i++
      continue
    }
    if (c === '}') {
      stack.pop()
      out += c
      i++
      continue
    }
    if (/[А-Яа-яЁё]/.test(c) && !stack.includes(true)) {
      const m = /^[А-Яа-яЁё]+(?:[ .,-]+[А-Яа-яЁё]+)*/.exec(tex.slice(i))!
      out += `\\text{${m[0]}}`
      i += m[0].length
      continue
    }
    out += c
    i++
  }
  return out
}

export function Tex({ tex, display }: { tex: string; display?: boolean }) {
  const [html, setHtml] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    loadKatex().then((k) => {
      if (!alive) return
      try {
        setHtml(k.renderToString(wrapCyrillic(tex), { displayMode: !!display, throwOnError: false, strict: 'ignore', output: 'htmlAndMathml' }))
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
        span.innerHTML = k.renderToString(wrapCyrillic(m[2]), { displayMode: m[1] === '[', throwOnError: false, strict: 'ignore' })
        frag.appendChild(span)
      } else if (p) frag.appendChild(document.createTextNode(p))
    }
    node.parentNode?.replaceChild(frag, node)
  }
}
