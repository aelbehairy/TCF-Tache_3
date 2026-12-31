// The words found only in correct answers, for one comprehension section.
import { useEffect, useMemo, useState } from 'react'
import { RotateCcw, Search, Trash2 } from 'lucide-react'
import { examHref } from '../lib'
import type { Exam } from '../types'
import type { Skill } from './marks'
import { addedId, addedWords, answerMarks, foundWords, keptWords, parseAdded, questionGroups, removedId, type AnswerWord } from './answerWords'
import { setEdit, useEditValues } from './edits'
import { normWord, stem, WORD } from './examKeywords'
import ExamTabs from './ExamTabs'
import { PdfButton, PrintButton } from '../print'
import arabic from '../data/answer-words-ar.json'

// The meaning of each word in Arabic, as it is used in its answers.
const AR_WORDS = arabic as Record<string, string>
/** The meaning of a word: of any of its forms that has one. */
const meaning = (w: AnswerWord) => w.forms.map((f) => AR_WORDS[f]).find(Boolean) ?? AR_WORDS[w.word]
const TITLE: Record<Skill, string> = { reading: 'Compréhension écrite', listening: 'Compréhension orale' }

/** The answer with the word marked, in any of its forms, or the two words of a pair. */
function Marked({ text, word }: { text: string; word: AnswerWord }) {
  const red = answerMarks([word])(text)
  const out: (string | React.ReactElement)[] = []
  let last = 0
  let i = 0
  for (const m of text.matchAll(WORD)) {
    if (!red[i++]) continue
    out.push(text.slice(last, m.index), <mark key={m.index} className="kw kw-answer">{m[0]}</mark>)
    last = m.index + m[0].length
  }
  out.push(text.slice(last))
  return <>{out}</>
}

