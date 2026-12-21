// Questions ticked as important on the Compréhension tabs: saved in the browser and synced between devices,
// like the "wrong answer" marks, in a document of their own so that the marks are never touched.
import { useEffect, useSyncExternalStore } from 'react'
import type { Skill } from './marks'

/** [important (1) or cleared (0), time of the change]: the newest change wins, so clearing syncs too. */
type Flag = [0 | 1, number]
type Flags = Record<string, Flag>

const STATE_KEY = 'tcf-important:v1'
// Anyone with this address can read and change the ticks, as far as the database rules allow.
const SYNC_URL = 'https://tcfexam-b19ea-default-rtdb.firebaseio.com/tcf_wrong/important-efCNgDoinQTUIacM7-iN5Zkv.json'
const SYNC_EVERY_MS = 30_000

const isKey = (k: string) => /^(reading|listening)-[0-9A-Za-z]+-\d+$/.test(k)
const isFlag = (v: unknown): v is Flag => Array.isArray(v) && (v[0] === 0 || v[0] === 1) && Number.isFinite(v[1])

/* ------------------------------------------------------------------ store */

let flags: Flags = {}
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

/** Takes over every entry that is newer than ours. */
function merge(other: unknown): boolean {
  if (!other || typeof other !== 'object') return false
  const newer = Object.entries(other).filter((e): e is [string, Flag] => isKey(e[0]) && isFlag(e[1]) && !(flags[e[0]]?.[1] >= e[1][1]))
  if (newer.length) flags = { ...flags, ...Object.fromEntries(newer.map(([k, v]) => [k, [v[0], v[1]]])) }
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
    localStorage.setItem(STATE_KEY, JSON.stringify(flags))
  } catch {
    /* storage unavailable: keep in memory */
  }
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
    await fetch(SYNC_URL, { method: 'PATCH', body: JSON.stringify(Object.fromEntries(keys.map((k) => [k, flags[k]]))) })
  } catch {
    /* sent again by the next sync */
  }
}

async function syncNow() {
  try {
    const r = await fetch(SYNC_URL)
    if (!r.ok) return
    const remote = ((await r.json()) ?? {}) as Record<string, unknown>
    if (merge(remote)) save()
    const newer = Object.keys(flags).filter((k) => {
      const v = remote[k]
      return !isFlag(v) || flags[k][1] > v[1]
    })
    if (newer.length) await push(newer)
  } catch {
    /* offline: the next sync tries again */
  }
}

/** Syncs while one of the Compréhension tabs is open. */
export function useImportantSync() {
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

/** Keys are those of the wrong-answer marks: "reading-15-4" is question 4 of reading test 15. */
export function useImportant() {
  const all = useSyncExternalStore(subscribe, () => flags)
  return {
    isImportant: (key: string) => all[key]?.[0] === 1,
    countImportant: (skill: Skill) => Object.keys(all).filter((k) => k.startsWith(`${skill}-`) && all[k][0] === 1).length,
  }
}

export function setImportant(key: string, on: boolean) {
  // Later than the change it replaces, also when the clock of another device is ahead.
  flags = { ...flags, [key]: [on ? 1 : 0, Math.max(Date.now(), (flags[key]?.[1] ?? 0) + 1)] }
  save()
  void push([key])
}
