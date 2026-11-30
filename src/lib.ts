import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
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
  | { name: 'topic'; id: string }
  | { name: 'about' }
  | { name: 'notfound' }

export function parseHash(hash: string): Route {
  const path = decodeURIComponent(hash.replace(/^#/, '')).replace(/\/+$/, '')
  if (path === '' || path === '/') return { name: 'home' }
  if (path === '/about') return { name: 'about' }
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

export interface Prefs {
  showAr: boolean
  showEn: boolean
  studyMode: boolean
  bookmarks: string[]
  studied: string[]
}

const DEFAULT_PREFS: Prefs = { showAr: false, showEn: false, studyMode: false, bookmarks: [], studied: [] }

function readPrefs(): Prefs {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PREFS
    const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && topicById.has(x)) : [])
    return {
      showAr: parsed.showAr === true,
      showEn: parsed.showEn === true,
      studyMode: parsed.studyMode === true,
      bookmarks: ids(parsed.bookmarks),
      studied: ids(parsed.studied),
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export function usePrefs() {
  const [prefs, setPrefs] = useState<Prefs>(readPrefs)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
    } catch {
      /* storage unavailable (private mode, quota) — keep in memory */
    }
  }, [prefs])

  // Keep several open tabs in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setPrefs(readPrefs())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const update = useCallback((patch: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...patch })), [])
  const toggleIn = useCallback(
    (key: 'bookmarks' | 'studied', id: string) =>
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

interface Indexed {
  topic: Topic
  title: string
  body: string
}

const index: Indexed[] = topics.map((t) => {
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
  return { topic: t, title, body }
})

/** Returns topics matching every search word, title matches first. */
export function search(query: string): Topic[] {
  const words = normalize(query).split(' ').filter(Boolean)
  if (!words.length) return topics
  return index
    .map((e) => {
      let score = 0
      for (const w of words) {
        if (e.title.includes(w)) score += 3
        else if (e.body.includes(w)) score += 1
        else return null
      }
      return { t: e.topic, score }
    })
    .filter((x): x is { t: Topic; score: number } => x !== null)
    .sort((a, b) => b.score - a.score || a.t.number - b.t.number)
    .map((x) => x.t)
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
