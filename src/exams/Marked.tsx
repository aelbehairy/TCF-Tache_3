// A text with its key words highlighted, and the words highlighted or un-highlighted by hand.
// A hand-made change belongs to one place: the text it is in (`part`) and the word's position there.
import { normWord, WORD } from './examKeywords'

/** The changes made by hand in one question, by place ("part:position"), and what a tap does. */
export type Picker = {
  part: string
  user: { add: Set<string>; remove: Set<string> }
  /** While words can be tapped: called with the place tapped and whether it was highlighted. */
  onPick?: (place: string, highlighted: boolean) => void
}

/**
 * `answer`: for each word of the text, whether it is an answer word or part of an answer pair, shown in red
 * whatever else is marked: one in a choice points to it.
 */
export default function Marked({ text, words, className, pick, offset = 0, answer }: {
  text: string; words?: Set<string>; className: string; pick?: Picker; offset?: number; answer?: (text: string) => boolean[]
}) {
  const red = answer?.(text) ?? []
  if (!words?.size && !red.some(Boolean) && !pick?.user.add.size && !pick?.user.remove.size && !pick?.onPick) return <>{text}</>
  const parts: React.ReactNode[] = []
  let last = 0
  let n = offset
  let i = 0
  for (const m of text.matchAll(WORD)) {
    const place = `${pick?.part}:${n++}`
    const hit = pick?.user.add.has(place) || (!!words?.has(normWord(m[0])) && !pick?.user.remove.has(place))
    const key = !!red[i++]
    if (!hit && !key && !pick?.onPick) continue
    parts.push(text.slice(last, m.index))
    const classes = (...c: (string | false)[]) => c.filter(Boolean).join(' ')
    if (pick?.onPick) {
      const Tag = hit ? 'mark' : 'span'
      const onPick = pick.onPick
      parts.push(<Tag key={m.index} className={classes(hit && className, key && 'aw', 'kw-pick')} onClick={(e) => { e.preventDefault(); onPick(place, hit) }}>{m[0]}</Tag>)
    } else if (hit) {
      parts.push(<mark key={m.index} className={classes(className, key && 'aw')}>{m[0]}</mark>)
    } else {
      parts.push(<strong key={m.index} className="aw">{m[0]}</strong>)
    }
    last = m.index + m[0].length
  }
  parts.push(text.slice(last))
  return <>{parts}</>
}

/** How many words a text has, to number the words of the paragraphs that follow it. */
export const wordCount = (text: string) => (text.match(WORD) ?? []).length
