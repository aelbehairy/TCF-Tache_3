// Arabic translations, and French texts, corrected by hand on the Compréhension pages: saved in the browser and synced between
// devices, like the "wrong answer" marks. An edit belongs to the French sentence, not to one question, so a
// correction shows everywhere that sentence is an answer.
import { useEffect, useSyncExternalStore } from 'react'

/** [Arabic, or '' for the original translation, time of the change]: the newest change wins. */
type Edit = [string, number]
type Edits = Record<string, Edit>

const STATE_KEY = 'tcf-ar-edits:v1'
// A document of its own next to the marks, so that the marks are never touched.
// Anyone with this address can read and change the edits, as far as the database rules allow.
const SYNC_URL = 'https://tcfexam-b19ea-default-rtdb.firebaseio.com/tcf_wrong/aredits-efCNgDoinQTUIacM7-iN5Zkv.json'
const SYNC_EVERY_MS = 30_000
// Long enough for a whole text read or heard.
export const MAX_LENGTH = 4000

/** The id of a correction of the French text itself, kept apart from the corrections of its Arabic. */
export const frEditId = (fr: string) => `\u0001fr ${fr}`

/** A short database-safe key (53-bit hash); case, the apostrophe and the final punctuation do not matter. */
export function editKey(fr: string): string {
  const s = fr.normalize('NFC').toLowerCase().replaceAll('’', "'").replace(/\s+/g, ' ').replace(/[\s.]+$/, '').trim()
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return 'ar-' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}
const isKey = (k: string) => /^ar-[0-9a-z]+$/.test(k)
const isEdit = (v: unknown): v is Edit => Array.isArray(v) && typeof v[0] === 'string' && v[0].length <= MAX_LENGTH && Number.isFinite(v[1])

/* ------------------------------------------------------------------ store */

let edits: Edits = {}
/** True when the last exchange with the database failed: the edits are then on this device only. */
let localOnly = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** Takes over every entry that is newer than ours. */
function merge(other: unknown): boolean {
  if (!other || typeof other !== 'object') return false
  const newer = Object.entries(other).filter((e): e is [string, Edit] => isKey(e[0]) && isEdit(e[1]) && !(edits[e[0]]?.[1] >= e[1][1]))
  if (newer.length) edits = { ...edits, ...Object.fromEntries(newer) }
  return newer.length > 0
}

function load(): unknown {
  try {
    return JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null')
  } catch {
    return null
  }
}

function save() {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(edits))
  } catch {
    /* storage unavailable: keep in memory */
  }
  emit()
}

function setLocalOnly(v: boolean) {
  if (v === localOnly) return
  localOnly = v
  emit()
}

merge(load())

// Keep several open tabs in sync.
window.addEventListener('storage', (e) => {
  if (e.key === STATE_KEY && merge(load())) emit()
})

/* ------------------------------------------------------------------ cloud */

async function push(keys: string[]) {
  try {
    const r = await fetch(SYNC_URL, { method: 'PATCH', body: JSON.stringify(Object.fromEntries(keys.map((k) => [k, edits[k]]))) })
    setLocalOnly(!r.ok)
  } catch {
    setLocalOnly(true) // sent again by the next sync
  }
}

async function syncNow() {
  try {
    const r = await fetch(SYNC_URL)
    if (!r.ok) return setLocalOnly(true)
    const remote = ((await r.json()) ?? {}) as Record<string, unknown>
    if (merge(remote)) save()
    const newer = Object.keys(edits).filter((k) => {
      const v = remote[k]
      return !isEdit(v) || edits[k][1] > v[1]
    })
    if (newer.length) await push(newer)
    else setLocalOnly(false)
  } catch {
    setLocalOnly(true)
  }
}

/** Syncs while a page with editable translations is open. */
export function useEditsSync() {
  useEffect(() => {
    const go = () => { if (!document.hidden) void syncNow() }
    go()
    document.addEventListener('visibilitychange', go)
    window.addEventListener('focus', go)
    const timer = window.setInterval(go, SYNC_EVERY_MS)
    return () => {
      document.removeEventListener('visibilitychange', go)
      window.removeEventListener('focus', go)
      window.clearInterval(timer)
    }
  }, [])
}

/* ---------------------------------------------------------------- actions */

/** The corrected Arabic of a French sentence, or undefined when it was not corrected. */
export function useEdit(fr: string): { edited?: string; localOnly: boolean } {
  const all = useSyncExternalStore(subscribe, () => edits)
  const local = useSyncExternalStore(subscribe, () => localOnly)
  return { edited: all[editKey(fr)]?.[0] || undefined, localOnly: local }
}

/** Saves a correction; '' goes back to the original translation. */
export function setEdit(fr: string, ar: string) {
  const key = editKey(fr)
  // Later than the change it replaces, also when the clock of another device is ahead.
  edits = { ...edits, [key]: [ar.slice(0, MAX_LENGTH), Math.max(Date.now(), (edits[key]?.[1] ?? 0) + 1)] }
  save()
  void push([key])
}

/** Reads any saved change by its id, for a page that needs many of them at once. */
export function useEditValues(): (id: string) => string | undefined {
  const all = useSyncExternalStore(subscribe, () => edits)
  return (id) => all[editKey(id)]?.[0] || undefined
}
