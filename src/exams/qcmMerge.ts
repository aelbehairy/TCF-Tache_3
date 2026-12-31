// The B2–C2 bank, completed with the questions of the tests on this site that the PDF does not have,
// and the links between questions whose answers are alike.
import type { Exam, QcmData, QcmQuestion } from '../types'

type Level = QcmQuestion['level']
const levelOf = (no: number): Level | undefined => (no >= 36 ? 'C2' : no >= 30 ? 'C1' : no >= 20 ? 'B2' : undefined)
/** "01-21" and "1-21" are the same place: test 1, question 21. */
const place = (t: string) => t.replace(/^0+(?=\d)/, '')

/**
 * Adds every B2–C2 question of the tests (number 20 to 39, with its text, question and choices) that the bank
 * does not have yet, once: a question repeated in several tests is one question, with all its tests.
 */
export function withExamQuestions(data: QcmData, exams: Exam[]): QcmData {
  const known = new Set(data.questions.flatMap((q) => q.tests.map(place)))
  const groups = new Map<string, QcmQuestion>()
  let n = 1000
  for (const e of exams) {
    for (const r of e.rows) {
      const level = levelOf(r.no)
      const here = `${e.id}-${r.no}`
      const answer = 'ABCD'.indexOf(r.letter)
      if (!level || !r.opts || !r.q || !r.doc || answer < 0 || known.has(here)) continue
      // The same question in other tests, as the data lists it: "4-17>B" is test 4, question 17.
      const others = (r.dup ? r.dup.split(',') : []).map((d) => d.split('>')[0]).filter(Boolean)
      if (others.some((o) => known.has(o))) continue
      const key = [here, ...others].sort().join(' ')
      if (groups.has(key)) continue
      groups.set(key, { id: `ce-t${e.id}-${r.no}`, level, n: n++, tests: [here, ...others], question: r.q, text: r.doc, options: r.opts, answer, answerAr: r.ar })
    }
  }
  const questions = [...data.questions, ...groups.values()]
  const levels = { B2: 0, C1: 0, C2: 0 }
  for (const q of questions) levels[q.level]++
  return { ...data, meta: { ...data.meta, levels }, questions }
}

/* --------------------------------------------------------------- links */

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
const STOP = new Set('les des une pour dans avec par sur cette ces son sa ses leur leurs est sont plus que qui'.split(' '))
const stems = (s: string) => new Set(plain(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.slice(0, 5)))
/** Alike: at least 60% of their words the same (and two words at least), whatever the ending. */
const LIKE = 0.6
function alike(a: Set<string>, b: Set<string>) {
  if (a.size < 2 || b.size < 2) return false
  let shared = 0
  for (const w of a) if (b.has(w)) shared++
  return shared / (a.size + b.size - shared) >= LIKE
}

/**
 * same: the other question has a correct answer like this one.
 * wrongThere: this correct answer is like choice `letter`, a wrong one, of the other question.
 * wrongHere: choice `letter` here, a wrong one, is like the correct answer of the other question.
 */
export type QcmLink = { id: string; kind: 'same' | 'wrongThere' | 'wrongHere'; letter: string }

/** The links of each question, and the questions linked together, group by group, in the order given. */
export function answerLinks(questions: QcmQuestion[]) {
  const sets = questions.map((q) => q.options.map(stems))
  const links = new Map<string, QcmLink[]>()
  const add = (id: string, l: QcmLink) => links.set(id, [...(links.get(id) ?? []), l])
  const parent = questions.map((_, i) => i)
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])))
  questions.forEach((a, i) => {
    const right = sets[i][a.answer]
    questions.forEach((b, j) => {
      if (i === j) return
      sets[j].forEach((o, k) => {
        if (!alike(right, o)) return
        const letter = 'ABCD'[k]
        if (k === b.answer) {
          if (i < j) { add(a.id, { id: b.id, kind: 'same', letter }); add(b.id, { id: a.id, kind: 'same', letter: 'ABCD'[a.answer] }) }
        } else {
          add(a.id, { id: b.id, kind: 'wrongThere', letter })
          add(b.id, { id: a.id, kind: 'wrongHere', letter })
        }
        parent[find(i)] = find(j)
      })
    })
  })
  const byRoot = new Map<number, QcmQuestion[]>()
  questions.forEach((q, i) => { if (links.has(q.id)) byRoot.set(find(i), [...(byRoot.get(find(i)) ?? []), q]) })
  return { links, groups: [...byRoot.values()] }
}
