// The recording of a listening question, and its picture when it has one (questions 1–8), from the capture
// of French Practice Studio: tests 1–41 question by question, and the B2–C2 bank by its choices.
// The list is loaded the first time a listening question needs it; the files come from its R2 storage.
import { useEffect, useState } from 'react'

/** a: the recording, i: the picture, k: the instruction (tests only), as in INSTRUCTIONS. */
type Item = { a: string; i?: string; k?: number }
export type ListeningMedia = { base: string; tests: Record<string, Item>; bank: Record<string, Item> }

// The instruction of the question in the exam, as French Practice Studio shows it.
const INSTRUCTIONS = [
  'Écoutez les 4 propositions. Choisissez celle qui correspond à l’image.',
  'Écoutez l’extrait sonore et les 4 propositions. Choisissez celle qui correspond à l’image.',
  'Écoutez l’extrait sonore et les 4 propositions. Choisissez la bonne réponse.',
  'Écoutez le document sonore et la question. Choisissez la bonne réponse.',
]

let cache: ListeningMedia | undefined
let loading: Promise<ListeningMedia> | undefined
const load = () => (loading ??= import('../data/listening-media.json').then((m) => (cache = m.default as ListeningMedia)))

/** The list, once loaded; undefined before, or when it is not needed. */
export function useListeningMedia(needed = true) {
  const [media, setMedia] = useState(cache)
  useEffect(() => {
    if (needed && !media) load().then(setMedia, () => { /* offline without it: no player */ })
  }, [needed, media])
  return needed ? media : undefined
}

/** kind tests: id "test-number"; kind bank: the bank question's id. */
export default function QuestionMedia({ kind, id, label }: { kind: 'tests' | 'bank'; id: string; label: string }) {
  const media = useListeningMedia()
  const item = media?.[kind][id]
  if (!media || !item) return null
  return (
    <div className="q-media">
      {item.k !== undefined && <p className="q-media-say" lang="fr">{INSTRUCTIONS[item.k]}</p>}
      {item.i && <img src={media.base + item.i} loading="lazy" alt={`Picture of ${label}`} />}
      <audio controls preload="none" src={media.base + item.a} aria-label={`Recording of ${label}`} />
    </div>
  )
}
