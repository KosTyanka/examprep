export type Structure = 'tickets' | 'list'

export interface DisciplineMeta {
  id: string
  title: string
  short: string
  icon: string
  color: string
  description: string
  structure: Structure
  tickets: number
  questions: number
  images: number
  tables: number
  cards: number
  tests: number
  studyCovered: number
  factChecks: number
  formulas: number
  mnemonics?: number
}

export interface Question {
  id: string
  order: number
  ticket: number | null
  n: number
  title: string
  section: string | null
  html: string
  math: boolean
  images: number
  tables: number
  chars: number
}

export interface Ticket {
  n: number
  questions: string[]
}

export interface Content {
  id: string
  title: string
  structure: Structure
  tickets: Ticket[]
  sections: { title: string; questions: string[] }[]
  questions: Question[]
}

export interface Formula {
  name: string
  tex: string
  vars?: { sym: string; desc: string }[]
  note?: string
}

export interface Card {
  id: string
  front: string
  back: string
}

export type MnemonicKind = 'true' | 'sound' | 'image'

/** Generated memory hook for a toponym (see pipeline/MNEMONICS_GUIDE.md). */
export interface Mnemonic {
  id: string
  toponym: string
  country: string
  part: string
  meaning: string
  hook: string
  kind: MnemonicKind
}

export interface StudyMaterials {
  summary: string
  keyPoints: string[]
  terms: { term: string; definition: string }[]
  classifications?: { title: string; items: string[] }[]
  patterns?: string[]
  examples: string[]
  formulas?: Formula[]
  cards: Card[]
  selfCheck: { q: string; a: string }[]
  factCheck?: { original: string; comment: string; sources: string[] }[]
  mnemonics?: Mnemonic[]
}

export type StudyMap = Record<string, StudyMaterials>

interface TestBase {
  id: string
  qid: string
  prompt: string
  explanation: string
}
export interface SingleTest extends TestBase {
  type: 'single'
  options: string[]
  answer: number
}
export interface MultipleTest extends TestBase {
  type: 'multiple'
  options: string[]
  answer: number[]
}
export interface TrueFalseTest extends TestBase {
  type: 'truefalse'
  answer: boolean
}
export interface MatchingTest extends TestBase {
  type: 'matching'
  pairs: [string, string][]
}
export interface ShortTest extends TestBase {
  type: 'short'
  accept: string[]
}
export type TestItem = SingleTest | MultipleTest | TrueFalseTest | MatchingTest | ShortTest

export interface SearchDoc {
  id: string
  title: string
  text: string
}
