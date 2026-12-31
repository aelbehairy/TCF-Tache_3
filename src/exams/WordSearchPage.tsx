// Search the tests for one word or several: in how many questions, in correct answers, in wrong choices.
import { useEffect, useMemo, useState } from 'react'
import { Check, KeyRound, Plus, Search, Trash2, X } from 'lucide-react'
import { examHref } from '../lib'
import type { Exam } from '../types'
import type { Skill } from './marks'
import { WORD, normWord } from './examKeywords'
import { matcher, nearWords, parseTerms, searchIndex, searchWords, vocabulary, type Result, type Where } from './wordSearch'
import ExamTabs from './ExamTabs'
import { addedId, answerMarks, exactForm, exactUses, keptWords, parseAdded, removedId } from './answerWords'
import { setEdit, useEditValues } from './edits'

const TITLE: Record<Skill, string> = { reading: 'Compréhension écrite', listening: 'Compréhension orale' }
const WHERE: Record<Where, string> = { right: 'Correct answer', wrong: 'Wrong choice' }

/** The text with every searched word marked. */
function Marked({ text, test }: { text: string; test: (w: string) => boolean }) {
  const out: (string | React.ReactElement)[] = []
  let last = 0
  for (const m of text.matchAll(WORD)) {
    if (!test(normWord(m[0]))) continue
    out.push(text.slice(last, m.index), <mark key={m.index} className="kw kw-answer">{m[0]}</mark>)
    last = m.index + m[0].length
  }
  out.push(text.slice(last))
  return <>{out}</>
}

/** What the counts say: always in the correct answer, always in a wrong one, or both. */
function verdict(r: Result) {
  if (!r.right && !r.wrong) return null
  if (!r.wrong) return <span className="ws-verdict is-right"><Check size={14} aria-hidden="true" /> Only in correct answers</span>
  if (!r.right) return <span className="ws-verdict is-wrong"><X size={14} aria-hidden="true" /> Only in wrong choices</span>
  return <span className="ws-verdict is-mixed">In both</span>
}

