// The TCF scoring of a test, and the choices made in exam mode, kept on this device: shared by the
// tests (their result after the last question) and the Results page (every test at once).
import type { Skill } from './marks'

// Points of each question in the TCF scoring, the same in every reading and listening test (699 in all).
export const LEVELS = [
  { level: 'A1', from: 1, to: 4, pts: 3 },
  { level: 'A2', from: 5, to: 10, pts: 9 },
  { level: 'B1', from: 11, to: 19, pts: 15 },
  { level: 'B2', from: 20, to: 29, pts: 21 },
  { level: 'C1', from: 30, to: 35, pts: 26 },
  { level: 'C2', from: 36, to: 39, pts: 33 },
]
// The CEFR band of a TCF score, from 100 points a band.
export const BANDS = [
  { band: 'C2', from: 600 }, { band: 'C1', from: 500 }, { band: 'B2', from: 400 },
  { band: 'B1', from: 300 }, { band: 'A2', from: 200 }, { band: 'A1', from: 100 },
]
// The NCLC level of a TCF Canada score (IRCC tables), from the lowest score of each level.
export const NCLC: Record<Skill, [number, string][]> = {
  reading: [[549, '10+'], [524, '9'], [499, '8'], [453, '7'], [406, '6'], [375, '5'], [342, '4']],
  listening: [[549, '10+'], [523, '9'], [503, '8'], [458, '7'], [398, '6'], [369, '5'], [331, '4']],
}
export const pointsOf = (no: number) => LEVELS.find((l) => no >= l.from && no <= l.to)?.pts ?? 0
export const bandOf = (points: number) => BANDS.find((b) => points >= b.from)?.band ?? 'Below A1'
export const nclcOf = (skill: Skill, points: number) => NCLC[skill].find(([from]) => points >= from)?.[1] ?? 'Below 4'

// Remembered on this device: the choices made in exam mode, by section, as "test-question": the place of
// the choice (0 = A), or -1 when the answer was only asked for.
const PICKS_KEY = 'tcf-exam-picks:v1'
export function readPicks(skill: Skill): Record<string, number> {
  try {
    const p = JSON.parse(localStorage.getItem(PICKS_KEY) ?? '{}')?.[skill]
    if (!p || typeof p !== 'object') return {}
    return Object.fromEntries(Object.entries(p).filter(([k, v]) => /^[\w]+-\d+$/.test(k) && Number.isInteger(v) && (v as number) >= -1 && (v as number) <= 3)) as Record<string, number>
  } catch { return {} }
}
export function writePicks(skill: Skill, picks: Record<string, number>) {
  try {
    const all = JSON.parse(localStorage.getItem(PICKS_KEY) ?? '{}') || {}
    localStorage.setItem(PICKS_KEY, JSON.stringify({ ...all, [skill]: picks }))
  } catch { /* storage unavailable: kept in memory */ }
}

// Remembered on this device: the choices made when trying the mistakes again, apart from the exam ones,
// so that the mistakes themselves (the ticks and the first answers) stay as they were.
const RETRY_KEY = 'tcf-mistake-retry:v1'
export function readRetry(skill: Skill): Record<string, number> {
  try {
    const p = JSON.parse(localStorage.getItem(RETRY_KEY) ?? '{}')?.[skill]
    if (!p || typeof p !== 'object') return {}
    return Object.fromEntries(Object.entries(p).filter(([k, v]) => /^[\w]+-\d+$/.test(k) && Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 3)) as Record<string, number>
  } catch { return {} }
}
export function writeRetry(skill: Skill, picks: Record<string, number>) {
  try {
    const all = JSON.parse(localStorage.getItem(RETRY_KEY) ?? '{}') || {}
    localStorage.setItem(RETRY_KEY, JSON.stringify({ ...all, [skill]: picks }))
  } catch { /* storage unavailable: kept in memory */ }
}
export const levelOf = (no: number) => LEVELS.find((l) => no >= l.from && no <= l.to)?.level ?? ''
