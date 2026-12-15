// Préparation TCF: a corrected admission test (grammar, tenses, questions, vocabulary, corrections, writing),
// each answer with an explanation in Arabic. Imported from the user's Word document by scripts/import-prep.mjs.
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { CheckCircle2, Circle, ClipboardCheck, Eye, EyeOff } from 'lucide-react'
import { Choice, FilterGroup, SearchAndFilters, type ActiveFilter } from '../filters'
import raw from '../data/prep.json'
import rawAr from '../data/prep-ar.json'
import { normalize } from '../lib'
import { CopyButton, SpeakButton, type PrefsApi } from '../shared'
import { PrintButton } from '../print'
import type { PrepData, PrepPart, PrepQuestion } from '../types'

const data = raw as unknown as PrepData
const { parts } = data
/** Arabic translations of the answers (and of some instructions), written for this site. */
const tr = rawAr as Record<string, { q?: string; a: string }>
const all = parts.flatMap((p) => p.groups.flatMap((g) => g.questions))
const index = new Map(all.map((q) => [q, normalize([q.question, q.answer, q.explanation, tr[q.id]?.q ?? '', tr[q.id]?.a ?? ''].join(' '))]))

type ListFilter = 'all' | 'todo' | 'known'

/** The question with its blanks drawn as a line. */
function Blanks({ text }: { text: string }) {
  return <>{text.split(/_{3,}/).map((t, i) => <Fragment key={i}>{i > 0 && <span className="blank" aria-label="blank" />}{t}</Fragment>)}</>
}

/** The answer with the filled or corrected words highlighted. */
function Answer({ q }: { q: PrepQuestion }) {
  if (!q.mark) return <>{q.answer}</>
  const [s, e] = q.mark
  return <>{q.answer.slice(0, s)}<mark className="kw kw-a">{q.answer.slice(s, e)}</mark>{q.answer.slice(e)}</>
}

