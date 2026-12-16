import { useEffect, useState } from 'react'
import type { Content, DisciplineMeta, SearchDoc, StudyMap, TestItem } from './types'

const BASE = import.meta.env.BASE_URL
const cache = new Map<string, Promise<unknown>>()

export function dataUrl(path: string) {
  return `${BASE}data/${path}`
}

function fetchJson<T>(path: string): Promise<T> {
  let p = cache.get(path) as Promise<T> | undefined
  if (!p) {
    p = fetch(dataUrl(path)).then((r) => {
      if (!r.ok) throw new Error(`Не удалось загрузить ${path} (${r.status})`)
      return r.json() as Promise<T>
    })
    p.catch(() => cache.delete(path))
    cache.set(path, p)
  }
  return p
}

export const loadIndex = () =>
  fetchJson<{ version: number; disciplines: DisciplineMeta[] }>('index.json').then((x) => x.disciplines)
export const loadContent = (id: string) =>
  fetchJson<Content>(`${id}/content.json`).then((c) => {
    // image paths are stored relative to the site root
    return c
  })
export const loadStudy = (id: string) => fetchJson<StudyMap>(`${id}/study.json`)
export const loadTests = (id: string) => fetchJson<TestItem[]>(`${id}/tests.json`)
export const loadSearch = (id: string) => fetchJson<SearchDoc[]>(`${id}/search.json`)

export interface Async<T> {
  data: T | undefined
  error: Error | undefined
  loading: boolean
}

export function useAsync<T>(fn: (() => Promise<T>) | null, deps: unknown[]): Async<T> {
  const [state, setState] = useState<Async<T>>({ data: undefined, error: undefined, loading: !!fn })
  useEffect(() => {
    if (!fn) {
      setState({ data: undefined, error: undefined, loading: false })
      return
    }
    let alive = true
    setState((s) => ({ data: s.data, error: undefined, loading: true }))
    fn().then(
      (data) => alive && setState({ data, error: undefined, loading: false }),
      (error: Error) => alive && setState({ data: undefined, error, loading: false }),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}

export function useIndex() {
  return useAsync(loadIndex, [])
}

export function useDiscipline(id: string | undefined) {
  const index = useIndex()
  const content = useAsync(id ? () => loadContent(id) : null, [id])
  const meta = index.data?.find((d) => d.id === id)
  return {
    meta,
    content: content.data,
    loading: index.loading || content.loading,
    error: index.error || (index.data && !meta ? new Error('Дисциплина не найдена') : content.error),
  }
}

export function useStudy(id: string | undefined) {
  return useAsync(id ? () => loadStudy(id) : null, [id])
}

export function useTests(id: string | undefined) {
  return useAsync(id ? () => loadTests(id) : null, [id])
}

/** Fix relative image paths inside answer HTML so they resolve against the deployed base. */
export function resolveHtml(html: string) {
  return html.replace(/src="data\//g, `src="${BASE}data/`)
}

export function questionLabel(q: { ticket: number | null; n: number }) {
  return q.ticket ? `Билет ${q.ticket} · вопрос ${q.n}` : `Вопрос ${q.n}`
}
