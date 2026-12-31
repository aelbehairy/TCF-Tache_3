// Words found only in correct answers: in every question with its four choices, a word that is in at
// least two different correct answers and in no wrong choice at all. Seeing one in a choice points to that choice.
// A word counts in all its forms: "stéréotypée" and "stéréotypes" are one word, and a wrong choice with
// any of its forms takes it off the list.
import type { Exam } from '../types'
import { contentWords, isContent, normWord, stem, WORD } from './examKeywords'

export type AnswerUse = { test: string; no: number; answer: string; ar: string }
/** `word` is the stem; `forms` the words as compared (no accents), `form` how it is written most often. */
export type AnswerWord = { word: string; form: string; forms: string[]; uses: AnswerUse[]; pair?: boolean; exact?: boolean }

/**
 * A word exactly as written, with its elision, case and accents aside: "L’innovation" is "l’innovation",
 * apart from "d’innovation" and "innovations".
 */
export const exactForm = (raw: string) => raw.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll("'", '’')

/** Where the words added by hand from the word search are kept, synced like the other changes. */
export const addedId = (skill: string) => `\u0002aw ${skill}`
export const parseAdded = (v?: string) => (v ? v.split('|').filter(Boolean) : [])
/** Where the found words taken off the list by hand are kept (by `word`: the stem, or the two stems of a pair). */
export const removedId = (skill: string) => `\u0002awx ${skill}`

const found = new WeakMap<Exam[], { singles: AnswerWord[]; pairs: AnswerWord[] }>()
/** The words and pairs found in the data, worked out once for a list of tests. */
export function foundWords(exams: Exam[]) {
  let f = found.get(exams)
  if (!f) {
    const singles = answerWords(exams)
    f = { singles, pairs: answerPairs(exams, new Set(singles.map((w) => w.word))) }
    found.set(exams, f)
  }
  return f
}
/** The found words, without those taken off by hand. */
export function keptWords(exams: Exam[], removed: string[]) {
  const { singles, pairs } = foundWords(exams)
  if (!removed.length) return { singles, pairs }
  const off = new Set(removed)
  return { singles: singles.filter((w) => !off.has(w.word)), pairs: pairs.filter((w) => !off.has(w.word)) }
}

/** In the correct answers and the wrong choices: in how many questions a word is, exactly as written. */
export function exactUses(exams: Exam[], form: string) {
  const group = questionGroups(exams)
  const right: (AnswerUse & { group: string })[] = []
  const wrong = new Set<string>()
  const wrongAt: { test: string; no: number; text: string }[] = []
  for (const e of exams) {
    for (const r of e.rows) {
      const g = group(`${e.id}-${r.no}`)
      const at = 'ABCD'.indexOf(r.letter)
      const choices = r.opts ?? [r.fr]
      choices.forEach((o, i) => {
        if (!(o.match(WORD) ?? []).some((raw) => exactForm(raw) === form)) return
        if (r.opts && i !== at) { wrong.add(g); wrongAt.push({ test: String(e.id), no: r.no, text: o }) }
        else if (!right.some((u) => u.group === g)) right.push({ test: String(e.id), no: r.no, answer: o, ar: r.ar, group: g })
      })
    }
  }
  return { right: right.map(({ group: _, ...u }) => u), wrong: wrong.size, wrongAt }
}

/** The words added by hand, each with the correct answers it is in. */
export function addedWords(exams: Exam[], forms: string[]): AnswerWord[] {
  return forms.map((f) => {
    const uses = exactUses(exams, f).right
    // Shown as written in its first answer: "L’innovation".
    const form = uses.flatMap((u) => u.answer.match(WORD) ?? []).find((raw) => exactForm(raw) === f) ?? f
    return { word: f, form, forms: [f], uses, exact: true }
  })
}

/**
 * The same question in several tests, as one group: each question lists the tests it is also in
 * ("4-3>B" is test 4, question 3). Gives, for "test-number", the name of its group.
 */
export function questionGroups(exams: Exam[]) {
  const parent = new Map<string, string>()
  const find = (k: string): string => {
    let p = parent.get(k) ?? k
    while (p !== (parent.get(p) ?? p)) p = parent.get(p) ?? p
    parent.set(k, p)
    return p
  }
  for (const e of exams) {
    for (const r of e.rows) {
      const k = `${e.id}-${r.no}`
      for (const d of r.dup ? r.dup.split(',') : []) parent.set(find(d.split('>')[0]), find(k))
    }
  }
  return find
}

/** Two answers that say nearly the same thing: most of their words are shared. */
function alike(a: string, b: string) {
  const x = new Set(contentWords(a).map(stem)), y = new Set(contentWords(b).map(stem))
  const shared = [...x].filter((w) => y.has(w)).length
  return shared / Math.max(1, new Set([...x, ...y]).size) >= 0.6
}

/** Every word of a text, by stem, with the words as compared. */
const stems = (text: string) => {
  const out = new Map<string, Set<string>>()
  for (const w of contentWords(text)) out.set(stem(w), (out.get(stem(w)) ?? new Set()).add(w))
  return out
}

