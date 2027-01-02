// B2–C2 question banks for reading and listening: every question with its options, the correct answer
// marked, key words highlighted, and a practice mode that hides all answers until you pick one.
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckSquare, Eye, EyeOff, Link2, Repeat, RotateCcw, Square, Trash2, X } from 'lucide-react'
import { Choice, FilterGroup, SearchAndFilters, type ActiveFilter } from '../filters'
import { normalize } from '../lib'
import { LevelBadge, SpeakButton } from '../shared'
import type { QcmData, QcmQuestion } from '../types'
import { markKey, useCloudSync, useMarks, type Skill } from './marks'
import { HIDDEN_TESTS } from './visible'
import { highlight, keyStems, type Piece } from './keywords'
import { useEditsSync } from './edits'
import EditableAr from './EditableAr'
import ExamTabs from './ExamTabs'
import { answerLinks, type QcmLink } from './qcmMerge'
import QuestionMedia from './QuestionMedia'

const PAGE = 20
const LEVELS = ['B2', 'C1', 'C2'] as const
const NAMES: Record<Skill, { title: string; text: string }> = {
  reading: { title: 'Compréhension écrite', text: 'Text' },
  listening: { title: 'Compréhension orale', text: 'Transcript' },
}
const LETTERS = 'ABCD'
// Remembered on this device: every question in a list, or one at a time.
const VIEW_KEY = 'tcf-qcm-view:v1'
const readOne = () => { try { return localStorage.getItem(VIEW_KEY) === 'one' } catch { return false } }
const plainTest = (t: string) => t.split('-')[0].replace(/^0+(?=\d)/, '')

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

/* ------------------------------------------------------------- mistakes */

// Points of a question of each level in the TCF scoring: a C2 mistake costs the most.
const POINTS: Record<string, number> = { B2: 21, C1: 26, C2: 33 }
// Remembered on this device, apart from the answers, so clearing the answers to try again keeps them:
// how many times each question was answered wrong, and whether the last answer was right. off: a mistake
// made in the tests, cleared on this page.
const MISTAKES = 'tcf-qcm-mistakes:v1'
type Mistake = { n: number; ok: boolean; off?: boolean }
/** A mistake as shown: with the tests where the question was ticked wrong (reading, test-question). */
type Shown = Mistake & { from?: string[] }
type Mistakes = Record<string, Mistake>
function readMistakes(skill: Skill): Mistakes {
  try {
    const m = JSON.parse(localStorage.getItem(MISTAKES) ?? '{}')?.[skill]
    if (!m || typeof m !== 'object') return {}
    return Object.fromEntries(Object.entries(m).filter(([k, v]) => /^c[eo]-[\w-]+$/.test(k) && v && Number.isInteger((v as Mistake).n) && (v as Mistake).n >= 0)
      .map(([k, v]) => [k, { n: (v as Mistake).n, ok: !!(v as Mistake).ok, ...((v as Mistake).off ? { off: true } : {}) }])) as Mistakes
  } catch {
    return {}
  }
}
function useMistakes(skill: Skill) {
  const [mistakes, setMistakes] = useState<Mistakes>(() => readMistakes(skill))
  useEffect(() => {
    try {
      const all = JSON.parse(localStorage.getItem(MISTAKES) ?? '{}') || {}
      localStorage.setItem(MISTAKES, JSON.stringify({ ...all, [skill]: mistakes }))
    } catch {
      /* storage unavailable: keep in memory */
    }
  }, [skill, mistakes])
  return [mistakes, setMistakes] as const
}

/* ----------------------------------------------------------------- page */

