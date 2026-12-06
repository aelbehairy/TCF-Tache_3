// Key words for the B2–C2 question banks: the content words of a question, and the words of the
// passage that echo the question or the correct answer. Matching is by a crude French stem.

// Function words, and words every TCF question uses ("Selon l'intervenant, qu'apprend-on…").
const STOP = new Set(`
a afin ai aie ait alors apres au aucun aupres aussi autre autres aux avait avec avoir bien c ca car ce ceci cela celle celles celui
cependant ces cet cette ceux chaque chez ci comme comment d dans de des deux doit donc dont du elle elles en encore entre est et etait
etre eu eux fait faire faut font il ils j je l la le les leur leurs lors lui m ma mais me meme memes mes moins mon n ne ni nos notre
nous on ont ou par parce pas peu peut plus pour pourquoi pourrait qu quand que quel quelle quelles quels qui quoi s sa sans se selon
ses si sian sien son sont sous sur t ta te tel telle tels tes toi ton tous tout toute toutes tres tu un une vers vos votre vous y
apprend apprendon apprennent constate constatet dit dire explique expliquet indique pense propos sujet parle parlent concernant
intervenant intervenante journaliste personne personnes auteur auteurs article document texte reportage emission chronique
chroniqueur chroniqueuse locuteur interlocuteur homme femme cet cette quelest questce estce estil estelle sontils sontelles
`.split(/\s+/).filter(Boolean))

const WORD = /[A-Za-zÀ-ÖØ-öø-ÿŒœÆæ]+/g

const fold = (w: string) => w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae')
/** Same stem for "dégradation" and "dégradé"; short words must match whole. */
export const stem = (w: string) => { const f = fold(w); return f.length >= 6 ? f.slice(0, 6) : f }
const isContent = (w: string) => { const f = fold(w); return f.length >= 4 && !STOP.has(f) }

/** Stems of the content words of a piece of text. */
export function keyStems(text: string): Set<string> {
  const out = new Set<string>()
  for (const m of text.matchAll(WORD)) if (isContent(m[0])) out.add(stem(m[0]))
  return out
}

export type Piece = { t: string; k?: 'q' | 'a' }

/** Splits text into pieces; words whose stem is in `answer` get k='a', else in `question` k='q'. */
export function highlight(text: string, question: Set<string>, answer?: Set<string>): Piece[] {
  const out: Piece[] = []
  let last = 0
  for (const m of text.matchAll(WORD)) {
    const w = m[0]
    if (!isContent(w)) continue
    const s = stem(w)
    const k = answer?.has(s) ? 'a' : question.has(s) ? 'q' : undefined
    if (!k) continue
    if (m.index! > last) out.push({ t: text.slice(last, m.index) })
    out.push({ t: w, k })
    last = m.index! + w.length
  }
  if (last < text.length) out.push({ t: text.slice(last) })
  return out
}
