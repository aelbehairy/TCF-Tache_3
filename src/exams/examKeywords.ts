// Key words to remember a question by: the words of its question and text, and of its answer, that are
// found in few other questions. Rare words are the ones that tell one question from another.
import type { Exam } from '../types'

type Row = Exam['rows'][number]

const STOP = new Set(`
a à afin ai aie ainsi alors après assez au aucun aucune aujourd aussi autre autres aux avaient avais avait avant avec avez avoir avons ayant bien bon bonne c ça car ce ceci cela celle celles celui ces cet cette ceux chacun chaque chez ci comme comment contre d dans de depuis des deux devant doit donc dont du elle elles en encore entre est et étaient était été être eu eux fait faire fais faut fois font grand grande h ici il ils j jamais je jusqu l la là le les leur leurs lors lorsqu lui m ma mais me même mes moi moins mon n ne ni non nos notre nous on ont ou où par parce pas peu peut peuvent plus pour pourquoi pouvez pouvoir premier près puis qu quand que quel quelle quelles quels qui quoi s sa sans se ses si sien soit son sont sous suis sur t ta te tes toi ton tous tout toute toutes très tu un une unes uns va vers veut vos votre vous voudrais y
beaucoup cet chose choses dire dit doivent être faire fait jour jours mais monsieur madame mme moment personne personnes peut temps toujours tres vie voir vient vont
`.trim().split(/\s+/).map((w) => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))

/** A word as compared: lower case, no accents, no l’ d’ qu’ in front. */
export const normWord = (w: string) =>
  w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(?:l|d|j|m|n|s|t|c|qu|jusqu|lorsqu|puisqu)['’]/, '').replace(/-(?:t-)?(?:il|ils|elle|elles|on|je|tu|nous|vous)$/, '').replace(/['’-]+$/, '')

/**
 * A word without its feminine and plural endings: "stéréotypé", "stéréotypée" and "stéréotypés" are
 * the same word. Short words are kept whole: "les" is not "le".
 */
export const stem = (w: string) => w.length <= 4 ? w : w.replace(/(?:es|s|x)$/, '').replace(/e?e$/, '')

export const WORD = /[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu

/** A word that carries meaning: four letters or more, and not one of the most common words. */
export const isContent = (w: string) => w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w)

export const contentWords = (s: string) =>
  (s.match(WORD) ?? []).map(normWord).filter((w) => w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w) && !w.includes('-t-'))

export type Keywords = { content: Set<string>; answer: Set<string> }

const answerOf = (r: Row) => r.opts?.['ABCD'.indexOf(r.letter)] ?? r.fr

/**
 * For each question ("test-number"), its key words. Rarity is counted over distinct texts, so a question
 * repeated in several tests does not make its own words look common.
 */
export function keywordIndex(exams: Exam[]): Map<string, Keywords> {
  const docs = new Map<string, Set<string>>()
  const add = (text: string) => { if (text && !docs.has(text)) docs.set(text, new Set(contentWords(text))) }
  for (const e of exams) for (const r of e.rows) { add(`${r.q ?? ''}\n${r.doc ?? ''}`); for (const o of r.opts ?? [r.fr]) add(o) }
  const df = new Map<string, number>()
  for (const ws of docs.values()) for (const w of ws) df.set(w, (df.get(w) ?? 0) + 1)
  const idf = (w: string) => Math.log((docs.size + 1) / ((df.get(w) ?? 0) + 1))

  const top = (words: string[], n: number, weightOf: (w: string) => number) => {
    const score = new Map<string, number>()
    for (const w of words) score.set(w, (score.get(w) ?? 0) + weightOf(w))
    return new Set([...score].sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => w))
  }

  const out = new Map<string, Keywords>()
  for (const e of exams) {
    for (const r of e.rows) {
      const qWords = contentWords(r.q ?? ''), docWords = contentWords(r.doc ?? '')
      const all = [...qWords, ...docWords]
      // Words of the question asked count a little more: they are read first.
      const inQ = new Set(qWords)
      const content = top(all, all.length > 30 ? 5 : 4, (w) => idf(w) * (inQ.has(w) ? 1.5 : 1))
      const aWords = contentWords(answerOf(r) ?? '')
      const answer = top(aWords, aWords.length >= 6 ? 3 : 2, idf)
      out.set(`${e.id}-${r.no}`, { content, answer })
    }
  }
  return out
}