export default function WordSearch({ skill, exams, q }: { skill: Skill; exams: Exam[]; q?: string }) {
  const rows = useMemo(() => searchIndex(exams), [exams])
  const vocab = useMemo(() => vocabulary(rows), [rows])
  // Words sent from a selection on another page come in the link.
  const [query, setQuery] = useState(q ?? '')
  useEffect(() => { if (q !== undefined) setQuery(q) }, [q])
  const [open, setOpen] = useState<string | null>(null)
  const [show, setShow] = useState<Where | 'all'>('all')
  useEffect(() => {
    document.title = `Word search — ${TITLE[skill]}`
    window.scrollTo(0, 0)
  }, [skill])
  const terms = useMemo(() => parseTerms(query), [query])
  // Each word shown as typed, with its accents: "stéréotypé", not "stereotype".
  const typed = useMemo(() => {
    const m = new Map<string, string>()
    for (const t of query.split(/[\s,;]+/).filter(Boolean)) {
      const key = t.endsWith('*') ? `${normWord(t.slice(0, -1))}*` : normWord(t)
      if (!m.has(key)) m.set(key, t.toLowerCase())
    }
    return m
  }, [query])
  const label = (l: string) => l.split(' + ').map((t) => typed.get(t) ?? t).join(' + ')
  const results = useMemo(() => searchWords(rows, terms), [rows, terms])
  const all = useMemo(() => { const ms = terms.map(matcher); return (w: string) => ms.some((m) => m(w)) }, [terms])
  // A word exactly as typed ("L’innovation", not "d’innovation" nor "innovations"): when it is only ever in
  // correct answers, it can be added to the Answer words by hand.
  const value = useEditValues()
  const removedRaw = value(removedId(skill)) ?? ''
  const auto = useMemo(() => { const k = keptWords(exams, parseAdded(removedRaw)); return answerMarks([...k.singles, ...k.pairs]) }, [exams, removedRaw])
  const added = parseAdded(value(addedId(skill)))
  const saveAdded = (forms: string[]) => setEdit(addedId(skill), forms.join('|'))
  const exact = useMemo(() => {
    const seen = new Set<string>()
    return query.split(/[\s,;]+/).filter((t) => t && !t.endsWith('*') && (t.match(WORD) ?? []).length === 1 && t.match(WORD)?.[0].length === t.replace(/[.!?]+$/, '').length)
      .map((t) => t.replace(/[.!?]+$/, '')).filter((t) => { const f = exactForm(t); if (seen.has(f)) return false; seen.add(f); return true })
      .map((t) => ({ typed: t, form: exactForm(t), ...exactUses(exams, exactForm(t)), already: auto(t).some(Boolean) }))
  }, [query, exams, auto])

  return (
    <div className="wrap narrow exam word-search">
      <ExamTabs skill={skill} current="search" />
      <section className="hero">
        <h1 lang="fr">{TITLE[skill]}</h1>
        <p className="lead">
          Search the choices for one word or several, separated by spaces. For each word: in how many questions it is
          among the choices, in how many correct answers and in how many wrong choices. A word is found in all its
          forms: stéréotypé finds stéréotypée and stéréotypés. End a word with * to find every word that starts so (inform*).
          Over {rows.length} different questions: one repeated in several tests counts once.
        </p>
        <p className="lead" lang="ar" dir="rtl">ابحث في الاختيارات عن كلمة أو أكثر، وافصل بينها بمسافة: لكل كلمة عدد الأسئلة التي جاءت في اختياراتها، وكم مرة كانت في الإجابة الصحيحة وكم مرة في اختيار خاطئ.</p>
      </section>
      <label className="field words-search ws-input">
        <Search size={17} aria-hidden="true" />
        <input type="search" placeholder="message, rapports, inform*" aria-label="Words to search for" value={query} onChange={(e) => { setQuery(e.target.value); setOpen(null) }} lang="fr" autoFocus />
      </label>

      {terms.length > 0 && (
        <table className="ws-table">
          <caption className="sr-only">Results</caption>
          <thead>
            <tr><th scope="col">Word</th><th scope="col">Questions</th><th scope="col">Correct answer</th><th scope="col">Wrong choice</th><th scope="col"><span className="sr-only">Verdict</span></th></tr>
          </thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.label} className={open === r.label ? 'is-open' : undefined}>
                <th scope="row">
                  <button className="ws-word" aria-expanded={open === r.label} disabled={!r.questions} onClick={() => { setOpen(open === r.label ? null : r.label); setShow('all') }} lang="fr">{label(r.label)}</button>
                </th>
                <td data-label="Questions"><strong>{r.questions}</strong></td>
                <td data-label="Correct answer" className="is-right"><strong>{r.right}</strong></td>
                <td data-label="Wrong choice" className="is-wrong"><strong>{r.wrong}</strong></td>
                <td>{r.questions ? verdict(r) : <span className="muted small">Not found</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Each word searched: already in the Answer words or not, and when not, added with one click if it can be. */}
      {/* A word in no choice has the note with close words below instead. */}
      {exact.filter((x) => x.right.length > 0 || x.wrong > 0 || added.includes(x.form) || x.already).map((x) => {
        const isAdded = added.includes(x.form)
        const inList = isAdded || x.already
        const unique = x.wrong === 0 && x.right.length > 0
        return (
          <p key={x.form} className={`ws-exact${inList ? ' is-in' : unique ? ' is-unique' : ''}`} role="note" aria-label={`${x.typed} in Answer words`}>
            {inList
              ? <span className="ws-verdict is-right"><Check size={14} aria-hidden="true" /> Already in Answer words{isAdded ? ' (added)' : ''}</span>
              : <span className="ws-verdict is-wrong"><X size={14} aria-hidden="true" /> Not in Answer words</span>}
            <span><strong lang="fr">{x.typed}</strong> exactly as written: in {x.right.length} correct answer{x.right.length === 1 ? '' : 's'} and {x.wrong} wrong choice{x.wrong === 1 ? '' : 's'}.</span>
            {isAdded ? <button className="btn ghost" onClick={() => saveAdded(added.filter((f) => f !== x.form))}><Trash2 size={15} aria-hidden="true" /> Remove</button>
              : x.already ? <a className="btn ghost" href={`${examHref(skill, '').slice(0, -1)}/words`}><KeyRound size={15} aria-hidden="true" /> See Answer words</a>
              : unique ? <button className="btn" onClick={() => saveAdded([...added, x.form])}><Plus size={15} aria-hidden="true" /> Add to Answer words</button>
              : <span className="muted small">{x.right.length ? 'Not unique: it is also in a wrong choice.' : x.wrong ? 'Cannot be added: it is only in wrong choices.' : 'Cannot be added: it is in no choice.'}</span>}
            {/* Where it is in a wrong choice, every copy of a repeated question included: it may be a typo. */}
            {!inList && x.wrongAt.length > 0 && (
              <span className="ws-wrong-at">
                <span>Wrong choice:</span>
                {x.wrongAt.map((w) => (
                  <a key={`${w.test}-${w.no}`} href={`${examHref(skill, w.test)}/${w.no}`} className="tag tag-id" title={w.text} lang="fr">Test {w.test} · Q{w.no}: {w.text}</a>
                ))}
                {x.right.length > 0 && <button className="btn ghost" onClick={() => saveAdded([...added, x.form])}><Plus size={15} aria-hidden="true" /> Add anyway</button>}
              </span>
            )}
          </p>
        )
      })}

      {results.filter((r) => !r.questions && !r.label.includes(' + ')).map((r) => {
        const near = nearWords(vocab, r.label)
        return (
          <p key={r.label} className="ws-near" role="note">
            <span><strong lang="fr">{label(r.label)}</strong> is in no choice.</span>
            {near.length ? <>
              <span>Close words:</span>
              {near.map((n) => (
                <button key={n.word} className="chip" lang="fr" onClick={() => { setQuery(query.split(/[\s,;]+/).map((t) => (normWord(t.replace('*', '')) === r.label.replace('*', '') ? n.word : t)).join(' ')); setOpen(null) }}>
                  {n.word} <small>({n.choices})</small>
                </button>
              ))}
            </> : <span>No close word either.</span>}
          </p>
        )
      })}

      {results.filter((r) => r.label === open).map((r) => {
        const test = r.label.includes(' + ') ? all : matcher(r.label)
        const hits = r.hits.filter((h) => show === 'all' || h.where === show)
        return (
          <section key={r.label} className="ws-hits" aria-label={`Where ${label(r.label)} is`}>
            <div className="chip-row ws-show" role="group" aria-label="Show">
              {(['all', 'right', 'wrong'] as const).map((w) => (
                <button key={w} className="chip" aria-pressed={show === w} onClick={() => setShow(w)}>
                  {w === 'all' ? 'All' : WHERE[w]} ({w === 'all' ? r.hits.length : r.hits.filter((h) => h.where === w).length})
                </button>
              ))}
            </div>
            <ul className="ws-list">
              {hits.map((h, i) => (
                <li key={i} className={`is-${h.where}`}>
                  <span className="ws-meta">
                    <a href={`${examHref(skill, h.test)}/${h.no}`} className="tag tag-id">Test {h.test} · Q{h.no}</a>
                    <span className={`ws-where is-${h.where}`}>
                      {h.where === 'right' ? <Check size={13} aria-hidden="true" /> : <X size={13} aria-hidden="true" />} {WHERE[h.where]}
                    </span>
                  </span>
                  <span lang="fr"><Marked text={h.text} test={test} /></span>
                  {h.ar && <span className="word-ar" lang="ar" dir="rtl">{h.ar}</span>}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
