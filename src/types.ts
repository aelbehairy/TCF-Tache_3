export type Lang = 'fr' | 'ar' | 'en'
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