export function answerWords(exams: Exam[], min = 2): AnswerWord[] {
  const group = questionGroups(exams)
  const right = new Map<string, (AnswerUse & { group: string })[]>()
  const wrong = new Set<string>()
  const forms = new Map<string, Set<string>>()
  const written = new Map<string, Map<string, number>>()
  for (const e of exams) {
    for (const r of e.rows) {
      if (!r.opts) continue
      const at = 'ABCD'.indexOf(r.letter)
      const g = group(`${e.id}-${r.no}`)
      r.opts.forEach((o, i) => {
        // Every word of a wrong choice is checked, short ones too: they may be the stem of a long one.
        if (i !== at) { for (const raw of o.match(WORD) ?? []) wrong.add(stem(normWord(raw))); return }
        for (const [s, ws] of stems(o)) {
          for (const w of ws) forms.set(s, (forms.get(s) ?? new Set()).add(w))
          const uses = right.get(s) ?? []
          // The same question again, in another test or written a little differently, counts once.
          if (uses.some((u) => u.group === g || alike(u.answer, o))) continue
          right.set(s, [...uses, { test: String(e.id), no: r.no, answer: o, ar: r.ar, group: g }])
        }
        for (const raw of o.match(WORD) ?? []) {
          const s = stem(normWord(raw)), f = written.get(s) ?? new Map<string, number>()
          const form = raw.toLowerCase().replace(/^(?:l|d|j|m|n|s|t|c|qu|jusqu|lorsqu|puisqu)['’]/, '')
          f.set(form, (f.get(form) ?? 0) + 1)
          written.set(s, f)
        }
      })
    }
  }
  return [...right]
    .filter(([s, uses]) => uses.length >= min && !wrong.has(s))
    .map(([s, uses]) => ({
      word: s,
      // Its forms as written, the most frequent first: "stéréotypée / stéréotypes".
      form: [...(written.get(s) ?? [])].sort((a, b) => b[1] - a[1]).map(([f]) => f).slice(0, 3).join(' / ') || s,
      forms: [...(forms.get(s) ?? [s])],
      uses: uses.map(({ group: _, ...u }) => u),
    }))
    .sort((a, b) => b.uses.length - a.uses.length || a.form.localeCompare(b.form, 'fr'))
}

/** The words of a text in order, each as written, as compared and by stem. */
const tokens = (text: string) => (text.match(WORD) ?? []).map((raw) => ({ raw, norm: normWord(raw), stem: stem(normWord(raw)) }))

/**
 * Two words side by side ("prendre conscience", "un message") that are only ever in correct answers: in two
 * different correct answers or more, and never side by side in a wrong choice. One of the two carries meaning;
 * neither is an answer word alone (`singles`, by stem), or the pair would add nothing.
 */
export function answerPairs(exams: Exam[], singles: Set<string>, min = 2): AnswerWord[] {
  const group = questionGroups(exams)
  const right = new Map<string, (AnswerUse & { group: string })[]>()
  const wrong = new Set<string>()
  const forms = new Map<string, Set<string>>()
  const written = new Map<string, Map<string, number>>()
  for (const e of exams) {
    for (const r of e.rows) {
      if (!r.opts) continue
      const at = 'ABCD'.indexOf(r.letter)
      const g = group(`${e.id}-${r.no}`)
      r.opts.forEach((o, i) => {
        const t = tokens(o)
        const all = t.slice(1).map((b, j) => ({ a: t[j], b }))
        // Every pair of a wrong choice is checked, common words too.
        if (i !== at) { for (const { a, b } of all) wrong.add(`${a.stem} ${b.stem}`); return }
        const pairs = all.filter(({ a, b }) => isContent(a.norm) || isContent(b.norm))
        const seen = new Set<string>()
        for (const { a, b } of pairs) {
          const k = `${a.stem} ${b.stem}`
          if (seen.has(k) || singles.has(a.stem) || singles.has(b.stem)) continue
          seen.add(k)
          forms.set(k, (forms.get(k) ?? new Set()).add(`${a.norm} ${b.norm}`))
          const f = written.get(k) ?? new Map<string, number>()
          const form = `${a.raw} ${b.raw}`.toLowerCase()
          f.set(form, (f.get(form) ?? 0) + 1)
          written.set(k, f)
          const uses = right.get(k) ?? []
          if (uses.some((u) => u.group === g || alike(u.answer, o))) continue
          right.set(k, [...uses, { test: String(e.id), no: r.no, answer: o, ar: r.ar, group: g }])
        }
      })
    }
  }
  return [...right]
    .filter(([k, uses]) => uses.length >= min && !wrong.has(k))
    .map(([k, uses]) => ({
      word: k,
      pair: true,
      form: [...(written.get(k) ?? [])].sort((a, b) => b[1] - a[1]).map(([f]) => f).slice(0, 2).join(' / '),
      forms: [...(forms.get(k) ?? [k])],
      uses: uses.map(({ group: _, ...u }) => u),
    }))
    .sort((a, b) => b.uses.length - a.uses.length || a.form.localeCompare(b.form, 'fr'))
}

/** The answer words and the pairs, as the choices are marked: which words of a text to show in red. */
export function answerMarks(words: AnswerWord[]) {
  const singles = new Set(words.filter((w) => !w.pair && !w.exact).map((w) => w.word))
  const pairs = new Set(words.filter((w) => w.pair).map((w) => w.word))
  const exact = new Set(words.filter((w) => w.exact).map((w) => w.word))
  /** For each word of the text, in order, whether it is an answer word or part of an answer pair. */
  return (text: string) => {
    const t = tokens(text)
    const hit = t.map((x) => singles.has(x.stem) || (exact.size > 0 && exact.has(exactForm(x.raw))))
    t.forEach((x, i) => { if (i && pairs.has(`${t[i - 1].stem} ${x.stem}`)) hit[i - 1] = hit[i] = true })
    return hit
  }
}
