import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import raw from './data/topics.json'
import type { StudyData, Topic } from './types'

export const data = raw as unknown as StudyData
export const topics: Topic[] = data.topics
export const topicById = new Map(topics.map((t) => [t.id, t]))
export const categoryById = new Map(data.categories.map((c) => [c.id, c]))
export const sourceById = new Map(data.evidenceSources.map((s) => [s.id, s]))

/* ---------------------------------------------------------------- routing */

export type Route =
  | { name: 'home' }
  | { name: 'ecrit' }
  | { name: 'topic'; id: string }
  | { name: 'about' }
  | { name: 'settings' }
  | { name: 'eo-tache2'; id?: string }
  | { name: 'eo-tache3'; id?: string }
  | { name: 'eo-questions'; id?: string }
  | { name: 'eo-outils'; id?: string }
  | { name: 'exam-lecture'; id?: string; q?: string }
  | { name: 'exam-ecoute'; id?: string; q?: string }
  | { name: 'exam-prep'; id?: string }
  | { name: 'notfound' }

export function parseHash(hash: string): Route {
  const path = decodeURIComponent(hash.replace(/^#/, '')).replace(/\/+$/, '')
  if (path === '' || path === '/') return { name: 'home' }
  if (path === '/ecrit') return { name: 'ecrit' }
  if (path === '/about') return { name: 'about' }
  if (path === '/settings') return { name: 'settings' }
  // The word search with words already in it: "#/exam-lecture/search/soi-même".
  const words = path.match(/^\/(exam-lecture|exam-ecoute)\/search\/(.+)$/)
  if (words) return { name: words[1] as 'exam-lecture' | 'exam-ecoute', id: 'search', q: words[2] }
  // The mistakes of one test, to try again: "#/exam-lecture/mistakes/43".
  const retry = path.match(/^\/(exam-lecture|exam-ecoute)\/mistakes\/([\w-]+)$/)
  if (retry) return { name: retry[1] as 'exam-lecture' | 'exam-ecoute', id: 'mistakes', q: retry[2] }
  // A question of a test, shown one at a time: "#/exam-lecture/14/12" is question 12 of test 14.
  const question = path.match(/^\/(exam-lecture|exam-ecoute)\/([\w-]+)\/(\d+)$/)
  if (question) return { name: question[1] as 'exam-lecture' | 'exam-ecoute', id: question[2], q: question[3] }
  // These sections load their data lazily, so the page itself checks the id.
  const lazy = path.match(/^\/(eo-tache2|eo-tache3|eo-questions|eo-outils|exam-lecture|exam-ecoute|exam-prep)(?:\/([\w-]+))?$/)
  if (lazy) return { name: lazy[1] as 'eo-tache2' | 'eo-tache3' | 'eo-questions' | 'eo-outils' | 'exam-lecture' | 'exam-ecoute' | 'exam-prep', id: lazy[2] }
  const m = path.match(/^\/topic\/([\w-]+)$/)
  if (m) {
    // Accept the full id ("t07-cuisine-...") or just the number ("7").
    if (topicById.has(m[1])) return { name: 'topic', id: m[1] }
    const byNumber = topics.find((t) => String(t.number) === m[1])
    if (byNumber) return { name: 'topic', id: byNumber.id }
  }
  return { name: 'notfound' }
}

export const topicHref = (id: string) => `#/topic/${id}`
export const eo2Href = (id: string) => `#/eo-tache2/${id}`
export const eo3Href = (id: string) => `#/eo-tache3/${id}`
export const eoQuestionsHref = (category: string) => `#/eo-questions/${category}`
export const examHref = (skill: 'reading' | 'listening', id: string) => `#/${skill === 'reading' ? 'exam-lecture' : 'exam-ecoute'}/${id}`
export const eoBuilderHref = (topicId: string) => `#/eo-outils/${topicId}`

function subscribeHash(cb: () => void) {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash)
  return parseHash(hash)
}

/* ---------------------------------------------------------------- storage */

const STORAGE_KEY = 'tcf-tache3:v1'

/** Draft of the "Build my answer" tool: one template and any number of arguments per section. */
export interface BuilderDraft {
  topic: string | null
  picks: Record<string, string>
  args: Record<string, string[]>
}

export interface Prefs {
  /** 2: Arabic is shown by default in all the speaking sections. */
  version: 2
  showAr: boolean
  showEn: boolean
  studyMode: boolean
  bookmarks: string[]
  studied: string[]
  // Speaking sections (added later; missing in older saved data, so every field has a default).
  eo2Bookmarks: string[]
  eo2Studied: string[]
  eo2ShowAr: boolean
  eo2ShowEn: boolean
  eo2TimerSec: number
  /** Oral Tâche 3 subjects; their translations and timer are shared with the Tâche 3 tools (`eot…`). */
  eo3Bookmarks: string[]
  eo3Studied: string[]
  eoqStarred: string[]
  /** Préparation TCF: questions the visitor answered right; Arabic explanations shown. */
  prepKnown: string[]
  prepShowAr: boolean
  prepShowTr: boolean
  eoqShowAr: boolean
  eoqShowEn: boolean
  eotShowAr: boolean
  eotShowEn: boolean
  eotTimerSec: number
  eoBuilder: BuilderDraft
}

export type ListKey = 'bookmarks' | 'studied' | 'eo2Bookmarks' | 'eo2Studied' | 'eo3Bookmarks' | 'eo3Studied' | 'eoqStarred' | 'prepKnown'

const DEFAULT_PREFS: Prefs = {
  version: 2,
  showAr: false, showEn: false, studyMode: false, bookmarks: [], studied: [],
  eo2Bookmarks: [], eo2Studied: [], eo2ShowAr: true, eo2ShowEn: false, eo2TimerSec: 210,
  eo3Bookmarks: [], eo3Studied: [],
  prepKnown: [], prepShowAr: true, prepShowTr: true,
  eoqStarred: [], eoqShowAr: true, eoqShowEn: false,
  eotShowAr: true, eotShowEn: false, eotTimerSec: 270,
  eoBuilder: { topic: null, picks: {}, args: {} },
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const strings = (v: unknown, pattern: RegExp) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && pattern.test(x)))] : []

