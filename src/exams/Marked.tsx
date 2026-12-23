// A text with its key words highlighted: every word whose compared form is one of `words`.
import { normWord, WORD } from './examKeywords'

export default function Marked({ text, words, className }: { text: string; words?: Set<string>; className: string }) {
  if (!words?.size) return <>{text}</>
  const parts: React.ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(WORD)) {
    if (!words.has(normWord(m[0]))) continue
    parts.push(text.slice(last, m.index), <mark key={m.index} className={className}>{m[0]}</mark>)
    last = m.index + m[0].length
  }
  parts.push(text.slice(last))
  return <>{parts}</>
}
