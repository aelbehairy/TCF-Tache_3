// Oral Tâche 3: opinion subjects, each with three advantages, three disadvantages and a concrete example,
// in French with an Arabic translation. Imported from the user's spreadsheet by scripts/import-eo3.mjs.
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, CheckCircle2, Circle, FileText, Lightbulb, Mic, ThumbsDown, ThumbsUp } from 'lucide-react'
import raw from '../data/eo-tache3.json'
import { eo3Href, normalize, searchIndex } from '../lib'
import { CopyButton, CountdownTimer, SpeakButton, Translations, type PrefsApi } from '../shared'
import { PrintButton, PrintLine } from '../print'
import { Choice, FilterGroup, SearchAndFilters, type ActiveFilter } from '../filters'
import type { EoT3Subject, EoTache3Data } from '../types'

const data = raw as unknown as EoTache3Data
const { subjects } = data
const byId = new Map(subjects.map((s) => [s.id, s]))
const LABELS = {
  pour: { fr: 'Avantages', ar: 'المزايا' },
  contre: { fr: 'Inconvénients', ar: 'العيوب' },
} as const

const index = subjects.map((s) => ({
  item: s,
  title: normalize([s.title.fr, s.title.ar, String(s.number)].join(' ')),
  body: normalize([...s.pour, ...s.contre, s.example].flatMap((a) => [a.fr, a.ar]).join(' ')),
}))

type ListFilter = 'all' | 'bookmarked' | 'todo' | 'studied'

export default function EoTache3({ id, api }: { id?: string; api: PrefsApi }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ListFilter>('all')
  const subject = id ? byId.get(id) ?? subjects.find((s) => String(s.number) === id) : undefined

  useEffect(() => {
    document.title = subject ? `${subject.number}. ${subject.title.fr} — Oral Tâche 3` : 'Oral Tâche 3 : sujets — TCF Canada'
    window.scrollTo(0, 0)
  }, [subject])

  if (subject) return <SubjectPage key={subject.id} subject={subject} api={api} />
  if (id) {
    return (
      <div className="wrap narrow empty">
        <h1>Subject not found</h1>
        <p>This link does not match any of the {subjects.length} Tâche 3 subjects.</p>
        <a className="btn" href="#/eo-tache3"><ArrowLeft size={18} aria-hidden="true" /> All subjects</a>
      </div>
    )
  }
  return <Overview {...{ api, query, setQuery, filter, setFilter }} />
}

/* ============================================================= Overview */

function Overview({ api, query, setQuery, filter, setFilter }: {
  api: PrefsApi
  query: string; setQuery: (s: string) => void
  filter: ListFilter; setFilter: (f: ListFilter) => void
}) {
  const { prefs } = api
  const results = useMemo(() => {
    let list = searchIndex(index, query)
    if (filter === 'bookmarked') list = list.filter((s) => prefs.eo3Bookmarks.includes(s.id))
    if (filter === 'studied') list = list.filter((s) => prefs.eo3Studied.includes(s.id))
    if (filter === 'todo') list = list.filter((s) => !prefs.eo3Studied.includes(s.id))
    return query.trim() ? list : list.sort((a, b) => a.number - b.number)
  }, [query, filter, prefs.eo3Bookmarks, prefs.eo3Studied])
  const studied = prefs.eo3Studied.length
  const filters: { id: ListFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All subjects', count: subjects.length },
    { id: 'bookmarked', label: 'Bookmarked', count: prefs.eo3Bookmarks.length },
    { id: 'todo', label: 'Not studied', count: subjects.length - studied },
    { id: 'studied', label: 'Studied', count: studied },
  ]
  const active: ActiveFilter[] = filter !== 'all' ? [{ key: 'filter', label: filters.find((f) => f.id === filter)!.label, clear: () => setFilter('all') }] : []

  return (
    <div className="wrap">
      <section className="hero">
        <h1 lang="fr">Oral Tâche 3 : {subjects.length} sujets</h1>
        <p className="lead">
          You give <strong>your opinion</strong> on a question and defend it for about 4:30. Each subject has three advantages,
          three disadvantages and a concrete example, in simple French (B1) with an Arabic translation.
        </p>
        <div className="progress" aria-label={`Progress: ${studied} of ${subjects.length} subjects studied`}>
          <div className="progress-bar"><span style={{ width: `${(studied / subjects.length) * 100}%` }} /></div>
          <span className="progress-text">{studied} / {subjects.length} studied</span>
        </div>
        <p className="eo-note">Source: the spreadsheet « {data.meta.source.work} » provided by the user. For sentence templates, see <a href="#/eo-outils">Outils T3</a>.</p>
      </section>

      <div className="toolbar">
        <SearchAndFilters query={query} setQuery={setQuery} label="Search subjects in French or Arabic" active={active}>
          <FilterGroup legend="Show" ar="عرض">
            {filters.map((f) => <Choice key={f.id} name="eo3-filter" checked={filter === f.id} onChange={() => setFilter(f.id)} count={f.count}>{f.label}</Choice>)}
          </FilterGroup>
        </SearchAndFilters>
      </div>

      <p className="result-count" aria-live="polite">
        {results.length} {results.length === 1 ? 'subject' : 'subjects'}
        {(query || filter !== 'all') && <button className="link-btn" onClick={() => { setQuery(''); setFilter('all') }}>Reset</button>}
      </p>
      {results.length === 0 ? (
        <div className="empty"><p>No subject matches. Try another word, or reset the filters.</p></div>
      ) : (
        <>
          <div className="print-bar">
            <PrintButton
              label={results.length === subjects.length ? `Print all ${subjects.length} subjects` : `Print these subjects (${results.length})`}
              sheet={() => results.map((s) => <SubjectSheet key={s.id} subject={s} showAr={prefs.eotShowAr} />)}
            />
            <ArabicToggle api={api} label="Print with" />
          </div>
          <ul className="card-list">
            {results.map((s) => <li key={s.id}><SubjectCard subject={s} api={api} /></li>)}
          </ul>
        </>
      )}
    </div>
  )
}

