// "Wrong answer" marks of the two Compréhension tabs: saved in the browser and synced between devices.
// Keys, cloud path and transfer code are those of the older one-file app, so both share the same marks.
import { useEffect, useSyncExternalStore } from 'react'

export type Skill = 'reading' | 'listening'
export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'failed' | 'offline'
/** [wrong (1) or cleared (0), time of the change]: the newest change wins, so clearing a mark syncs too. */
type Mark = [0 | 1, number]
type Marks = Record<string, Mark>

const WRONG_KEY = 'tcf_wrong_v1'
const STATE_KEY = 'tcf_wrong_state_v1'
const APP_KEY = 'tcf_app_state_v1'
const CODE_PREFIX = 'TCFW1:'
// Anyone with this address can read and change the marks, as far as the database rules allow.
const SYNC_URL = 'https://tcfexam-b19ea-default-rtdb.firebaseio.com/tcf_wrong/efCNgDoinQTUIacM7-iN5Zkv.json'
const SYNC_EVERY_MS = 30_000

export const markKey = (skill: Skill, exam: string, no: number) => `${skill}-${exam}-${no}`
const isKey = (k: unknown): k is string => typeof k === 'string' && /^(reading|listening)-[0-9A-Za-z]+-\d+$/.test(k)
const isMark = (v: unknown): v is Mark => Array.isArray(v) && (v[0] === 0 || v[0] === 1) && Number.isFinite(v[1])

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable — keep in memory */
  }
}

/* ------------------------------------------------------------------ store */

let marks: Marks = {}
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
  const next = { ...marks }
  let changed = false
  for (const [k, v] of Object.entries(other)) {
    if (!isKey(k) || !isMark(v) || (next[k] && next[k][1] >= v[1])) continue
    next[k] = [v[0], v[1]]
    changed = true
  }
  if (changed) marks = next
  return changed
}

merge(read(STATE_KEY))
const legacy = read(WRONG_KEY)
if (Array.isArray(legacy)) merge(Object.fromEntries(legacy.filter((k) => isKey(k) && !marks[k]).map((k) => [k, [1, 0]])))

const wrongKeys = () => Object.keys(marks).filter((k) => marks[k][0] === 1)

function save() {
  write(STATE_KEY, marks)
  write(WRONG_KEY, wrongKeys())
  emit()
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
    const r = await fetch(SYNC_URL, { method: 'PATCH', body: JSON.stringify(Object.fromEntries(keys.map((k) => [k, marks[k]]))) })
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
    const newer = Object.keys(marks).filter((k) => {
      const v = remote[k]
      return !isMark(v) || marks[k][1] > v[1]
    })
    if (newer.length) await push(newer)
    else setStatus('synced')
  } catch {
    setStatus('offline')
  }
}

/** Syncs while one of the Compréhension tabs is open; the other sections never contact the server. */
export function useCloudSync() {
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

/* ---------------------------------------------------------------- actions */

export function useMarks() {
  const all = useSyncExternalStore(subscribe, () => marks)
  return {
    isWrong: (key: string) => all[key]?.[0] === 1,
    countWrong: (skill: Skill) => Object.keys(all).filter((k) => k.startsWith(`${skill}-`) && all[k][0] === 1).length,
  }
}

function change(keys: string[], wrong: 0 | 1) {
  const now = Date.now()
  marks = { ...marks, ...Object.fromEntries(keys.map((k): [string, Mark] => [k, [wrong, now]])) }
}

export function setWrong(key: string, wrong: boolean) {
  change([key], wrong ? 1 : 0)
  save()
  void push([key])
}

export const totalWrong = () => wrongKeys().length
export const exportCode = () => CODE_PREFIX + btoa(JSON.stringify(wrongKeys()))

export function parseCode(text: string): string[] | null {
  const t = text.trim()
  if (!t.startsWith(CODE_PREFIX)) return null
  try {
    const list: unknown = JSON.parse(atob(t.slice(CODE_PREFIX.length)))
    return Array.isArray(list) ? list.filter(isKey) : null
  } catch {
    return null
  }
}

/** Adds the marks of a code; with `replace`, also clears every mark that is not in it. */
export function importKeys(keys: string[], replace: boolean) {
  const wanted = new Set(keys)
  const add = [...wanted].filter((k) => marks[k]?.[0] !== 1)
  const clear = replace ? wrongKeys().filter((k) => !wanted.has(k)) : []
  change(add, 1)
  change(clear, 0)
  save()
  void push([...add, ...clear])
}

/* -------------------------------------------------------------- last test */

/** The older app stores the position in the list, per skill. */
export function lastPosition(skill: Skill): number {
  const s = read(APP_KEY) as { positionByMode?: Record<string, unknown> } | null
  const n = s?.positionByMode?.[skill]
  return Number.isInteger(n) ? (n as number) : 0
}

export function rememberPosition(skill: Skill, position: number) {
  const s = read(APP_KEY) as { positionByMode?: Record<string, unknown> } | null
  write(APP_KEY, { mode: skill, positionByMode: { reading: 0, listening: 0, ...s?.positionByMode, [skill]: position } })
}
