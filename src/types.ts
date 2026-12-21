export type Lang = 'fr' | 'ar' | 'en'
/** CEFR level needed to ask and understand a question, estimated by this site. */
export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
export type Trilingual = Record<Lang, string>

export interface Argument {
  id: string
  fr: string
  ar: string
  en: string
}

export interface EvidenceItem {
  source: string
  reportedAs: string
}

export type Priority =
  | { type: 'reported'; coverage: string; evidence: EvidenceItem[] }
  | { type: 'recommended'; reason: Trilingual; evidence: EvidenceItem[] }

export interface Topic {
  id: string
  number: number
  category: string
  /** Page number printed in the guide's table of contents. */
  sourcePage: number
  /** Printed page where the topic body actually starts. */
  bodyPage: number
  /** Page index in the PDF file. */
  pdfPage: number
  title: Trilingual
  summary: Trilingual
  groupLabels?: { pour: Trilingual; contre: Trilingual }
  pour: Argument[]
  contre: Argument[]
  priority?: Priority
  review?: string[]
  notes?: string[]
}

export interface Category extends Trilingual {
  id: string
}

export interface EvidenceSource {
  id: string
  site: string
  label: string
  url: string
  date: string
  dateKind: string
  covers: string
}

/* ------------------------------------------------------- speaking sections */

/** Marks text written for this site. Text without a mark comes from the source PDF. */
export type AddedBy = 'site'

export interface EoSource {
  author: string
  work: string
  note: string
}

export interface EoLine {
  id: string
  fr: string
  ar: string
  en: string
  addedBy: Partial<Record<Lang, AddedBy>>
}

/** French text with an Arabic translation written for this site. */
export interface EoSpeech {
  fr: string
  ar: string
  addedBy: { ar: AddedBy }
}

export interface EoScript {
  introduction: EoSpeech
  /** In PDF order. `easy` marks the short questions this site suggests memorising first. */
  questions: (EoLine & { level: CefrLevel; easy?: true })[]
  conclusion: EoSpeech
}

export interface EoVariant extends EoScript {
  id: string
  category: string
  sourcePage: number
  sourceRef?: string
}

export interface EoSubject extends EoScript {
  id: string
  number: number
  category: string
  alsoIn: string[]
  /** Question category that fits the topic, when the PDF category's own link does not. */
  relatedQuestions?: string
  sourcePage: number
  sourceRef?: string
  title: Trilingual & { addedBy: AddedBy }
  scenario: Trilingual & { addedBy: Partial<Record<Lang, AddedBy>> }
  variants: EoVariant[]
  priority?: Priority
  review: string[]
}

export interface EoTache2Data {
  schemaVersion: number
  meta: {
    title: string
    source: EoSource
    pdfEntries: number
    review: string[]
    evidenceCheckedOn: string
    evidencePolicy: string
  }
  categories: (Category & { icon: string; relatedQuestions: string })[]
  evidenceSources: EvidenceSource[]
  subjects: EoSubject[]
}

/** One Oral Tâche 3 subject: an opinion question with three advantages, three disadvantages and an example. */
export interface EoT3Subject {
  id: string
  number: number
  title: { fr: string; ar: string }
  pour: { id: string; fr: string; ar: string }[]
  contre: { id: string; fr: string; ar: string }[]
  example: { fr: string; ar: string }
}

/** One question of the corrected preparation test; `mark` is the changed part of the answer. */
export interface PrepQuestion {
  id: string
  n: number
  question: string
  answer: string
  mark?: [number, number]
  explanation: string
}

export interface PrepPart {
  id: string
  number: number
  title: { fr: string; ar: string }
  points: number
  groups: { title?: string; questions: PrepQuestion[] }[]
}

export interface PrepData {
  schemaVersion: 1
  meta: { title: string; titleAr: string; intro: string; source: { work: string; note: string } }
  parts: PrepPart[]
}

export interface EoTache3Data {
  schemaVersion: number
  meta: { source: { work: string; note: string } }
  subjects: EoT3Subject[]
}

export interface EoQuestion extends EoLine {
  level: CefrLevel
  category: string
  sourcePage: number
  review?: string[]
}

export interface EoQuestionsData {
  schemaVersion: number
  meta: { title: string; source: EoSource; review: string[] }
  categories: Category[]
  questions: EoQuestion[]
}

export interface EoSection extends Trilingual {
  id: string
  hint: string
  hintAr: string
  sourcePage: number
  review: string[]
  /** `translation` renders the French; the line's own `ar` and `en` say when to use it. */
  templates: (EoLine & { sourcePage: number; translation: { ar: string; addedBy: { ar: AddedBy } } })[]
}

export interface EoOutilsData {
  schemaVersion: number
  meta: { title: string; source: EoSource; review: string[] }
  sections: EoSection[]
}

/** One reading or listening test, as imported by scripts/import-exams.mjs. */
export interface Exam {
  id: number | string
  label: string
  title?: string | null
  opt?: string | null
  /** `dup` lists the same answer in other tests: "4-1>D" is test 4, question 1, letter D. */
  /** `opts`, when known, are the four choices in the order of the test; the one at `letter` is `fr`. */
  /** `q`, when known, is the question asked (for listening, the one read at the end of the recording), `qar` its Arabic; `doc` the text read (reading) or the transcript of the recording (listening), `docar` its Arabic. */
  rows: { no: number; letter: string; q?: string; qar?: string; doc?: string; docar?: string; fr: string; ar: string; dup: string; opts?: string[] }[]
}

/** One B2–C2 question from the reading or listening bank, as imported by scripts/import-qcm.mjs. */
export interface QcmQuestion {
  id: string
  level: 'B2' | 'C1' | 'C2'
  /** Number in the source PDF, within its level for listening. */
  n: number
  /** Tests the question appeared in: "01-21" is test 1, question 21 (reading); "01" is test 1 (listening). */
  tests: string[]
  /** Empty for some listening questions, where the question is not separated from the transcript. */
  question: string
  /** Reading passage or listening transcript; paragraphs are separated by \n. */
  text: string
  options: string[]
  /** Index of the correct option (0 = A). */
  answer: number
  /** Arabic translation of the correct answer (reading only). */
  answerAr?: string
}

export interface QcmData {
  schemaVersion: number
  meta: { source: { work: string; note: string }; levels: Record<'B2' | 'C1' | 'C2', number> }
  questions: QcmQuestion[]
}

export interface StudyData {
  schemaVersion: number
  meta: {
    title: string
    source: { author: string; work: string; handle: string; note: string }
    evidenceCheckedOn: string
    evidencePolicy: string
  }
  categories: Category[]
  evidenceSources: EvidenceSource[]
  topics: Topic[]
}