function ArabicToggle({ api, label }: { api: PrefsApi; label: string }) {
  const on = api.prefs.eotShowAr
  return (
    <div className="chip-row" role="group" aria-label={label}>
      <button className="chip small" aria-pressed={on} onClick={() => api.update({ eotShowAr: !on })}>
        <span lang="ar" dir="rtl">العربية</span>
      </button>
    </div>
  )
}

function SubjectCard({ subject: s, api: { prefs } }: { subject: EoT3Subject; api: PrefsApi }) {
  const studied = prefs.eo3Studied.includes(s.id)
  return (
    <a className={`card ${studied ? 'is-studied' : ''}`} href={eo3Href(s.id)}>
      <div className="card-top">
        <span className="num">{s.number}</span>
        <span className="card-icons">
          {prefs.eo3Bookmarks.includes(s.id) && <BookmarkCheck size={17} aria-label="Bookmarked" />}
          {studied && <CheckCircle2 size={17} aria-label="Studied" className="ok" />}
        </span>
      </div>
      <h2 lang="fr">{s.title.fr}</h2>
      <p className="card-ar" lang="ar" dir="rtl">{s.title.ar}</p>
    </a>
  )
}

/* ========================================================= Print sheet */

function SubjectSheet({ subject: s, showAr }: { subject: EoT3Subject; showAr: boolean }) {
  return (
    <article className="ps-item">
      <h2 lang="fr">{s.number}. {s.title.fr}</h2>
      {showAr && <p className="ps-title" lang="ar" dir="rtl">{s.title.ar}</p>}
      <div className="ps-columns">
        {(['pour', 'contre'] as const).map((kind) => (
          <section key={kind}>
            <h3 lang="fr">{LABELS[kind].fr}</h3>
            <ol>{s[kind].map((a) => <li key={a.id}><PrintLine fr={a.fr} ar={a.ar} showAr={showAr} showEn={false} /></li>)}</ol>
          </section>
        ))}
      </div>
      <h3 lang="fr">Exemple</h3>
      <PrintLine fr={s.example.fr} ar={s.example.ar} showAr={showAr} showEn={false} />
    </article>
  )
}

/* ========================================================= Subject page */