export default function AnswerWords({ skill, exams }: { skill: Skill; exams: Exam[] }) {
  // The words alone, then the pairs of words side by side whose words are not answer words alone.
  // Without those taken off by hand, which can be put back.
  const value = useEditValues()
  const removedRaw = value(removedId(skill)) ?? ''
  const removedKeys = useMemo(() => parseAdded(removedRaw), [removedRaw])
  const { singles, pairs } = useMemo(() => keptWords(exams, removedKeys), [exams, removedKeys])
  const removed = useMemo(() => { const f = foundWords(exams); return [...f.singles, ...f.pairs].filter((w) => removedKeys.includes(w.word)) }, [exams, removedKeys])
  const removeFound = (word: string) => setEdit(removedId(skill), [...removedKeys, word].join('|'))
  const putBack = (word: string) => setEdit(removedId(skill), removedKeys.filter((k) => k !== word).join('|'))
  // The words added by hand from the word search, exactly as written ("l’innovation").
  const addedRaw = value(addedId(skill)) ?? ''
  const addedForms = useMemo(() => parseAdded(addedRaw), [addedRaw])
  const mine = useMemo(() => addedWords(exams, addedForms), [exams, addedForms])
  const removeAdded = (form: string) => setEdit(addedId(skill), addedForms.filter((f) => f !== form).join('|'))
  const [kind, setKind] = useState<'all' | 'one' | 'two' | 'added' | 'removed'>('all')
  const words = kind === 'one' ? singles : kind === 'two' ? pairs : kind === 'added' ? mine : kind === 'removed' ? removed : [...mine, ...singles, ...pairs]
  const group = useMemo(() => questionGroups(exams), [exams])
  // Different questions whose four choices are known: a question repeated in several tests counts once.
  const checked = useMemo(() => new Set(exams.flatMap((e) => e.rows.filter((r) => r.opts).map((r) => group(`${e.id}-${r.no}`)))).size, [exams, group])
  const [query, setQuery] = useState('')
  useEffect(() => {
    document.title = `Answer words — ${TITLE[skill]}`
    window.scrollTo(0, 0)
  }, [skill])
  const typed = query.trim()
  const q = normWord(typed)
  const shown = q ? words.filter((w) => w.word.includes(stem(q)) || w.word.includes(q) || w.forms.some((f) => f.includes(q)) || w.form.includes(typed.toLowerCase()) || meaning(w)?.includes(typed)) : words
  // The different questions whose correct answer has one of the words shown.
  const questions = new Set(shown.flatMap((w) => w.uses.map((u) => group(`${u.test}-${u.no}`)))).size

  // Printed or saved as PDF: the words shown, each with its meaning, its correct answers and their translation.
  const sheet = () => (
    <>
      <div className="ps-item">
        <p className="ps-cat">{TITLE[skill]} · Answer words · {shown.length} words · {questions} unique questions</p>
        <h2 lang="fr">Mots des bonnes réponses</h2>
        <p>Only ever in a correct answer, never in a wrong choice. If a choice has one of them, choose it.</p>
        <p lang="ar" dir="rtl">كلمات لم تظهر إلا في الإجابات الصحيحة. إذا وجدت واحدة منها في اختيار، فاختره.</p>
      </div>
      <div className="ps-words">
        {shown.map((w) => (
          <section key={w.word} className="ps-word">
            <h3><span lang="fr">{w.form}</span> <span className="ps-n">×{w.uses.length}</span>{meaning(w) && <span className="ps-mean" lang="ar" dir="rtl">{meaning(w)}</span>}</h3>
            <ol>
              {w.uses.map((u) => (
                <li key={`${u.test}-${u.no}`}>
                  <p lang="fr"><Marked text={u.answer} word={w} /> <small>(T{u.test} · Q{u.no})</small></p>
                  {u.ar && <p lang="ar" dir="rtl">{u.ar}</p>}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </>
  )

  // Downloaded as PDF: only the words shown and their meaning, in a table, 25 rows to a block.
  const table = () => {
    const blocks: AnswerWord[][] = []
    for (let i = 0; i < shown.length; i += 25) blocks.push(shown.slice(i, i + 25))
    return (
      <>
        <div className="ps-item">
          <p className="ps-cat">{TITLE[skill]} · Answer words · {shown.length} words · {questions} unique questions</p>
          <h2 lang="fr">Mots des bonnes réponses</h2>
          <p>Only ever in a correct answer, never in a wrong choice. If a choice has one of them, choose it.</p>
          <p lang="ar" dir="rtl">كلمات لم تظهر إلا في الإجابات الصحيحة. إذا وجدت واحدة منها في اختيار، فاختره.</p>
        </div>
        {blocks.map((rows, b) => (
          <table key={b} className="ps-block ps-table">
            <thead><tr><th>#</th><th>Mot</th><th>Answers</th><th lang="ar" dir="rtl">المعنى</th></tr></thead>
            <tbody>
              {rows.map((w, i) => (
                <tr key={w.word}>
                  <td className="ps-num">{b * 25 + i + 1}</td>
                  <td lang="fr"><strong>{w.form}</strong>{w.pair && <span className="ps-pair"> · 2 words</span>}</td>
                  <td className="ps-num">×{w.uses.length}</td>
                  <td lang="ar" dir="rtl">{meaning(w) ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </>
    )
  }

  return (
    <div className="wrap narrow exam answer-words">
      <ExamTabs skill={skill} current="words" />
      <section className="hero">
        <h1 lang="fr">{TITLE[skill]}</h1>
        <p className="lead">
          {singles.length} words, and {pairs.length} pairs of words side by side, that are only ever in a correct answer:
          each is in two correct answers or more, and in no wrong choice, over the {checked} questions whose four choices are known.
          If a choice has one of them, choose it.
        </p>
        <p className="lead" lang="ar" dir="rtl">كلمات لم تظهر إلا في الإجابات الصحيحة، ولم تأتِ أبدًا في اختيار خاطئ. إذا وجدت واحدة منها في اختيار، فاختره.</p>
      </section>
      <div className="words-bar">
        <label className="field words-search">
          <Search size={17} aria-hidden="true" />
          <input type="search" placeholder="Find a word, in French or Arabic" aria-label="Find a word" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <PrintButton label="Print" disabled={!shown.length} sheet={sheet} />
        {/* Two PDF files: the table of words and their meaning, or each word with its answers. */}
        <PdfButton label="PDF: words table" pdf={`answer-words-${skill === 'reading' ? 'lecture' : 'ecoute'}-table`} disabled={!shown.length} sheet={table} />
        <PdfButton label="PDF: with answers" pdf={`answer-words-${skill === 'reading' ? 'lecture' : 'ecoute'}-answers`} disabled={!shown.length} sheet={sheet} />
      </div>
      <div className="chip-row ws-show" role="group" aria-label="Show">
        {([['all', 'All', mine.length + singles.length + pairs.length], ['one', 'One word', singles.length], ['two', 'Two words', pairs.length], ...(mine.length ? [['added', 'Added', mine.length]] as const : []), ...(removed.length || kind === 'removed' ? [['removed', 'Removed', removed.length]] as const : [])] as const).map(([k, label, n]) => (
          <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{label} ({n})</button>
        ))}
      </div>
      <p className="muted small words-count" role="status">
        <strong>{shown.length}</strong> of {words.length} words · in <strong>{questions}</strong> unique questions
      </p>
      <ul className="words-list" aria-label="Answer words">
        {shown.map((w) => (
          <li key={w.word}>
            <details className={`word-card ${w.pair ? 'is-pair' : ''} ${w.exact ? 'is-added' : ''}`.trim()} data-forms={w.forms.join('|')}>
              <summary>
                <span className="word-name">
                  <strong lang="fr">{w.form}</strong>
                  {w.pair && <span className="pair-tag">2 words</span>}
                  {w.exact && <span className="pair-tag added-tag">Added</span>}
                  {kind === 'removed' ? (
                    <button className="icon-btn word-remove" aria-label={`Put ${w.form} back in Answer words`} title="Put back" onClick={(e) => { e.preventDefault(); e.stopPropagation(); putBack(w.word) }}>
                      <RotateCcw size={15} aria-hidden="true" />
                    </button>
                  ) : (
                    <button className="icon-btn word-remove" aria-label={`Remove ${w.form} from Answer words`} title="Remove" onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (w.exact) removeAdded(w.word); else removeFound(w.word) }}>
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  )}
                  {meaning(w) && <span className="word-mean" lang="ar" dir="rtl">{meaning(w)}</span>}
                </span>
                <span className="word-count" aria-label={`in ${w.uses.length} correct answers`}>×{w.uses.length}</span>
              </summary>
              <ul className="word-uses">
                {w.uses.map((u) => (
                  <li key={`${u.test}-${u.no}`}>
                    <a href={`${examHref(skill, u.test)}/${u.no}`} className="tag tag-id">Test {u.test} · Q{u.no}</a>
                    <span lang="fr"><Marked text={u.answer} word={w} /></span>
                    {u.ar && <span className="word-ar" lang="ar" dir="rtl">{u.ar}</span>}
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
    </div>
  )
}
