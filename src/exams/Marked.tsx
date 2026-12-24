// A text with its key words highlighted: every word whose compared form is one of `words`.
// With `onPick`, every word can be tapped to add or remove its highlight.
import { normWord, WORD } from './examKeywords'

export default function Marked({ text, words, className, onPick }: {
  text: string; words?: Set<string>; className: string; onPick?: (word: string) => void
}) {
  if (!words?.size && !onPick) return <>{text}</>
  const parts: React.ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(WORD)) {
    const w = normWord(m[0])
    const hit = !!words?.has(w)
    if (!hit && !onPick) continue
    parts.push(text.slice(last, m.index))
    if (onPick) {
      const Tag = hit ? 'mark' : 'span'
      parts.push(
        <Tag key={m.index} className={hit ? `${className} kw-pick` : 'kw-pick'} onClick={(e) => { e.preventDefault(); onPick(w) }}>{m[0]}</Tag>,
      )
    } else {
      parts.push(<mark key={m.index} className={className}>{m[0]}</mark>)
    }
    last = m.index + m[0].length
  }
  parts.push(text.slice(last))
  return <>{parts}</>
}