export default function Qcm({ skill, data }: { skill: Skill; data: QcmData }) {
  const [level, setLevel] = useState<'all' | (typeof LEVELS)[number]>('all')
  const [repeated, setRepeated] = useState(false)
  const [query, setQuery] = useState('')
  const [practice, setPractice] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const [linked, setLinked] = useState(false)
  const [one, setOne] = useState(readOne)
  const [at, setAt] = useState(0)
  const chooseOne = (v: boolean) => {
    setOne(v)
    try { localStorage.setItem(VIEW_KEY, v ? 'one' : 'all') } catch { /* storage unavailable */ }
  }
  const [picks, setPicks] = usePicks(skill)
  const [mistakes, setMistakes] = useMistakes(skill)
  const [onlyMistakes, setOnlyMistakes] = useState(false)
  // Mistakes ticked to be repeated, and the ones being repeated (null: every mistake).
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [repeating, setRepeating] = useState<Set<string> | null>(null)
  useEditsSync()
  // The ticks of the tests (the wrong choices of exam mode tick too), synced like everywhere else.
  useCloudSync()
  const { isWrong } = useMarks()
  const pickFor = (q: QcmQuestion, i: number) => {
    setPicks((p) => ({ ...p, [q.id]: i }))
    setMistakes((m) => i !== q.answer
      ? { ...m, [q.id]: { n: (m[q.id]?.n ?? 0) + 1, ok: false } }
      : m[q.id] || shownMistakes[q.id] ? { ...m, [q.id]: { n: m[q.id]?.n ?? 0, ok: true } } : m)
  }

  useEffect(() => {
    document.title = `Questions B2–C2 — ${NAMES[skill].title}`
    window.scrollTo(0, 0)
  }, [skill])

  // Most repeated first, then by level and by the order of the PDF.
  const sorted = useMemo(() => [...data.questions].sort((a, b) =>
    b.tests.length - a.tests.length || LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.n - b.n), [data])
  const index = useMemo(() => new Map(sorted.map((q) => [q, normalize([q.question, ...q.options, q.text].join(' '))])), [sorted])
  // Questions whose answers are alike: the same answer in other words, or the correct answer of one a wrong choice of the other.
  const { links, groups } = useMemo(() => answerLinks(sorted), [sorted])
  const byId = useMemo(() => new Map(sorted.map((q) => [q.id, q])), [sorted])
  // Every mistake: answered wrong here, or (reading) ticked wrong in one of its tests; not those cleared here.
  const shownMistakes = useMemo(() => {
    const out: Record<string, Shown> = {}
    for (const q of sorted) {
      const m = mistakes[q.id]
      const from = skill === 'reading' && !m?.off
        ? q.tests.map((t) => t.replace(/^0+(?=\d)/, '')).filter((t) => {
          const [e, no] = t.split('-')
          return !HIDDEN_TESTS.has(e) && isWrong(markKey(skill, e, Number(no)))
        })
        : []
      if ((m && !m.off && (m.n > 0 || from.length)) || from.length) out[q.id] = { n: m?.off ? 0 : m?.n ?? 0, ok: m?.off ? false : m?.ok ?? false, ...(from.length ? { from } : {}) }
    }
    return out
  }, [sorted, mistakes, skill, isWrong])
  const results = useMemo(() => {
    const words = normalize(query).split(' ').filter(Boolean)
    const pass = (q: QcmQuestion) =>
      (level === 'all' || q.level === level) && (!repeated || q.tests.length > 1) && (!onlyMistakes || !!shownMistakes[q.id]) && (!repeating || repeating.has(q.id)) && words.every((w) => index.get(q)!.includes(w))
    // My mistakes: the ones that cost the most points first, then the ones not yet right, then the most often wrong.
    if (onlyMistakes) {
      const m = (q: QcmQuestion) => shownMistakes[q.id]
      return sorted.filter(pass).sort((a, b) => (POINTS[b.level] ?? 0) - (POINTS[a.level] ?? 0) || Number(m(a).ok) - Number(m(b).ok) || m(b).n - m(a).n)
    }
    // Linked: each group whole, its questions under each other, when one of them passes the other choices.
    return linked ? groups.filter((g) => g.some(pass)).flat() : sorted.filter(pass)
  }, [sorted, index, level, repeated, query, linked, groups, onlyMistakes, shownMistakes, repeating])
  const groupOf = useMemo(() => new Map(groups.flatMap((g, i) => g.map((q) => [q.id, i + 1] as const))), [groups])
  useEffect(() => { setShown(PAGE); setAt(0) }, [level, repeated, query, linked, onlyMistakes, repeating])
  useEffect(() => { if (!onlyMistakes) { setRepeating(null); setSelected(new Set()) } }, [onlyMistakes])
  const cur = Math.min(at, Math.max(results.length - 1, 0))
  const step = (d: number) => {
    const n = cur + d
    if (n < 0 || n >= results.length) return
    setAt(n)
    requestAnimationFrame(() => document.querySelector('.qcm-list')?.scrollIntoView({ block: 'start' }))
  }
  // One at a time, the arrow keys move between questions.
  useEffect(() => {
    if (!one) return
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select, [contenteditable="true"]') || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const answered = results.filter((q) => picks[q.id] !== undefined)
  const right = answered.filter((q) => picks[q.id] === q.answer).length
  const active: ActiveFilter[] = [
    ...(level !== 'all' ? [{ key: 'level', label: `Level ${level}`, clear: () => setLevel('all') }] : []),
    ...(repeated ? [{ key: 'rep', label: 'Repeated 2+ times', clear: () => setRepeated(false) }] : []),
    ...(linked ? [{ key: 'linked', label: 'Linked answers', clear: () => setLinked(false) }] : []),
    ...(onlyMistakes ? [{ key: 'mistakes', label: 'My mistakes', clear: () => setOnlyMistakes(false) }] : []),
    ...(repeating ? [{ key: 'repeating', label: `Repeating ${repeating.size} selected`, clear: () => setRepeating(null) }] : []),
    ...(one ? [{ key: 'one', label: 'One by one', clear: () => chooseOne(false) }] : []),
  ]
  const testCount = new Set(sorted.flatMap((q) => q.tests.map(plainTest))).size
  const fromTests = data.questions.filter((q) => q.id.startsWith('ce-t')).length
  // Every recorded mistake, by level, and the points they cost.
  const known = sorted.filter((q) => shownMistakes[q.id])
  const open = known.filter((q) => !shownMistakes[q.id].ok)
  const fromTestsCount = known.filter((q) => shownMistakes[q.id].from).length
  const lost = open.reduce((t, q) => t + (POINTS[q.level] ?? 0), 0)
  const byLevel = [...LEVELS].reverse().map((l) => [l, open.filter((q) => q.level === l).length] as const).filter(([, n]) => n > 0)
  // Try again: only the mistakes, the highest points first, with their answers cleared and hidden.
  const repeat = (ids: Set<string> | null) => {
    setPicks((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !(ids ? ids.has(k) : shownMistakes[k]))))
    setOnlyMistakes(true)
    setRepeating(ids)
    setPractice(true)
    setLinked(false)
    requestAnimationFrame(() => document.querySelector('.qcm-list')?.scrollIntoView({ block: 'start' }))
  }
  const retry = () => repeat(null)
  const toggleSelected = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  // Clear all: the mistakes answered here are forgotten, those of the tests are no longer shown here.
  const clearAll = () => {
    if (!confirm('Clear every mistake of this section from this page?')) return
    setMistakes(Object.fromEntries(known.filter((q) => shownMistakes[q.id].from).map((q) => [q.id, { n: 0, ok: true, off: true }])))
    setSelected(new Set())
    setRepeating(null)
    setOnlyMistakes(false)
  }
  const repeatedCount = sorted.filter((q) => (level === 'all' || q.level === level) && q.tests.length > 1).length

  return (
    <div className="wrap narrow qcm">
      <ExamTabs skill={skill} current="qcm" />
      <section className="hero">
        <h1 lang="fr">{NAMES[skill].title} : questions B2–C2</h1>
        <p className="lead">
          {sorted.length} questions from {testCount} tests, duplicates removed, most repeated first. The correct answer is marked and key words are highlighted.
        </p>
        <p className="eo-note">Source: the PDF « {data.meta.source.work} » provided by the user.{fromTests > 0 && ` ${fromTests} more come from the tests on this site that the PDF does not have.`}{skill === 'listening' && ' The transcripts were generated automatically and contain mistakes.'}</p>
      </section>

      <div className="toolbar">
        <SearchAndFilters query={query} setQuery={setQuery} label="Search the questions" active={active}>
          <FilterGroup legend="Level" ar="المستوى">
            <Choice name={`${skill}-level`} checked={level === 'all'} onChange={() => setLevel('all')} count={sorted.length}>All levels</Choice>
            {LEVELS.map((l) => (
              <Choice key={l} name={`${skill}-level`} checked={level === l} onChange={() => setLevel(l)} count={data.meta.levels[l]}>{l}</Choice>
            ))}
          </FilterGroup>
          <FilterGroup legend="Show" ar="عرض">
            <Choice type="checkbox" checked={repeated} onChange={() => setRepeated(!repeated)} count={repeatedCount}><Repeat size={15} aria-hidden="true" /> Repeated 2+ times only</Choice>
            <Choice type="checkbox" checked={linked} onChange={() => setLinked(!linked)} count={links.size}><Link2 size={15} aria-hidden="true" /> Linked answers, under each other</Choice>
            <Choice type="checkbox" checked={onlyMistakes} onChange={() => setOnlyMistakes(!onlyMistakes)} count={known.length}><AlertTriangle size={15} aria-hidden="true" /> My mistakes, highest points first</Choice>
          </FilterGroup>
          <FilterGroup legend="View" ar="العرض">
            <Choice name={`${skill}-qcm-view`} checked={!one} onChange={() => chooseOne(false)}>All questions</Choice>
            <Choice name={`${skill}-qcm-view`} checked={one} onChange={() => chooseOne(true)}>One by one</Choice>
          </FilterGroup>
        </SearchAndFilters>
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
        {known.length > 0 && (
          <div className="qcm-mistakes" role="region" aria-label="My mistakes">
            <p>
              <AlertTriangle size={17} aria-hidden="true" /> <strong>{open.length} {open.length === 1 ? 'mistake' : 'mistakes'} to fix</strong>
              {open.length > 0 && <> · <strong>{lost} points</strong> at stake</>}
              {byLevel.map(([l, n]) => <span key={l} className={`qcm-mk-level lvl-${l}`}>{l} ×{n} <span className="muted">({POINTS[l]} pts each)</span></span>)}
              {known.length > open.length && <span className="muted"> · {known.length - open.length} corrected</span>}
            </p>
            {fromTestsCount > 0 && <p className="small muted">{fromTestsCount} of them ticked wrong in the tests, the others answered wrong on this page. Saved on this device.</p>}
            {open.some((q) => q.level === 'C2' || q.level === 'C1') && (
              <p className="small">Be careful first with the {open.some((q) => q.level === 'C2') ? 'C2' : 'C1'} ones: they cost the most points.</p>
            )}
            <p className="chip-row">
              <button className="btn" onClick={retry}><RotateCcw size={17} aria-hidden="true" /> Try my mistakes again</button>
              {!onlyMistakes && <button className="btn ghost" onClick={() => setOnlyMistakes(true)}><CheckSquare size={16} aria-hidden="true" /> Select mistakes to repeat</button>}
              <button className="btn ghost sel-remove" onClick={clearAll}><Trash2 size={16} aria-hidden="true" /> Clear all mistakes</button>
            </p>
            {onlyMistakes && (
              <p className="chip-row qcm-select-bar">
                <button className="btn" disabled={!selected.size} onClick={() => repeat(new Set(selected))}><Repeat size={16} aria-hidden="true" /> Repeat selected ({selected.size})</button>
                <button className="btn ghost" onClick={() => setSelected(new Set(results.map((q) => q.id)))}><CheckSquare size={16} aria-hidden="true" /> Select all shown</button>
                <button className="btn ghost" disabled={!selected.size} onClick={() => setSelected(new Set())}><Square size={16} aria-hidden="true" /> Select none</button>
              </p>
            )}
          </div>
        )}
        <p className="qcm-legend small">
          <mark className="kw kw-q">key words</mark> of the question
          {' · '}<mark className="kw kw-a">words</mark> that point to the correct answer{practice && ' (shown once you answer)'}
        </p>
      </div>

      <p className="result-count" aria-live="polite">{results.length} {results.length === 1 ? 'question' : 'questions'}</p>
      {results.length === 0 && <div className="empty"><p>No question matches.</p></div>}
      <ol className="qcm-list" start={one ? cur + 1 : undefined}>
        {(one ? results.slice(cur, cur + 1) : results.slice(0, shown)).map((q, i, list) => {
          const g = linked ? groupOf.get(q.id) : undefined
          // The first question of each group says so.
          const before = one ? results[cur - 1] : list[i - 1]
          const first = g !== undefined && (!before || groupOf.get(before.id) !== g)
          return (
            <li key={q.id} className={g !== undefined ? 'in-group' : undefined}>
              {first && <p className="qcm-group-head"><Link2 size={15} aria-hidden="true" /> Linked answers · group {g}</p>}
              {onlyMistakes && (
                <label className="qcm-select">
                  <input type="checkbox" checked={selected.has(q.id)} onChange={() => toggleSelected(q.id)} /> Select to repeat
                </label>
              )}
              <QcmCard q={q} skill={skill} practice={practice} pick={picks[q.id]} onPick={(i) => pickFor(q, i)} mistake={shownMistakes[q.id]} links={links.get(q.id)} byId={byId} />
            </li>
          )
        })}
      </ol>
      {one && results.length > 0 && (
        <nav className="qcm-nav" aria-label="Questions">
          <button className="btn ghost" onClick={() => step(-1)} disabled={cur === 0}><ArrowLeft size={18} aria-hidden="true" /> Previous question</button>
          <span className="small muted" aria-live="polite">{cur + 1} / {results.length}</span>
          <button className="btn" onClick={() => step(1)} disabled={cur >= results.length - 1}>Next question <ArrowRight size={18} aria-hidden="true" /></button>
        </nav>
      )}
      {!one && shown < results.length && (
        <p><button className="btn" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, results.length - shown)} more ({results.length - shown} left)</button></p>
      )}
    </div>
  )
}