export default function Prep({ part: partId, api }: { part?: string; api: PrefsApi }) {
  const { prefs, update } = api
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ListFilter>('all')
  const [practice, setPractice] = useState(false)
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set())
  const current = parts.find((p) => p.id === partId)

  useEffect(() => {
    document.title = current ? `${current.number}. ${current.title.fr} — Préparation TCF` : 'Préparation TCF Canada : test corrigé'
  }, [current])
  useEffect(() => { window.scrollTo(0, 0) }, [])

  const known = new Set(prefs.prepKnown)
  const words = normalize(query).split(' ').filter(Boolean)
  const keep = (q: PrepQuestion) =>
    words.every((w) => index.get(q)!.includes(w)) && (filter === 'all' || (filter === 'known') === known.has(q.id))
  const shown = useMemo(
    () => (current ? [current] : parts)
      .map((p) => ({ ...p, groups: p.groups.map((g) => ({ ...g, questions: g.questions.filter(keep) })).filter((g) => g.questions.length) }))
      .filter((p) => p.groups.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current, query, filter, prefs.prepKnown],
  )
  const count = shown.reduce((n, p) => n + p.groups.reduce((m, g) => m + g.questions.length, 0), 0)
  const shownQs = shown.flatMap((p) => p.groups.flatMap((g) => g.questions))

  const startPractice = () => { setRevealed(new Set()); setPractice(true) }
  const reveal = (id: string) => setRevealed((r) => new Set(r).add(id))
  const setKnown = (id: string, on: boolean) =>
    update({ prepKnown: on ? [...new Set([...prefs.prepKnown, id])] : prefs.prepKnown.filter((x) => x !== id) })

  const filters: { id: ListFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'todo', label: `To review (${all.length - known.size})` },
    { id: 'known', label: `Answered right (${known.size})` },
  ]
  // Choices that differ from the defaults, each with a way to undo it.
  const active: ActiveFilter[] = [
    ...(current ? [{ key: 'part', label: `${current.number}. ${current.title.fr}`, clear: () => { window.location.hash = '#/exam-prep' } }] : []),
    ...(filter !== 'all' ? [{ key: 'filter', label: filter === 'todo' ? 'To review' : 'Answered right', clear: () => setFilter('all') }] : []),
    ...(!prefs.prepShowTr ? [{ key: 'tr', label: 'Translation hidden', clear: () => update({ prepShowTr: true }) }] : []),
    ...(!prefs.prepShowAr ? [{ key: 'ar', label: 'Explanation hidden', clear: () => update({ prepShowAr: true }) }] : []),
  ]

  return (
    <div className="wrap narrow prep">
      <section className="hero">
        <h1 lang="fr">Préparation TCF Canada : test corrigé</h1>
        <p className="title-ar" lang="ar" dir="rtl">{data.meta.titleAr} · {data.meta.intro}</p>
        <p className="lead">
          {all.length} questions in {parts.length} parts, 100 points: grammar, tenses, questions, vocabulary, corrections and a short
          message. Every answer has the filled or corrected words <mark className="kw kw-a">highlighted</mark> and an explanation in Arabic.
        </p>
        <div className="progress" aria-label={`Progress: ${known.size} of ${all.length} questions answered right`}>
          <div className="progress-bar"><span style={{ width: `${(known.size / all.length) * 100}%` }} /></div>
          <span className="progress-text">{known.size} / {all.length} answered right</span>
        </div>
        <p className="eo-note">Source: the Word document « {data.meta.source.work} » provided by the user.</p>
      </section>

      <div className="toolbar">
        <SearchAndFilters query={query} setQuery={setQuery} label="Search the questions, answers and explanations" active={active}>
          <FilterGroup legend="Part" ar="القسم">
            <Choice name="prep-part" checked={!current} onChange={() => { window.location.hash = '#/exam-prep' }} count={all.length}>All parts</Choice>
            {parts.map((p) => (
              <Choice key={p.id} name="prep-part" lang="fr" checked={current === p} onChange={() => { window.location.hash = `#/exam-prep/${p.id}` }} count={p.groups.reduce((n, g) => n + g.questions.length, 0)}>
                {p.number}. {p.title.fr}
              </Choice>
            ))}
          </FilterGroup>
          <FilterGroup legend="Show" ar="عرض">
            {filters.map((f) => <Choice key={f.id} name="prep-filter" checked={filter === f.id} onChange={() => setFilter(f.id)}>{f.label}</Choice>)}
          </FilterGroup>
          <FilterGroup legend="Arabic" ar="العربية">
            <Choice type="checkbox" checked={prefs.prepShowTr} onChange={() => update({ prepShowTr: !prefs.prepShowTr })}><span lang="ar" dir="rtl">الترجمة</span> · translation</Choice>
            <Choice type="checkbox" checked={prefs.prepShowAr} onChange={() => update({ prepShowAr: !prefs.prepShowAr })}><span lang="ar" dir="rtl">الشرح بالعربي</span> · explanation</Choice>
          </FilterGroup>
        </SearchAndFilters>
        <div className="chip-row qcm-mode" role="group" aria-label="Answers">
          {practice ? (
            <>
              <button className="btn ghost" onClick={() => setPractice(false)}><Eye size={18} aria-hidden="true" /> Show all answers</button>
              <span className="qcm-score" role="status">{shownQs.filter((q) => revealed.has(q.id)).length} of {count} checked</span>
            </>
          ) : (
            <button className="btn" onClick={startPractice}>
              <EyeOff size={18} aria-hidden="true" /> <span>Hide all answers and practise</span> <span lang="ar" dir="rtl" className="btn-ar">إخفاء الإجابات للتدريب</span>
            </button>
          )}
        </div>
      </div>

      <p className="result-count" aria-live="polite">
        {count} {count === 1 ? 'question' : 'questions'}
        {query && <button className="link-btn" onClick={() => setQuery('')}>Clear search</button>}
      </p>
      {count === 0 ? (
        <div className="empty"><p>No question matches. Try another word, or reset the filters.</p></div>
      ) : (
        <div className="print-bar">
          <PrintButton label="Print with answers" sheet={() => <PrepSheet parts={shown} answers showAr={prefs.prepShowAr} showTr={prefs.prepShowTr} />} />
          <PrintButton label="Print the test only" sheet={() => <PrepSheet parts={shown} answers={false} showAr={false} showTr={prefs.prepShowTr} />} />
        </div>
      )}

      {shown.map((p) => {
        const qs = p.groups.flatMap((g) => g.questions)
        const right = qs.filter((q) => known.has(q.id)).length
        return (
          <section key={p.id} className="prep-part group sec-exam-prep" id={`part-${p.id}`} aria-labelledby={`h-${p.id}`}>
            <h2 id={`h-${p.id}`} className="group-h">
              <ClipboardCheck size={20} aria-hidden="true" />
              <span lang="fr">{p.number}. {p.title.fr}</span>
              <span className="prep-points">{p.points} points</span>
              <span className="group-sub" lang="ar" dir="rtl">{p.title.ar}</span>
            </h2>
            <p className="small muted prep-score">{right} / {qs.length} answered right in this part</p>
            {p.groups.map((g, gi) => (
              <Fragment key={gi}>
                {g.title && <h3 className="prep-group" lang="fr">{g.title}</h3>}
                <ol className="prep-list">
                  {g.questions.map((q) => (
                    <li key={q.id}>
                      <PrepCard
                        q={q}
                        showAr={prefs.prepShowAr}
                        showTr={prefs.prepShowTr}
                        hidden={practice && !revealed.has(q.id)}
                        onReveal={() => reveal(q.id)}
                        known={known.has(q.id)}
                        onKnown={(on) => setKnown(q.id, on)}
                      />
                    </li>
                  ))}
                </ol>
              </Fragment>
            ))}
          </section>
        )
      })}
    </div>
  )
}

