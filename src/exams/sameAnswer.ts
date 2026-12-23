// The same answer under a different question: the answer is the same words, but what is asked is not.
// Answering by memory there is a trap, so these questions carry a warning.
import type { Exam } from '../types'

type Row = Exam['rows'][number]

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()

// Words every question has: they say nothing of what is asked.
const STOP = new Set('que qui quoi quel quelle quels quelles quand comment pourquoi est sont les des une pour dans avec par sur cette cet ces son sa ses leur leurs vous nous ils elle elles faire fait doit peut'.split(' '))

const stems = (s: string) => new Set(plain(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.slice(0, 5)))

function alike(a: string, b: string) {
  const A = stems(a), B = stems(b)
  const shared = [...A].filter((w) => B.has(w)).length
  return shared / (new Set([...A, ...B]).size || 1)
}

/** Different when the questions asked differ; without a question on both, when the texts differ. Unknown: false. */
function differ(x: Row, y: Row) {
  // On the same text, a question asked in other words is still the same question.
  if (x.doc && y.doc && alike(x.doc, y.doc) >= 0.5) return false
  if (x.q && y.q) return alike(x.q, y.q) < 0.35
  if (x.doc && y.doc) return alike(x.doc, y.doc) < 0.25
  return false
}

export type OtherQuestion = { test: string; no: number; q?: string }

/** For each question ("test-number"), the questions of other tests with the same answer but a different question. */
export function sameAnswerElsewhere(exams: Exam[]): Map<string, OtherQuestion[]> {
  const byAnswer = new Map<string, { test: string; row: Row }[]>()
  for (const e of exams) {
    for (const row of e.rows) {
      const k = plain(row.fr)
      // Too short to mean anything, or a placeholder such as "(audio only)".
      if (k.length < 3 || row.fr.trim().startsWith('(')) continue
      byAnswer.set(k, [...(byAnswer.get(k) ?? []), { test: String(e.id), row }])
    }
  }
  const out = new Map<string, OtherQuestion[]>()
  for (const group of byAnswer.values()) {
    if (group.length < 2) continue
    for (const x of group) {
      const others = group.filter((y) => y.test !== x.test && differ(x.row, y.row)).map((y) => ({ test: y.test, no: y.row.no, q: y.row.q }))
      if (others.length) out.set(`${x.test}-${x.row.no}`, others)
    }
  }
  return out
}

export type WrongElsewhere = { test: string; no: number; q?: string; letter: string }

/**
 * For each question ("test-number"), the questions where its correct answer is one of the wrong choices.
 * The same words, right here and wrong there: the answer cannot be chosen by memory.
 */
export function wrongElsewhere(exams: Exam[]): Map<string, WrongElsewhere[]> {
  const wrongBy = new Map<string, WrongElsewhere[]>()
  for (const e of exams) {
    for (const row of e.rows) {
      row.opts?.forEach((o, i) => {
        const k = plain(o)
        if ('ABCD'[i] === row.letter || k.length < 3) return
        wrongBy.set(k, [...(wrongBy.get(k) ?? []), { test: String(e.id), no: row.no, q: row.q, letter: 'ABCD'[i] }])
      })
    }
  }
  const out = new Map<string, WrongElsewhere[]>()
  for (const e of exams) {
    for (const row of e.rows) {
      const right = row.opts?.['ABCD'.indexOf(row.letter)] ?? row.fr
      if (!right || right.trim().startsWith('(')) continue
      const hits = (wrongBy.get(plain(right)) ?? []).filter((h) => !(h.test === String(e.id) && h.no === row.no))
      if (hits.length) out.set(`${e.id}-${row.no}`, hits)
    }
  }
  return out
}
