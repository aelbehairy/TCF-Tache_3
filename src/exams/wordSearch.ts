// Searching the choices of the tests for words: in how many questions each word is, and whether it is in
// the correct answer or in a wrong choice. Only the choices are searched, not the questions nor the texts. A question repeated in several tests counts once.
import type { Exam } from '../types'
import { normWord, stem, WORD } from './examKeywords'
import { questionGroups } from './answerWords'

export type Where = 'right' | 'wrong'
export type Hit = { test: string; no: number; where: Where; text: string; ar?: string }
export type Result = { label: string; questions: number; right: number; wrong: number; hits: Hit[] }

type Row = { test: string; no: number; group: string; choices: { text: string; ar?: string; right: boolean; words: string[] }[] }

const words = (s: string) => (s.match(WORD) ?? []).map(normWord)

/** Every question once, with its words ready to compare. */
export function searchIndex(exams: Exam[]): Row[] {
  const group = questionGroups(exams)
  const seen = new Set<string>()
  const rows: Row[] = []
  for (const e of exams) {
    for (const r of e.rows) {
      const g = group(`${e.id}-${r.no}`)
      if (seen.has(g)) continue
      seen.add(g)
      const at = 'ABCD'.indexOf(r.letter)
      const choices = r.opts
        ? r.opts.map((o, i) => ({ text: o, ar: i === at ? r.ar : undefined, right: i === at, words: words(o) }))
        : [{ text: r.fr, ar: r.ar, right: true, words: words(r.fr) }]
      rows.push({ test: String(e.id), no: r.no, group: g, choices })
    }
  }
  return rows
}

/** The words searched for: "message", "inform*" (every word that starts so), split by spaces or commas. */
export const parseTerms = (q: string) => [...new Set(q.split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean).map((t) => (t.endsWith('*') ? `${normWord(t.slice(0, -1))}*` : normWord(t))).filter((t) => t.replace('*', '').length >= 2))]


/** "inform*": every word that starts so. Otherwise the word in all its forms. */
export const matcher = (term: string) => {
  if (term.endsWith('*')) return (w: string) => w.startsWith(term.slice(0, -1))
  const s = stem(term)
  return (w: string) => w === term || stem(w) === s
}

/** The words of the choices, each as written and with how many choices have it: to suggest when a word is not found. */
export function vocabulary(rows: Row[]) {
  const vocab = new Map<string, { n: number; form: string }>()
  for (const r of rows) {
    for (const c of r.choices) {
      const seen = new Set<string>()
      for (const raw of c.text.match(WORD) ?? []) {
        const w = normWord(raw)
        if (seen.has(w)) continue
        seen.add(w)
        const v = vocab.get(w)
        if (v) v.n++
        else vocab.set(w, { n: 1, form: raw.toLowerCase().replace(/^(?:l|d|j|m|n|s|t|c|qu|jusqu|lorsqu|puisqu)['’]/, '') })
      }
    }
  }
  return vocab
}

/** How many letters to change, add or take away to go from one word to the other. */
function distance(a: string, b: string) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}

/** Words of the choices close to one not found: the same beginning, or one or two letters apart. */
export function nearWords(vocab: Map<string, { n: number; form: string }>, term: string, max = 8) {
  const t = term.replace('*', '')
  if (t.length < 3) return []
  const head = t.slice(0, Math.max(4, Math.min(6, t.length - 2)))
  const room = t.length <= 5 ? 1 : 2
  return [...vocab]
    .map(([w, { n, form }]) => ({ w, n, form, d: distance(t, w) }))
    .filter(({ w, d }) => w !== t && (w.startsWith(head) || d <= room))
    .sort((a, b) => a.d - b.d || b.n - a.n)
    .slice(0, max)
    .map(({ form, n }) => ({ word: form, choices: n }))
}

function search(rows: Row[], label: string, has: (ws: string[]) => boolean): Result {
  let right = 0, wrong = 0, questions = 0
  // The correct answers first, then the wrong choices.
  const hits: Record<Where, Hit[]> = { right: [], wrong: [] }
  for (const r of rows) {
    const rightChoices = r.choices.filter((c) => c.right && has(c.words))
    const wrongChoices = r.choices.filter((c) => !c.right && has(c.words))
    if (!rightChoices.length && !wrongChoices.length) continue
    questions++
    if (rightChoices.length) right++
    if (wrongChoices.length) wrong++
    for (const c of [...rightChoices, ...wrongChoices]) hits[c.right ? 'right' : 'wrong'].push({ test: r.test, no: r.no, where: c.right ? 'right' : 'wrong', text: c.text, ar: c.ar })
  }
  return { label, questions, right, wrong, hits: [...hits.right, ...hits.wrong] }
}

/** One result per word, and with two words or more, one for the choices that have all of them. */
export function searchWords(rows: Row[], terms: string[]): Result[] {
  const each = terms.map((t) => { const m = matcher(t); return search(rows, t, (ws) => ws.some(m)) })
  if (terms.length < 2) return each
  const ms = terms.map(matcher)
  return [...each, search(rows, terms.join(' + '), (ws) => ms.every((m) => ws.some(m)))]
}
