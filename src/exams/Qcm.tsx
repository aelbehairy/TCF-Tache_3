// B2–C2 question banks for reading and listening: every question with its options, the correct answer
// marked, key words highlighted, and a practice mode that hides all answers until you pick one.
import { useEffect, useMemo, useState } from 'react'
import { Check, Eye, EyeOff, Repeat, RotateCcw, Search, X } from 'lucide-react'
import { normalize } from '../lib'
import { LevelBadge } from '../shared'
import type { QcmData, QcmQuestion } from '../types'
import type { Skill } from './marks'
import { highlight, keyStems, type Piece } from './keywords'
import ExamTabs from './ExamTabs'

const PAGE = 20
const LEVELS = ['B2', 'C1', 'C2'] as const
const NAMES: Record<Skill, { title: string; text: string }> = {
  reading: { title: 'Compréhension écrite', text: 'Text' },
  listening: { title: 'Compréhension orale', text: 'Transcript' },
}
const LETTERS = 'ABCD'

/* ---------------------------------------------------------------- picks */

const STORE = 'tcf-qcm:v1'
type Picks = Record<string, number>
function readPicks(skill: Skill): Picks {
  try {
    const all = JSON.parse(localStorage.getItem(STORE) ?? '{}')
    const p = all?.[skill]
    if (!p || typeof p !== 'object') return {}
    return Object.fromEntries(Object.entries(p).filter(([k, v]) => /^c[eo]-[\w-]+$/.test(k) && Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 3)) as Picks
  } catch {
    return {}
  }
}
function usePicks(skill: Skill) {
  const [picks, setPicks] = useState<Picks>(() => readPicks(skill))
  useEffect(() => {
    try {
      const all = JSON.parse(localStorage.getItem(STORE) ?? '{}') || {}
      localStorage.setItem(STORE, JSON.stringify({ ...all, [skill]: picks }))
    } catch {
      /* storage unavailable: keep in memory */
    }
  }, [skill, picks])
  return [picks, setPicks] as const
}

/* ----------------------------------------------------------------- page */

export default function Qcm({ skill, data }: { skill: Skill; data: QcmData }) {
  const [level, setLevel] = useState<'all' | (typeof LEVELS)[number]>('all')
  const [repeated, setRepeated] = useState(false)
  const [query, setQuery] = useState('')
  const [practice, setPractice] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const [picks, setPicks] = usePicks(skill)

  useEffect(() => {
    document.title = `Questions B2–C2 — ${NAMES[skill].title}`
    window.scrollTo(0, 0)
  }, [skill])

  // Most repeated first, then by level and by the order of the PDF.
  const sorted = useMemo(() => [...data.questions].sort((a, b) =>
    b.tests.length - a.tests.length || LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.n - b.n), [data])
  const index = useMemo(() => new Map(sorted.map((q) => [q, normalize([q.question, ...q.options, q.text].join(' '))])), [sorted])
  const results = useMemo(() => {
    const words = normalize(query).split(' ').filter(Boolean)
    return sorted.filter((q) =>
      (level === 'all' || q.level === level) && (!repeated || q.tests.length > 1) && words.every((w) => index.get(q)!.includes(w)))
  }, [sorted, index, level, repeated, query])
  useEffect(() => setShown(PAGE), [level, repeated, query])

  const answered = results.filter((q) => picks[q.id] !== undefined)
  const right = answered.filter((q) => picks[q.id] === q.answer).length
  const repeatedCount = sorted.filter((q) => (level === 'all' || q.level === level) && q.tests.length > 1).length

  return (
    <div className="wrap narrow qcm">
      <ExamTabs skill={skill} current="qcm" />
      <section className="hero">
        <h1 lang="fr">{NAMES[skill].title} : questions B2–C2</h1>
        <p className="lead">
          {sorted.length} questions from 40 tests, duplicates removed, most repeated first. The correct answer is marked and key words are highlighted.
        </p>
        <p className="eo-note">Source: the PDF « {data.meta.source.work} » provided by the user.{skill === 'listening' && ' The transcripts were generated automatically and contain mistakes.'}</p>
      </section>

      <div className="toolbar">
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Search the questions</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher · ابحث · Search" autoComplete="off" spellCheck={false} />
          {query && <button className="icon-btn" onClick={() => setQuery('')} aria-label="Clear search"><X size={16} /></button>}
        </label>
        <div className="chip-row" role="group" aria-label="Level">
          <button className="chip small" aria-pressed={level === 'all'} onClick={() => setLevel('all')}>All ({sorted.length})</button>
          {LEVELS.map((l) => (
            <button key={l} className="chip small" aria-pressed={level === l} onClick={() => setLevel(l)}>{l} ({data.meta.levels[l]})</button>
          ))}
          <button className="chip small" aria-pressed={repeated} onClick={() => setRepeated(!repeated)}>
            <Repeat size={14} aria-hidden="true" /> Repeated 2+ times ({repeatedCount})
          </button>
        </div>
        <div className="chip-row qcm-mode" role="group" aria-label="Answers">
          {practice ? (
            <>
              <button className="btn ghost" onClick={() => setPractice(false)}><Eye size={18} aria-hidden="true" /> Show all answers</button>
              <button className="btn ghost" disabled={!Object.keys(picks).length} onClick={() => setPicks({})}><RotateCcw size={17} aria-hidden="true" /> Clear my answers</button>
              <span className="qcm-score" role="status">{right} correct of {answered.length} answered</span>
            </>
          ) : (
            <button className="btn" onClick={() => setPractice(true)}>
              <EyeOff size={18} aria-hidden="true" /> <span>Hide all answers and practise</span> <span lang="ar" dir="rtl" className="btn-ar">إخفاء الإجابات للتدريب</span>
            </button>
          )}
        </div>
        <p className="qcm-legend small">
          <mark className="kw kw-q">key words</mark> of the question
          {' · '}<mark className="kw kw-a">words</mark> that point to the correct answer{practice && ' (shown once you answer)'}
        </p>
      </div>

      <p className="result-count" aria-live="polite">{results.length} {results.length === 1 ? 'question' : 'questions'}</p>
      {results.length === 0 && <div className="empty"><p>No question matches.</p></div>}
      <ol className="qcm-list">
        {results.slice(0, shown).map((q) => (
          <li key={q.id}>
            <QcmCard q={q} skill={skill} practice={practice} pick={picks[q.id]} onPick={(i) => setPicks((p) => ({ ...p, [q.id]: i }))} />
          </li>
        ))}
      </ol>
      {shown < results.length && (
        <p><button className="btn" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, results.length - shown)} more ({results.length - shown} left)</button></p>
      )}
    </div>
  )
}