function PrepCard({ q, showAr, showTr, hidden, onReveal, known, onKnown }: {
  q: PrepQuestion; showAr: boolean; showTr: boolean; hidden: boolean; onReveal: () => void; known: boolean; onKnown: (on: boolean) => void
}) {
  return (
    <article className={`qcm-card prep-card ${known ? 'is-known' : ''}`} id={q.id} aria-labelledby={`${q.id}-q`}>
      {!hidden && <SpeakButton className="card-speak" text={q.answer} label={`Listen to the correct answer of question ${q.n}`} />}
      <div className="prep-q">
        <span className="arg-n" aria-hidden="true">{q.n}</span>
        <p className="arg-fr" id={`${q.id}-q`} lang="fr"><Blanks text={q.question} /></p>
      </div>
      {showTr && tr[q.id]?.q && <p className="prep-tr ar" lang="ar" dir="rtl">{tr[q.id].q}</p>}
      {!hidden && (
        <>
          <div className="prep-answer">
            <span className="prep-label" lang="fr">Réponse</span>
            <div className="arg-row">
              <p className="arg-fr" lang="fr"><Answer q={q} /></p>
              <CopyButton text={q.answer} label={`Copy the answer to question ${q.n}`} />
            </div>
            {showTr && tr[q.id] && <p className="prep-tr ar" lang="ar" dir="rtl">{tr[q.id].a}</p>}
          </div>
          {showAr && <p className="prep-expl ar" lang="ar" dir="rtl"><strong>الشرح: </strong>{q.explanation}</p>}
        </>
      )}
      <div className="prep-actions">
        {hidden && (
          <button className="btn prep-reveal" onClick={onReveal}>
            <Eye size={18} aria-hidden="true" /> <span>Show the answer</span> <span lang="ar" dir="rtl" className="btn-ar">إظهار الإجابة</span>
          </button>
        )}
        <button className={`btn small ${known ? 'done' : 'ghost'}`} aria-pressed={known} onClick={() => onKnown(!known)}>
          {known ? <CheckCircle2 size={17} aria-hidden="true" /> : <Circle size={17} aria-hidden="true" />} {known ? 'Answered right' : 'I got it right'}
        </button>
      </div>
    </article>
  )
}

/* ========================================================= Print sheet */

function PrepSheet({ parts, answers, showAr, showTr }: { parts: PrepPart[]; answers: boolean; showAr: boolean; showTr: boolean }): ReactNode {
  return parts.map((p) => (
    <article className="ps-item ps-prep" key={p.id}>
      <h2 lang="fr">{p.number}. {p.title.fr} ({p.points} points)</h2>
      {p.groups.map((g, gi) => (
        <Fragment key={gi}>
          {g.title && <h3 lang="fr">{g.title}</h3>}
          <ol>
            {g.questions.map((q) => (
              <li key={q.id} value={q.n}>
                <p lang="fr"><Blanks text={q.question} /></p>
                {showTr && tr[q.id]?.q && <p lang="ar" dir="rtl">{tr[q.id].q}</p>}
                {answers ? (
                  <>
                    <p lang="fr"><strong>Réponse : </strong><span style={{ whiteSpace: 'pre-line' }}><Answer q={q} /></span></p>
                    {showTr && tr[q.id] && <p lang="ar" dir="rtl" style={{ whiteSpace: 'pre-line' }}>{tr[q.id].a}</p>}
                    {showAr && <p lang="ar" dir="rtl">الشرح: {q.explanation}</p>}
                  </>
                ) : (
                  <div className={`ps-lines ${p.id === 'ecrit' ? 'tall' : ''}`} aria-hidden="true" />
                )}
              </li>
            ))}
          </ol>
        </Fragment>
      ))}
    </article>
  ))
}
