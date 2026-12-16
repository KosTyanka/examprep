import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

export type Theme = 'light' | 'dark' | 'system'
export type CardGrade = 'again' | 'hard' | 'good'

export interface CardState {
  box: number // 0..5
  due: number // timestamp
  seen: number
  lapses: number
  last: CardGrade
  at: number
}

export interface TestRun {
  id: string
  disc: string
  date: number
  total: number
  correct: number
  durationSec: number
  mode: string
  wrong: string[] // test item ids
}

export interface ExamRun {
  id: string
  disc: string
  date: number
  ticket: number | null
  qids: string[]
  grades: Record<string, number> // 0..3
  prepSec: number
}

export interface ExamSettings {
  prepMinutes: number
  hideAnswers: boolean
}

interface State {
  theme: Theme
  studied: Record<string, number>
  favorites: Record<string, number>
  lastVisited: Record<string, string>
  cards: Record<string, CardState>
  testHistory: TestRun[]
  mistakes: Record<string, { count: number; last: number }>
  exams: ExamRun[]
  examGrades: Record<string, { grade: number; date: number }>
  examSettings: ExamSettings
}

interface Actions {
  setTheme: (t: Theme) => void
  toggleStudied: (disc: string, qid: string, value?: boolean) => void
  toggleFavorite: (disc: string, qid: string) => void
  visit: (disc: string, qid: string) => void
  gradeCard: (disc: string, cardId: string, grade: CardGrade) => void
  resetCards: (disc: string) => void
  addTestRun: (run: TestRun, answers: { id: string; correct: boolean }[]) => void
  clearMistake: (disc: string, testId: string) => void
  addExam: (run: ExamRun) => void
  setExamSettings: (s: Partial<ExamSettings>) => void
  importState: (s: Partial<State>) => void
  resetAll: () => void
  resetDiscipline: (disc: string) => void
}

const initial: State = {
  theme: 'system',
  studied: {},
  favorites: {},
  lastVisited: {},
  cards: {},
  testHistory: [],
  mistakes: {},
  exams: [],
  examGrades: {},
  examSettings: { prepMinutes: 20, hideAnswers: true },
}

export const key = (disc: string, id: string) => `${disc}/${id}`

const MIN = 60_000
const DAY = 86_400_000
/** Intervals per Leitner box (box 0 = learning). Short intervals suit exam cramming. */
export const BOX_INTERVALS = [1 * MIN, 10 * MIN, 1 * DAY, 3 * DAY, 7 * DAY, 16 * DAY]

export function nextCardState(prev: CardState | undefined, grade: CardGrade, now = Date.now()): CardState {
  const box = prev?.box ?? 0
  let nb: number
  if (grade === 'again') nb = 0
  else if (grade === 'hard') nb = Math.max(1, Math.min(box, 2))
  else nb = Math.min(5, box + 1)
  return {
    box: nb,
    due: now + BOX_INTERVALS[nb],
    seen: (prev?.seen ?? 0) + 1,
    lapses: (prev?.lapses ?? 0) + (grade === 'again' ? 1 : 0),
    last: grade,
    at: now,
  }
}

function dropPrefix<T>(rec: Record<string, T>, disc: string): Record<string, T> {
  const out: Record<string, T> = {}
  for (const [k, v] of Object.entries(rec)) if (!k.startsWith(disc + '/')) out[k] = v
  return out
}