/* ----------------------------------------------------------------- card */

const testLabel = (skill: Skill, t: string) => {
  const q = t.split('-')[1]
  return skill === 'reading' ? `T${plainTest(t)} Q${q}` : `T${plainTest(t)}`
}

function Marked({ pieces }: { pieces: Piece[] }) {
  return <>{pieces.map((p, i) => (p.k ? <mark key={i} className={`kw kw-${p.k}`}>{p.t}</mark> : p.t))}</>
}

function QcmCard({ q, skill, practice, pick, onPick, mistake, links, byId }: {
  q: QcmQuestion; skill: Skill; practice: boolean; pick?: number; onPick: (i: number) => void; mistake?: Shown; links?: QcmLink[]; byId: Map<string, QcmQuestion>
}) {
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
        {mistake && (
          <span className={`qcm-mk ${mistake.ok ? 'is-ok' : ''}`} title={`Answered wrong ${mistake.n} ${mistake.n === 1 ? 'time' : 'times'} on this page`}>
            {mistake.ok ? <Check size={13} aria-hidden="true" /> : <AlertTriangle size={13} aria-hidden="true" />}
            {mistake.ok ? 'Corrected' : 'My mistake'}{mistake.n > 0 && ` ×${mistake.n}`}{mistake.from && ` · in ${mistake.from.map((t) => `T${t.split('-')[0]} Q${t.split('-')[1]}`).join(', ')}`} · {POINTS[q.level] ?? 0} pts
          </span>
        )}
      </div>
      {skill === 'listening' && <QuestionMedia kind="bank" id={q.id} label="this question" />}
      <div className="qcm-text" lang="fr">
        <div className="title-row"><p className="qcm-label">{NAMES[skill].text}</p><SpeakButton text={q.text} label={`Listen to the ${NAMES[skill].text.toLowerCase()}`} /></div>
        {paragraphs.map((p, i) => <p key={i}><Marked pieces={p} /></p>)}
      </div>
      {/* The text first, as in the exam; the question asked under it, just above the choices. */}
      <div className="title-row qcm-ask">
        <h2 className="qcm-q" id={`${q.id}-q`} lang="fr">{q.question ? <Marked pieces={title} /> : <span className="muted">Question inside the transcript</span>}</h2>
        {q.question && <SpeakButton text={q.question} label="Listen to the question" />}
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
          <p className="qcm-say"><SpeakButton text={q.options[q.answer]} label="Listen to the correct answer">Listen to answer {LETTERS[q.answer]}</SpeakButton></p>
          {q.answerAr && <EditableAr fr={q.options[q.answer]} ar={q.answerAr} name="the correct answer" prefix="الإجابة: " />}
        </div>
      )}
      {revealed && links && <LinkNotes skill={skill} links={links} byId={byId} />}
    </article>
  )
}

