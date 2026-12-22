// Choices that look alike: two choices that share two or more main words (a trap worth reading slowly).

const STOP = new Set(`a à au aux avec ce ces cet cette d de des du elle elles en est et il ils je l la le les leur leurs lui m ma mais me mes moi mon n ne nos notre nous on ou où par pas pour plus qu que qui s sa se ses son sont sur t ta te tes toi ton tu un une vos votre vous y être avoir ont été fait faire peut doit sans dans ni très bien tout tous toute toutes même autre autres afin entre chez lors dont si comme car donc aussi encore déjà quand alors cela ça celui celle ceux celles`.split(/\s+/))

const plain = (w: string) => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** The main words of a choice, each with the stem it is compared by (so "handicap" and "handicapés" match). */
function mainWords(s: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const w of s.replace(/[’']/g, ' ').split(/[^\p{L}\p{N}]+/u)) {
    const p = plain(w)
    if (p.length > 2 && !STOP.has(p) && !out.has(p.slice(0, 6))) out.set(p.slice(0, 6), w)
  }
  return out
}

export type SimilarPair = { a: number; b: number; shared: string[] }

/** The pairs of choices sharing two or more main words, the words as written in the first one. */
export function similarChoices(opts: string[]): SimilarPair[] {
  const ws = opts.map(mainWords)
  const out: SimilarPair[] = []
  for (let a = 0; a < opts.length; a++) {
    for (let b = a + 1; b < opts.length; b++) {
      const shared = [...ws[a]].filter(([stem]) => ws[b].has(stem)).map(([, w]) => w)
      if (shared.length >= 2) out.push({ a, b, shared })
    }
  }
  return out
}
