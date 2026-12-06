// Questions ticked for printing on the speaking subjects: saved in the browser and synced between devices,
// like the "wrong answer" marks of the Compréhension tabs. Each tick is saved per subject, because several
// subjects share one list of pass-partout questions.
import { useEffect, useSyncExternalStore } from 'react'
import type { SyncStatus } from '../exams/marks'

/** [ticked (1) or cleared (0), time of the change]: the newest change wins, so clearing a tick syncs too. */
type Pick = [0 | 1, number]
type Picks = Record<string, Pick>

const STATE_KEY = 'tcf-eo2-picks:v1'
const PREFS_KEY = 'tcf-tache3:v1' // older versions kept the ticks in the settings, as `eo2Selected`
// A document of its own next to the marks, so that the marks are never touched.
const SYNC_URL = 'https://tcfexam-b19ea-default-rtdb.firebaseio.com/tcf_wrong/eo2picks-efCNgDoinQTUIacM7-iN5Zkv.json'
const SYNC_EVERY_MS = 30_000

/** Subject id and question id; `~` is allowed in database keys and never used in ids. */
const keyOf = (subject: string, question: string) => `${subject}~${question}`
const isKey = (k: unknown): k is string => typeof k === 'string' && /^eo2-[\w-]+~(eo2|eoq)-[\w-]+$/.test(k)
const isPick = (v: unknown): v is Pick => Array.isArray(v) && (v[0] === 0 || v[0] === 1) && Number.isFinite(v[1])

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

/* ------------------------------------------------------------------ store */

let picks: Picks = {}
let status: SyncStatus = 'idle'
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** Takes over every entry that is newer than ours. */
function merge(other: unknown): boolean {
  if (!other || typeof other !== 'object') return false
  const next = { ...picks }
  let changed = false
  for (const [k, v] of Object.entries(other)) {
    if (!isKey(k) || !isPick(v) || (next[k] && next[k][1] >= v[1])) continue
    next[k] = [v[0], v[1]]
    changed = true
  }
  if (changed) picks = next
  return changed
}

function save() {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(picks))
  } catch {
    /* storage unavailable — keep in memory */
  }
  emit()
}

merge(read(STATE_KEY))
// Ticks saved by an older version: taken over with the oldest possible time, so any later change wins.
const old = (read(PREFS_KEY) as { eo2Selected?: unknown } | null)?.eo2Selected
if (old && typeof old === 'object') {
  const entries = Object.entries(old).flatMap(([s, ids]) => (Array.isArray(ids) ? ids.map((q): [string, Pick] => [keyOf(s, String(q)), [1, 1]]) : []))
  if (merge(Object.fromEntries(entries))) save()
}

function setStatus(s: SyncStatus) {
  status = s
  emit()
}

// Keep several open tabs in sync.
window.addEventListener('storage', (e) => {
  if (e.key === STATE_KEY && merge(read(STATE_KEY))) emit()
})

/* ------------------------------------------------------------------ cloud */

async function push(keys: string[]) {
  if (!keys.length) return
  try {
    const r = await fetch(SYNC_URL, { method: 'PATCH', body: JSON.stringify(Object.fromEntries(keys.map((k) => [k, picks[k]]))) })
    setStatus(r.ok ? 'synced' : 'failed')
  } catch {
    setStatus('offline') // sent again by the next sync
  }
}

async function syncNow() {
  try {
    const r = await fetch(SYNC_URL)
    if (!r.ok) return setStatus('failed')
    const remote = ((await r.json()) ?? {}) as Record<string, unknown>
    if (merge(remote)) save()
    const newer = Object.keys(picks).filter((k) => {
      const v = remote[k]
      return !isPick(v) || picks[k][1] > v[1]
    })
    if (newer.length) await push(newer)
    else setStatus('synced')
  } catch {
    setStatus('offline')
  }
}

/** Syncs while the speaking subjects are open. */
export function usePicksSync() {
  useEffect(() => {
    const go = () => { if (!document.hidden) void syncNow() }
    setStatus('syncing')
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
  return useSyncExternalStore(subscribe, () => status)
}

/** The sync status, without starting a sync. */
export const usePicksStatus = () => useSyncExternalStore(subscribe, () => status)

/* ---------------------------------------------------------------- actions */

/** `ticked(subject)` lists the subject's ticked question ids; re-renders when any tick changes. */
export function usePicks() {
  const all = useSyncExternalStore(subscribe, () => picks)
  return {
    ticked: (subject: string) => new Set(Object.keys(all).filter((k) => all[k][0] === 1 && k.startsWith(`${subject}~`)).map((k) => k.slice(subject.length + 1))),
  }
}

/** Ticks or clears questions of one subject. */
export function setPicked(subject: string, questions: string[], on: boolean) {
  const now = Date.now()
  const keys = questions.map((q) => keyOf(subject, q)).filter((k) => (picks[k]?.[0] === 1) !== on)
  if (!keys.length) return
  picks = { ...picks, ...Object.fromEntries(keys.map((k): [string, Pick] => [k, [on ? 1 : 0, now]])) }
  save()
  void push(keys)
}