/* ----------------------------------------------------------------- card */

const testLabel = (skill: Skill, t: string) => {
  const [test, q] = t.split('-')
  return skill === 'reading' ? `T${+test} Q${q}` : `T${+test}`
}

function Marked({ pieces }: { pieces: Piece[] }) {
  return <>{pieces.map((p, i) => (p.k ? <mark key={i} className={`kw kw-${p.k}`}>{p.t}</mark> : p.t))}</>
}

function QcmCard({ q, skill, practice, pick, onPick }: { q: QcmQuestion; skill: Skill; practice: boolean; pick?: number; onPick: (i: number) => void }) {
  const revealed = !practice || pick !== undefined
  const qStems = useMemo(() => keyStems(q.question), [q])
  const aStems = useMemo(() => keyStems(q.options[q.answer]), [q])
  const paragraphs = useMemo(() => q.text.split('\n').map((p) => highlight(p, qStems, revealed ? aStems : undefined)), [q, qStems, aStems, revealed])
  const title = useMemo(() => highlight(q.question, qStems), [q, qStems])

  return (
    <article className="qcm-card" id={q.id} aria-labelledby={`${q.id}-q`}>
      <div className="qcm-meta">
        <LevelBadge level={q.level} />
        <span className={`qcm-count ${q.tests.length > 1 ? 'is-repeated' : ''}`} title={`Appeared in ${q.tests.length} ${q.tests.length === 1 ? 'test' : 'tests'}`}>×{q.tests.length}</span>
        <span className="small muted">{q.tests.map((t) => testLabel(skill, t)).join(' · ')}</span>
      </div>
      <h2 className="qcm-q" id={`${q.id}-q`} lang="fr">{q.question ? <Marked pieces={title} /> : <span className="muted">Question inside the transcript</span>}</h2>
      <div className="qcm-text" lang="fr">
        <p className="qcm-label">{NAMES[skill].text}</p>
        {paragraphs.map((p, i) => <p key={i}><Marked pieces={p} /></p>)}
      </div>
      <ol className="qcm-opts">
        {q.options.map((o, i) => {
          const state = revealed && i === q.answer ? 'is-correct' : pick === i ? 'is-wrong' : ''
          const label = <><span className="opt-letter">{LETTERS[i]}</span><span lang="fr">{o}</span>{state === 'is-correct' && <Check size={17} aria-label="correct answer" className="opt-icon" />}{state === 'is-wrong' && <X size={17} aria-label="your answer, wrong" className="opt-icon" />}</>
          return (
            <li key={i}>
              {practice && pick === undefined
                ? <button className="opt" onClick={() => onPick(i)}>{label}</button>
                : <div className={`opt ${state}`}>{label}</div>}
            </li>
          )
        })}
      </ol>
      {revealed && (
        <div className="qcm-answer">
          {practice && pick !== undefined && (
            <p className={pick === q.answer ? 'ok' : 'bad'} role="status">
              {pick === q.answer ? 'Correct!' : `Not quite: the answer is ${LETTERS[q.answer]}.`}
            </p>
          )}
          {q.answerAr && <p className="ar" lang="ar" dir="rtl">الإجابة: {q.answerAr}</p>}
        </div>
      )}
    </article>
  )
}