function readBuilder(v: unknown): BuilderDraft {
  if (!isRecord(v)) return DEFAULT_PREFS.eoBuilder
  const picks: BuilderDraft['picks'] = {}
  const args: BuilderDraft['args'] = {}
  if (isRecord(v.picks)) for (const [k, x] of Object.entries(v.picks)) if (typeof x === 'string') picks[k] = x
  if (isRecord(v.args)) for (const [k, x] of Object.entries(v.args)) args[k] = strings(x, /^t\d+-/)
  return { topic: typeof v.topic === 'string' && topicById.has(v.topic) ? v.topic : null, picks, args }
}

const seconds = (v: unknown, fallback: number) => (typeof v === 'number' && v >= 30 && v <= 1200 ? Math.round(v) : fallback)

function readPrefs(): Prefs {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PREFS
    const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && topicById.has(x)) : [])
    // Version 1 saved the old default (Arabic off) without the visitor choosing it, so it is not kept.
    const shown = (v: unknown) => parsed.version !== 2 || v !== false
    return {
      version: 2,
      showAr: parsed.showAr === true,
      showEn: parsed.showEn === true,
      studyMode: parsed.studyMode === true,
      bookmarks: ids(parsed.bookmarks),
      studied: ids(parsed.studied),
      eo2Bookmarks: strings(parsed.eo2Bookmarks, /^eo2-/),
      eo2Studied: strings(parsed.eo2Studied, /^eo2-/),
      eo2ShowAr: shown(parsed.eo2ShowAr),
      eo2ShowEn: parsed.eo2ShowEn === true,
      eo2TimerSec: seconds(parsed.eo2TimerSec, DEFAULT_PREFS.eo2TimerSec),
      eo3Bookmarks: strings(parsed.eo3Bookmarks, /^eo3-\d+$/),
      eo3Studied: strings(parsed.eo3Studied, /^eo3-\d+$/),
      eoqStarred: strings(parsed.eoqStarred, /^eoq-/),
      prepKnown: strings(parsed.prepKnown, /^prep-\d-\d+$/),
      prepShowAr: parsed.prepShowAr !== false,
      prepShowTr: parsed.prepShowTr !== false,
      eoqShowAr: parsed.eoqShowAr !== false,
      eoqShowEn: parsed.eoqShowEn === true,
      eotShowAr: shown(parsed.eotShowAr),
      eotShowEn: parsed.eotShowEn === true,
      eotTimerSec: seconds(parsed.eotTimerSec, DEFAULT_PREFS.eotTimerSec),
      eoBuilder: readBuilder(parsed.eoBuilder),
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export function usePrefs() {
  const [prefs, setPrefs] = useState<Prefs>(readPrefs)
  // Prefs that came from another tab are already saved: writing them back could erase what that tab added.
  const fromOtherTab = useRef<Prefs | null>(null)

  useEffect(() => {
    if (fromOtherTab.current === prefs) return
    try {
      // Keep keys this version does not know, so that a newer version open in another tab loses nothing.
      let stored: unknown = null
      try {
        stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
      } catch {
        /* unreadable: overwrite */
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...(isRecord(stored) ? stored : {}), ...prefs }))
    } catch {
      /* storage unavailable (private mode, quota) — keep in memory */
    }
  }, [prefs])

  // Keep several open tabs in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return
      const next = readPrefs()
      fromOtherTab.current = next
      setPrefs(next)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const update = useCallback((patch: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...patch })), [])
  const toggleIn = useCallback(
    (key: ListKey, id: string) =>
      setPrefs((p) => ({ ...p, [key]: p[key].includes(id) ? p[key].filter((x) => x !== id) : [...p[key], id] })),
    [],
  )
  const reset = useCallback(() => setPrefs(DEFAULT_PREFS), [])
  return { prefs, update, toggleIn, reset }
}