function SubjectPage({ subject: s, api }: { subject: EoT3Subject; api: PrefsApi }) {
  const { prefs, update, toggleIn } = api
  const at = subjects.indexOf(s)
  const prev = subjects[at - 1]
  const next = subjects[at + 1]
  const studied = prefs.eo3Studied.includes(s.id)
  const marked = prefs.eo3Bookmarks.includes(s.id)
  const showAr = prefs.eotShowAr

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.altKey || e.ctrlKey || e.metaKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return
      if (e.key === 'ArrowLeft' && prev) window.location.hash = eo3Href(prev.id)
      if (e.key === 'ArrowRight' && next) window.location.hash = eo3Href(next.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prev, next])

  return (
    <article className="wrap narrow topic">
      <a className="back" href="#/eo-tache3"><ArrowLeft size={18} aria-hidden="true" /> Tous les sujets de la tâche 3</a>
      <div className="topic-meta"><span className="num big">{s.number}</span><span className="cat">Oral Tâche 3 · B1</span></div>
      <div className="title-row"><h1 lang="fr">{s.title.fr}</h1><SpeakButton text={s.title.fr} label="Listen to the title" /></div>
      <p className="title-ar" lang="ar" dir="rtl">{s.title.ar}</p>
      <p className="page-ref">
        <FileText size={15} aria-hidden="true" className="inline-icon" />{' '}
        <span lang="fr">« {data.meta.source.work} », ligne {s.number}</span>
      </p>

      <div className="controls" role="group" aria-label="Study controls">
        <ArabicToggle api={api} label="Show translations" />
        <button className="btn ghost" aria-pressed={marked} onClick={() => toggleIn('eo3Bookmarks', s.id)}>
          {marked ? <BookmarkCheck size={18} aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />} {marked ? 'Bookmarked' : 'Bookmark'}
        </button>
        <button className={`btn ${studied ? 'done' : 'ghost'}`} aria-pressed={studied} onClick={() => toggleIn('eo3Studied', s.id)}>
          {studied ? <CheckCircle2 size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />} {studied ? 'Studied' : 'Mark studied'}
        </button>
        <SpeakButton text={subjectText(s)} label="Listen to the subject, advantages, disadvantages and example">Listen to all</SpeakButton>
        <CopyButton text={subjectText(s)} label="Copy the subject, advantages, disadvantages and example">Copy all</CopyButton>
        <PrintButton label="Print" sheet={() => <SubjectSheet subject={s} showAr={showAr} />} />
        <a className="btn ghost" href="#/eo-outils"><Mic size={18} aria-hidden="true" /> Sentence templates</a>
      </div>

      <CountdownTimer
        seconds={prefs.eotTimerSec}
        onSeconds={(eotTimerSec) => update({ eotTimerSec })}
        note="Approximate. Tâche 3 lasts about 4:30, with no preparation time."
      />

      <div className="columns">
        {(['pour', 'contre'] as const).map((kind) => {
          const Icon = kind === 'pour' ? ThumbsUp : ThumbsDown
          return (
            <section key={kind} className={`group group-${kind}`} aria-labelledby={`h-${kind}`}>
              <h2 id={`h-${kind}`} className="group-h">
                <Icon size={20} aria-hidden="true" />
                <span lang="fr">{LABELS[kind].fr}</span>
                <span className="group-sub" lang="ar" dir="rtl">{LABELS[kind].ar}</span>
              </h2>
              <ol className="args">
                {s[kind].map((a, i) => (
                  <li className="arg" key={a.id} id={a.id}>
                    <div className="arg-row">
                      <span className="arg-n" aria-hidden="true">{i + 1}</span>
                      <p className="arg-fr" lang="fr">{a.fr}</p>
                      <span className="line-tools">
                        <SpeakButton text={a.fr} label={`Listen to ${kind === 'pour' ? 'advantage' : 'disadvantage'} ${i + 1}`} />
                        <CopyButton text={a.fr} label={`Copy ${kind === 'pour' ? 'advantage' : 'disadvantage'} ${i + 1} in French`} />
                      </span>
                    </div>
                    <Translations ar={a.ar} showAr={showAr} showEn={false} />
                  </li>
                ))}
              </ol>
            </section>
          )
        })}
      </div>

      <section className="group group-eo t3-example" aria-labelledby="h-example">
        <h2 id="h-example" className="group-h">
          <Lightbulb size={20} aria-hidden="true" />
          <span lang="fr">Exemple concret</span>
          <span className="group-sub" lang="ar" dir="rtl">مثال تطبيقي</span>
        </h2>
        <div className="arg-row"><span /><p className="arg-fr" lang="fr">{s.example.fr}</p><span className="line-tools"><SpeakButton text={s.example.fr} label="Listen to the example" /><CopyButton text={s.example.fr} label="Copy the example in French" /></span></div>
        <Translations ar={s.example.ar} showAr={showAr} showEn={false} />
      </section>

      <nav className="pager" aria-label="Subject navigation">
        {prev ? (
          <a className="pager-link" href={eo3Href(prev.id)} rel="prev">
            <ArrowLeft size={18} aria-hidden="true" />
            <span><span className="pager-label">Précédent · {prev.number}</span><span lang="fr" className="pager-title">{prev.title.fr}</span></span>
          </a>
        ) : <span />}
        {next ? (
          <a className="pager-link next" href={eo3Href(next.id)} rel="next">
            <span><span className="pager-label">Suivant · {next.number}</span><span lang="fr" className="pager-title">{next.title.fr}</span></span>
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        ) : <span />}
      </nav>
      <p className="muted small center">Tip: use the ← and → keys to move between subjects.</p>
    </article>
  )
}

const subjectText = (s: EoT3Subject) => [
  s.title.fr,
  '',
  `${LABELS.pour.fr} :`, ...s.pour.map((a, i) => `${i + 1}. ${a.fr}`),
  '',
  `${LABELS.contre.fr} :`, ...s.contre.map((a, i) => `${i + 1}. ${a.fr}`),
  '',
  `Exemple : ${s.example.fr}`,
].join('\n')