export const useStore = create<State & Actions>()(
  persist(
    (set) => ({
      ...initial,
      setTheme: (theme) => set({ theme }),
      toggleStudied: (disc, qid, value) =>
        set((s) => {
          const k = key(disc, qid)
          const on = value ?? !s.studied[k]
          const studied = { ...s.studied }
          if (on) studied[k] = Date.now()
          else delete studied[k]
          return { studied }
        }),
      toggleFavorite: (disc, qid) =>
        set((s) => {
          const k = key(disc, qid)
          const favorites = { ...s.favorites }
          if (favorites[k]) delete favorites[k]
          else favorites[k] = Date.now()
          return { favorites }
        }),
      visit: (disc, qid) => set((s) => (s.lastVisited[disc] === qid ? s : { lastVisited: { ...s.lastVisited, [disc]: qid } })),
      gradeCard: (disc, cardId, grade) =>
        set((s) => {
          const k = key(disc, cardId)
          return { cards: { ...s.cards, [k]: nextCardState(s.cards[k], grade) } }
        }),
      resetCards: (disc) => set((s) => ({ cards: dropPrefix(s.cards, disc) })),
      addTestRun: (run, answers) =>
        set((s) => {
          const mistakes = { ...s.mistakes }
          for (const a of answers) {
            const k = key(run.disc, a.id)
            if (!a.correct) mistakes[k] = { count: (mistakes[k]?.count ?? 0) + 1, last: run.date }
            else if (mistakes[k]) delete mistakes[k]
          }
          return { testHistory: [run, ...s.testHistory].slice(0, 200), mistakes }
        }),
      clearMistake: (disc, testId) =>
        set((s) => {
          const mistakes = { ...s.mistakes }
          delete mistakes[key(disc, testId)]
          return { mistakes }
        }),
      addExam: (run) =>
        set((s) => {
          const examGrades = { ...s.examGrades }
          for (const [qid, g] of Object.entries(run.grades)) examGrades[key(run.disc, qid)] = { grade: g, date: run.date }
          return { exams: [run, ...s.exams].slice(0, 200), examGrades }
        }),
      setExamSettings: (p) => set((s) => ({ examSettings: { ...s.examSettings, ...p } })),
      importState: (imp) => set(() => ({ ...initial, ...sanitizeImport(imp) })),
      resetAll: () => set((s) => ({ ...initial, theme: s.theme })),
      resetDiscipline: (disc) =>
        set((s) => ({
          studied: dropPrefix(s.studied, disc),
          favorites: dropPrefix(s.favorites, disc),
          cards: dropPrefix(s.cards, disc),
          mistakes: dropPrefix(s.mistakes, disc),
          examGrades: dropPrefix(s.examGrades, disc),
          testHistory: s.testHistory.filter((r) => r.disc !== disc),
          exams: s.exams.filter((r) => r.disc !== disc),
          lastVisited: Object.fromEntries(Object.entries(s.lastVisited).filter(([k]) => k !== disc)),
        })),
    }),
    {
      name: 'examprep-v1',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => {
        const out: Partial<State> = {}
        for (const k of Object.keys(initial) as (keyof State)[]) (out as Record<string, unknown>)[k] = s[k]
        return out as State
      },
    },
  ),
)

function isObj(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x)
}

/** Accept only known keys with the right shapes from an imported progress file. */
export function sanitizeImport(raw: unknown): Partial<State> {
  const src = isObj(raw) && isObj(raw.state) ? raw.state : raw
  if (!isObj(src)) throw new Error('Неверный формат файла')
  const out: Partial<State> = {}
  const recNum = (x: unknown) =>
    isObj(x) ? Object.fromEntries(Object.entries(x).filter(([, v]) => typeof v === 'number')) : {}
  if (src.theme === 'light' || src.theme === 'dark' || src.theme === 'system') out.theme = src.theme
  out.studied = recNum(src.studied) as Record<string, number>
  out.favorites = recNum(src.favorites) as Record<string, number>
  if (isObj(src.lastVisited))
    out.lastVisited = Object.fromEntries(Object.entries(src.lastVisited).filter(([, v]) => typeof v === 'string')) as Record<string, string>
  if (isObj(src.cards))
    out.cards = Object.fromEntries(
      Object.entries(src.cards).filter(([, v]) => isObj(v) && typeof v.box === 'number' && typeof v.due === 'number'),
    ) as Record<string, CardState>
  if (Array.isArray(src.testHistory))
    out.testHistory = src.testHistory.filter((r) => isObj(r) && typeof r.disc === 'string' && typeof r.total === 'number') as unknown as TestRun[]
  if (isObj(src.mistakes))
    out.mistakes = Object.fromEntries(Object.entries(src.mistakes).filter(([, v]) => isObj(v) && typeof v.count === 'number')) as State['mistakes']
  if (Array.isArray(src.exams))
    out.exams = src.exams.filter((r) => isObj(r) && typeof r.disc === 'string' && isObj(r.grades)) as unknown as ExamRun[]
  if (isObj(src.examGrades))
    out.examGrades = Object.fromEntries(Object.entries(src.examGrades).filter(([, v]) => isObj(v) && typeof v.grade === 'number')) as State['examGrades']
  if (isObj(src.examSettings) && typeof src.examSettings.prepMinutes === 'number')
    out.examSettings = { prepMinutes: Math.max(1, Math.min(180, src.examSettings.prepMinutes)), hideAnswers: src.examSettings.hideAnswers !== false }
  return out
}

export function exportState(): string {
  const s = useStore.getState()
  const data: Record<string, unknown> = {}
  for (const k of Object.keys(initial)) data[k] = (s as unknown as Record<string, unknown>)[k]
  return JSON.stringify({ app: 'ExamPrep', version: 1, exportedAt: new Date().toISOString(), state: data }, null, 1)
}

export function countPrefix(rec: Record<string, unknown>, disc: string) {
  let n = 0
  for (const k in rec) if (k.startsWith(disc + '/')) n++
  return n
}