/** Where the answer of this question is alike in another one: answering by memory there is a trap. */
function LinkNotes({ skill, links, byId }: { skill: Skill; links: QcmLink[]; byId: Map<string, QcmQuestion> }) {
  return (
    <ul className="qcm-links" aria-label="Linked answers">
      {links.map((l, i) => {
        const o = byId.get(l.id)
        if (!o) return null
        const where = <strong>{o.tests.slice(0, 3).map((t) => testLabel(skill, t)).join(' · ')}</strong>
        const ask = o.question ? <> (« <span lang="fr">{o.question}</span> »)</> : null
        const text = o.options[LETTERS.indexOf(l.letter)]
        return (
          <li key={i} className={`qcm-link is-${l.kind}`}>
            <Link2 size={14} aria-hidden="true" />{' '}
            {l.kind === 'same' && <>The same answer, in other words, in {where}{ask}: « <span lang="fr">{text}</span> ».</>}
            {l.kind === 'wrongThere' && <>This answer is the wrong choice {l.letter} in {where}{ask}: « <span lang="fr">{text}</span> ».</>}
            {l.kind === 'wrongHere' && <>Choice {l.letter} here is wrong, but it is the correct answer in {where}{ask}: « <span lang="fr">{o.options[o.answer]}</span> ».</>}
          </li>
        )
      })}
    </ul>
  )
}