/* ----------------------------------------------------------------- search */

/** Lower-case, strip Latin accents, Arabic diacritics/tatweel, and unify common Arabic letter variants. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/œ/g, 'oe')
    .replace(/[’'`´]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** One searchable item: words found in `title` rank above words found in `body`. Both must be normalized. */
export interface Indexed<T> {
  item: T
  title: string
  body: string
}

/** Returns items matching every search word, title matches first, otherwise in their original order. */
export function searchIndex<T>(index: Indexed<T>[], query: string): T[] {
  const words = normalize(query).split(' ').filter(Boolean)
  if (!words.length) return index.map((e) => e.item)
  return index
    .map((e) => {
      let score = 0
      for (const w of words) {
        if (e.title.includes(w)) score += 3
        else if (e.body.includes(w)) score += 1
        else return null
      }
      return { item: e.item, score }
    })
    .filter((x): x is { item: T; score: number } => x !== null)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item)
}

const index: Indexed<Topic>[] = topics.map((t) => {
  const cat = categoryById.get(t.category)
  const title = normalize([t.title.fr, t.title.ar, t.title.en, String(t.number)].join(' '))
  const body = normalize(
    [
      t.summary.fr, t.summary.ar, t.summary.en,
      cat?.fr, cat?.ar, cat?.en,
      ...t.pour.flatMap((a) => [a.fr, a.ar, a.en]),
      ...t.contre.flatMap((a) => [a.fr, a.ar, a.en]),
      // Spelling alias: the guide writes "collocation".
      t.id.includes('collocation') ? 'colocation' : '',
    ].join(' '),
  )
  return { item: t, title, body }
})

/** Returns topics matching every search word, title matches first. */
export function search(query: string): Topic[] {
  return searchIndex(index, query)
}

/* -------------------------------------------------------------- clipboard */

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      return ok
    } catch {
      return false
    }
  }
}
