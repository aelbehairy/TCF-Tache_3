import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, Briefcase, Bus, CheckCircle2, ChevronDown, Circle, Cloud, CloudOff, Drama, Dumbbell, Eye, Filter,
  FileText, Flag, GraduationCap, House, KeyRound, Lightbulb, ListChecks, Luggage, MapPin, MessageCircleQuestion, Plane, Search,
  ShoppingCart, Star, Users, X, type LucideIcon,
} from 'lucide-react'
import raw from '../data/eo-tache2.json'
import qsRaw from '../data/eo-questions.json'
import { eo2Href, eoQuestionsHref, normalize, searchIndex } from '../lib'
import { CopyButton, CountdownTimer, LangToggles, LevelBadge, LevelNote, PriorityBadge, PriorityPanel, priorityRank, sourceCredit, Translations, type PrefsApi } from '../shared'
import { PrintButton, PrintLine } from '../print'
import { setPicked, usePicks, usePicksStatus, usePicksSync } from './picks'
import type { EoQuestionsData, EoScript, EoSubject, EoTache2Data } from '../types'

const data = raw as unknown as EoTache2Data
const { subjects } = data
const byId = new Map(subjects.map((s) => [s.id, s]))
const categoryById = new Map(data.categories.map((c) => [c.id, c]))
const sourceById = new Map(data.evidenceSources.map((s) => [s.id, s]))
const ICONS: Record<string, LucideIcon> = { Briefcase, Bus, Drama, Dumbbell, GraduationCap, House, KeyRound, Luggage, MapPin, Plane, ShoppingCart, Users }
const inCategory = (s: EoSubject, id: string) => s.category === id || s.alsoIn.includes(id)

// Ticked questions are saved per subject, because several subjects share one pass-partout category.
const passPartout = (qsRaw as unknown as EoQuestionsData).questions
const relatedOf = (s: EoSubject) => s.relatedQuestions ?? categoryById.get(s.category)!.relatedQuestions
const relatedQuestionsOf = (s: EoSubject) => passPartout.filter((q) => q.category === relatedOf(s))
const questionIdsOf = (s: EoSubject) => [...[s, ...s.variants].flatMap((v) => v.questions.map((q) => q.id)), ...relatedQuestionsOf(s).map((q) => q.id)]
/** The subject's ticked questions that still exist, in page order. */
const selectedFor = (s: EoSubject, ticked: (subject: string) => Set<string>) => {
  const set = ticked(s.id)
  return questionIdsOf(s).filter((id) => set.has(id))
}

const index = subjects.map((s) => ({
  item: s,
  title: normalize([s.title.fr, s.title.ar, s.title.en, String(s.number)].join(' ')),
  body: normalize([
    s.scenario.fr, s.scenario.ar, s.scenario.en,
    ...[s.category, ...s.alsoIn].flatMap((id) => { const c = categoryById.get(id)!; return [c.fr, c.ar, c.en] }),
    ...[s, ...s.variants].flatMap((v: EoScript) => [v.introduction.fr, v.introduction.ar, v.conclusion.fr, v.conclusion.ar, ...v.questions.flatMap((q) => [q.fr, q.ar, q.en])]),
  ].join(' ')),
}))

type ListFilter = 'all' | 'priority' | 'reported' | 'recommended' | 'bookmarked' | 'todo' | 'studied'

export default function EoTache2({ id, api }: { id?: string; api: PrefsApi }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [filter, setFilter] = useState<ListFilter>('all')
  const subject = id ? byId.get(id) ?? subjects.find((s) => String(s.number) === id) : undefined
  usePicksSync()

  useEffect(() => {
    document.title = subject ? `${subject.number}. ${subject.title.fr} — Oral Tâche 2` : 'Oral Tâche 2 : sujets — TCF Canada'
    window.scrollTo(0, 0)
  }, [subject])

  if (subject) return <SubjectPage key={subject.id} subject={subject} api={api} />
  if (id) {
    return (
      <div className="wrap narrow empty">
        <h1>Subject not found</h1>
        <p>This link does not match any of the {subjects.length} speaking subjects.</p>
        <a className="btn" href="#/eo-tache2"><ArrowLeft size={18} aria-hidden="true" /> All subjects</a>
      </div>
    )
  }
  return <Overview {...{ api, query, setQuery, category, setCategory, filter, setFilter }} />
}

/* ============================================================= Overview */

function Overview(props: {
  api: PrefsApi
  query: string; setQuery: (s: string) => void
  category: string; setCategory: (s: string) => void
  filter: ListFilter; setFilter: (f: ListFilter) => void
}) {
  const { api, query, setQuery, category, setCategory, filter, setFilter } = props
  const { prefs } = api
  const { ticked } = usePicks()
  const results = useMemo(() => {
    let list = searchIndex(index, query)
    if (category !== 'all') list = list.filter((s) => inCategory(s, category))
    switch (filter) {
      case 'priority': list = list.filter((s) => s.priority); break
      case 'reported': list = list.filter((s) => s.priority?.type === 'reported'); break
      case 'recommended': list = list.filter((s) => s.priority?.type === 'recommended'); break
      case 'bookmarked': list = list.filter((s) => prefs.eo2Bookmarks.includes(s.id)); break
      case 'studied': list = list.filter((s) => prefs.eo2Studied.includes(s.id)); break
      case 'todo': list = list.filter((s) => !prefs.eo2Studied.includes(s.id)); break
    }
    // Same order as the writing list: priority first, best matches first while searching.
    return query.trim() ? list : list.sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || a.number - b.number)
  }, [query, category, filter, prefs.eo2Bookmarks, prefs.eo2Studied])

  const studied = prefs.eo2Studied.length
  const withPicks = subjects.filter((s) => selectedFor(s, ticked).length)
  const filters: { id: ListFilter; label: string; icon?: ReactNode }[] = [
    { id: 'all', label: 'All' },
    { id: 'priority', label: 'Priority subjects', icon: <Star size={15} aria-hidden="true" /> },
    { id: 'bookmarked', label: `Bookmarked (${prefs.eo2Bookmarks.length})`, icon: <Bookmark size={15} aria-hidden="true" /> },
    { id: 'todo', label: 'Not studied' },
    { id: 'studied', label: `Studied (${studied})`, icon: <CheckCircle2 size={15} aria-hidden="true" /> },
  ]
  const priorityActive = filter === 'priority' || filter === 'reported' || filter === 'recommended'

  return (
    <div className="wrap">
      <section className="hero">
        <h1 lang="fr">Oral Tâche 2 : {subjects.length} sujets</h1>
        <p className="lead">
          A role-play: the examiner plays a friend, a neighbour or an employee, and <strong>you ask the questions</strong> to get
          information. Each subject has an introduction, 10 questions and a conclusion in French.
        </p>
        <div className="progress" aria-label={`Progress: ${studied} of ${subjects.length} subjects studied`}>
          <div className="progress-bar"><span style={{ width: `${(studied / subjects.length) * 100}%` }} /></div>
          <span className="progress-text">{studied} / {subjects.length} studied</span>
        </div>
        <p className="eo-note">
          French scenarios and scripts: {sourceCredit(data.meta.source)}. Short titles and Arabic/English translations were added by this site.
        </p>
      </section>

      <div className="toolbar">
        <label className="search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Search subjects in French, Arabic or English</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher · ابحث · Search" autoComplete="off" spellCheck={false} />
          {query && <button className="icon-btn" onClick={() => setQuery('')} aria-label="Clear search"><X size={16} /></button>}
        </label>
        <div className="chip-row" role="group" aria-label="Filters">
          {filters.map((f) => (
            <button key={f.id} className={`chip ${f.id === 'priority' ? 'chip-star' : ''}`} aria-pressed={f.id === 'priority' ? priorityActive : filter === f.id} onClick={() => setFilter(f.id)}>
              {f.icon}{f.label}
            </button>
          ))}
        </div>
        {priorityActive && (
          <div className="chip-row sub" role="group" aria-label="Priority type">
            <button className="chip small" aria-pressed={filter === 'priority'} onClick={() => setFilter('priority')}>Both</button>
            <button className="chip small" aria-pressed={filter === 'reported'} onClick={() => setFilter('reported')}><Star size={14} aria-hidden="true" /> Frequently reported</button>
            <button className="chip small" aria-pressed={filter === 'recommended'} onClick={() => setFilter('recommended')}><Lightbulb size={14} aria-hidden="true" /> Recommended practice</button>
            <a className="chip-link" href="#/about">How priority is decided</a>
          </div>
        )}
        <label className="select">
          <span className="sr-only">Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">Toutes les catégories ({subjects.length})</option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>{c.fr} — {c.en} ({subjects.filter((s) => inCategory(s, c.id)).length})</option>
            ))}
          </select>
          <ChevronDown size={18} aria-hidden="true" />
        </label>
        <div className="chip-row cats" role="group" aria-label="Categories">
          <button className="chip small" aria-pressed={category === 'all'} onClick={() => setCategory('all')}>Toutes</button>
          {data.categories.map((c) => (
            <button key={c.id} className="chip small" lang="fr" aria-pressed={category === c.id} onClick={() => setCategory(c.id)} title={`${c.en} · ${c.ar}`}>{c.fr}</button>
          ))}
        </div>
      </div>

      <p className="result-count" aria-live="polite">
        {results.length} {results.length === 1 ? 'subject' : 'subjects'}
        {(query || category !== 'all' || filter !== 'all') && (
          <button className="link-btn" onClick={() => { setQuery(''); setCategory('all'); setFilter('all') }}>Reset</button>
        )}
      </p>

      {results.length === 0 ? (
        <div className="empty"><p>No subject matches. Try another word, or reset the filters.</p></div>
      ) : (
        <>
          <div className="print-bar">
            <PrintButton
              label={results.length === subjects.length ? `Print all ${subjects.length} subjects` : `Print these subjects (${results.length})`}
              sheet={() => results.map((s) => <SubjectSheet key={s.id} subject={s} api={api} />)}
            />
            {withPicks.length > 0 && (
              <PrintButton
                label={`Print selected questions (${withPicks.length} ${withPicks.length === 1 ? 'subject' : 'subjects'})`}
                sheet={() => withPicks.map((s) => <SubjectSheet key={s.id} subject={s} api={api} selected={selectedFor(s, ticked)} />)}
              />
            )}
            <LangToggles ar={prefs.eo2ShowAr} en={prefs.eo2ShowEn} label="Print with" onChange={({ ar, en }) => api.update({ eo2ShowAr: ar, eo2ShowEn: en })} />
          </div>
          <ul className="card-list">
            {results.map((s) => <li key={s.id}><SubjectCard subject={s} api={api} /></li>)}
          </ul>
        </>
      )}

      <section className="review" aria-label="Review notes">
        {data.meta.review.map((r) => <p key={r}><Flag size={15} aria-hidden="true" /> <span>{r}</span></p>)}
      </section>
    </div>
  )
}

function CategoryLabel({ id }: { id: string }) {
  const c = categoryById.get(id)!
  const Icon = ICONS[c.icon]
  return <span className="cat" lang="fr">{Icon && <Icon size={14} aria-hidden="true" />} {c.fr}</span>
}

function SubjectCard({ subject: s, api: { prefs } }: { subject: EoSubject; api: PrefsApi }) {
  const studied = prefs.eo2Studied.includes(s.id)
  const picks = selectedFor(s, usePicks().ticked).length
  return (
    <a className={`card ${studied ? 'is-studied' : ''}`} href={eo2Href(s.id)}>
      <div className="card-top">
        <span className="num">{s.number}</span>
        <CategoryLabel id={s.category} />
        <span className="card-icons">
          {picks > 0 && <span className="card-picks" aria-label={`${picks} questions selected for printing`} title="Questions selected for printing"><ListChecks size={16} aria-hidden="true" />{picks}</span>}
          {prefs.eo2Bookmarks.includes(s.id) && <BookmarkCheck size={17} aria-label="Bookmarked" />}
          {studied && <CheckCircle2 size={17} aria-label="Studied" className="ok" />}
        </span>
      </div>
      <h2 lang="fr">{s.title.fr}</h2>
      <p className="card-ar" lang="ar" dir="rtl">{s.title.ar}</p>
      <p className="scenario" lang="fr">{s.scenario.fr}</p>
      <p className="card-en" lang="en">{s.title.en}</p>
      {s.priority && <PriorityBadge type={s.priority.type} />}
    </a>
  )
}

/* ========================================================= Subject page */

function PickBox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return <input type="checkbox" className="pick" checked={checked} onChange={onChange} aria-label={label} title="Select for printing" />
}

function PickBar({ label, ids, selected, setMany, sync }: { label: string; ids: string[]; selected: string[]; setMany: (ids: string[], on: boolean) => void; sync?: boolean }) {
  const n = ids.filter((id) => selected.includes(id)).length
  return (
    <p className="pick-bar" role="group" aria-label={label}>
      <ListChecks size={16} aria-hidden="true" />
      <span>{n} of {ids.length} selected for printing</span>
      <button className="link-btn" onClick={() => setMany(ids, true)} disabled={n === ids.length}>Select all</button>
      <button className="link-btn" onClick={() => setMany(ids, false)} disabled={n === 0}>Clear</button>
      {sync && <PickSync />}
    </p>
  )
}

const SYNC_TEXT: Record<ReturnType<typeof usePicksStatus>, string> = {
  idle: '',
  syncing: 'Saving online…',
  synced: 'Saved online',
  failed: 'Online saving failed: saved on this device',
  offline: 'Offline: saved on this device, sent online later',
}
function PickSync() {
  const status = usePicksStatus()
  const off = status === 'failed' || status === 'offline'
  return (
    <span className={`pick-sync ${off ? 'is-off' : ''}`} role="status">
      {off ? <CloudOff size={14} aria-hidden="true" /> : <Cloud size={14} aria-hidden="true" />} {SYNC_TEXT[status]}
    </span>
  )
}

/** Easy questions first; otherwise the PDF order. */
const easyFirst = (v: EoScript) => [...v.questions.filter((q) => q.easy), ...v.questions.filter((q) => !q.easy)]

const scriptText = (v: EoScript) =>
  [v.introduction.fr, ...easyFirst(v).map((q, i) => `${i + 1}. ${q.fr}`), v.conclusion.fr].join('\n\n')

/** A whole subject, or, with `selected`, only the ticked questions: script questions, then related pass-partout ones. */
function SubjectSheet({ subject: s, api: { prefs }, selected }: { subject: EoSubject; api: PrefsApi; selected?: string[] }) {
  const shown = { showAr: prefs.eo2ShowAr, showEn: prefs.eo2ShowEn }
  const pick = selected && new Set(selected)
  const all = [s, ...s.variants].map((v, n) => ({ v, n, qs: easyFirst(v).filter((q) => !pick || pick.has(q.id)) }))
  const withQs = all.filter((x) => x.qs.length)
  // Only related questions ticked: still print the first script's introduction and conclusion.
  const scripts = !pick ? all : withQs.length ? withQs : [all[0]]
  // All related pass-partout questions, or only the ticked ones.
  const related = relatedQuestionsOf(s).filter((q) => !pick || pick.has(q.id))
  return (
    <article className="ps-item">
      <p className="ps-cat" lang="fr">{categoryById.get(s.category)!.fr}{s.priority?.type === 'reported' && ' ★'}</p>
      <h2 lang="fr">{s.number}. {s.title.fr}</h2>
      {shown.showAr && <p className="ps-title" lang="ar" dir="rtl">{s.title.ar}</p>}
      <PrintLine fr={<><strong>Sujet :</strong> {s.scenario.fr}</>} ar={s.scenario.ar} en={s.scenario.en} {...shown} />
      {scripts.map(({ v, n, qs }, i) => (
        <section key={v.id ?? n}>
          {all.length > 1 && <h3>Script {n + 1}</h3>}
          <PrintLine fr={v.introduction.fr} ar={v.introduction.ar} {...shown} />
          {qs.length > 0 && (
            <ol>
              {qs.map((q) => <li key={q.id}><PrintLine fr={<>{q.easy && '★ '}{q.fr} <small>({q.level})</small></>} ar={q.ar} en={q.en} {...shown} /></li>)}
            </ol>
          )}
          {i === scripts.length - 1 && related.length > 0 && (
            <>
              <h3>Questions pass-partout — <span lang="fr">{categoryById.get(relatedOf(s))!.fr}</span></h3>
              <ol>
                {related.map((q) => <li key={q.id}><PrintLine fr={<>{q.fr} <small>({q.level})</small></>} ar={q.ar} en={q.en} {...shown} /></li>)}
              </ol>
            </>
          )}
          <PrintLine fr={v.conclusion.fr} ar={v.conclusion.ar} {...shown} />
        </section>
      ))}
    </article>
  )
}

function SubjectPage({ subject: s, api }: { subject: EoSubject; api: PrefsApi }) {
  const { prefs, update, toggleIn } = api
  const cat = categoryById.get(s.category)!
  const related = s.relatedQuestions ?? cat.relatedQuestions
  const at = subjects.indexOf(s)
  const prev = subjects[at - 1]
  const next = subjects[at + 1]
  const scripts = [{ id: s.id, category: s.category, sourcePage: s.sourcePage, sourceRef: s.sourceRef, introduction: s.introduction, questions: s.questions, conclusion: s.conclusion }, ...s.variants]
  const [active, setActive] = useState(0)
  const [practice, setPractice] = useState(false)
  const [revealed, setRevealed] = useState(0)
  const script = scripts[active]
  const questions = easyFirst(script)
  const easyCount = questions.filter((q) => q.easy).length
  const studied = prefs.eo2Studied.includes(s.id)
  const marked = prefs.eo2Bookmarks.includes(s.id)
  const relQs = relatedQuestionsOf(s)
  const selected = selectedFor(s, usePicks().ticked)
  const toggle = (id: string) => setPicked(s.id, [id], !selected.includes(id))
  const setMany = (ids: string[], on: boolean) => setPicked(s.id, ids, on)
  // Only the ticked questions; turns itself off when nothing is ticked any more.
  const [onlyPicked, setOnlyPicked] = useState(false)
  const filtering = onlyPicked && selected.length > 0
  const shownQs = filtering ? questions.filter((q) => selected.includes(q.id)) : questions
  const shownRel = filtering ? relQs.filter((q) => selected.includes(q.id)) : relQs

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.altKey || e.ctrlKey || e.metaKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return
      if (e.key === 'ArrowLeft' && prev) window.location.hash = eo2Href(prev.id)
      if (e.key === 'ArrowRight' && next) window.location.hash = eo2Href(next.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prev, next])

  return (
    <article className="wrap narrow topic">
      <a className="back" href="#/eo-tache2"><ArrowLeft size={18} aria-hidden="true" /> Tous les sujets oraux</a>
      <div className="topic-meta">
        <span className="num big">{s.number}</span>
        <span className="cat"><span lang="fr">{cat.fr}</span> · <span lang="ar" dir="rtl">{cat.ar}</span> · {cat.en}</span>
      </div>
      <h1 lang="fr">{s.title.fr}</h1>
      <p className="page-ref">
        <FileText size={15} aria-hidden="true" className="inline-icon" />{' '}
        <span lang="fr">PDF « {data.meta.source.work} », p. {script.sourcePage}{script.sourceRef ? ` ${script.sourceRef}` : ''}</span>
      </p>
      {s.alsoIn.length > 0 && (
        <p className="alsoin">Also listed in the PDF under: {s.alsoIn.map((id, i) => <span key={id} lang="fr">{i > 0 && ', '}{categoryById.get(id)!.fr}</span>)}</p>
      )}
      {s.priority && <PriorityPanel priority={s.priority} sources={sourceById} checkedOn={data.meta.evidenceCheckedOn} noun="subject" />}

      <section className="summary" aria-label="Scenario">
        <p lang="fr"><strong>Sujet :</strong> {s.scenario.fr}</p>
        {prefs.eo2ShowAr && <p lang="ar" dir="rtl" className="ar">{s.scenario.ar}</p>}
        {prefs.eo2ShowEn && <p lang="en" dir="ltr" className="en">{s.scenario.en}</p>}
      </section>

      <LangToggles ar={prefs.eo2ShowAr} en={prefs.eo2ShowEn} label="Show translations" onChange={({ ar, en }) => update({ eo2ShowAr: ar, eo2ShowEn: en })} />
      {(prefs.eo2ShowAr || prefs.eo2ShowEn) && <p className="site-tag">Translations added by this site, not part of the PDF.</p>}

      <div className="controls" role="group" aria-label="Study controls">
        <button className="btn ghost" aria-pressed={practice} onClick={() => { setPractice(!practice); setRevealed(0) }}><GraduationCap size={18} aria-hidden="true" /> Practice mode</button>
        <button className="btn ghost" aria-pressed={marked} onClick={() => toggleIn('eo2Bookmarks', s.id)}>
          {marked ? <BookmarkCheck size={18} aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />} {marked ? 'Bookmarked' : 'Bookmark'}
        </button>
        <button className={`btn ${studied ? 'done' : 'ghost'}`} aria-pressed={studied} onClick={() => toggleIn('eo2Studied', s.id)}>
          {studied ? <CheckCircle2 size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />} {studied ? 'Studied' : 'Mark studied'}
        </button>
        <CopyButton text={scriptText(script)} label="Copy introduction, questions and conclusion">Copy whole script</CopyButton>
        <PrintButton label="Print" sheet={() => <SubjectSheet subject={s} api={api} />} />
        <PrintButton label={`Print selected (${selected.length})`} disabled={!selected.length} sheet={() => <SubjectSheet subject={s} api={api} selected={selected} />} />
        <button className="btn ghost" aria-pressed={filtering} disabled={!selected.length} onClick={() => { setOnlyPicked(!filtering); setRevealed(0) }}>
          <Filter size={18} aria-hidden="true" /> {filtering ? 'Show all questions' : `Show only selected (${selected.length})`}
        </button>
      </div>

      <CountdownTimer
        seconds={prefs.eo2TimerSec}
        onSeconds={(eo2TimerSec) => update({ eo2TimerSec })}
        note="Approximate. Tâche 2 lasts about 5:30 in total, including about 2:00 to prepare, which leaves about 3:30 to speak."
      />

      {scripts.length > 1 && (
        <div className="chip-row controls" role="group" aria-label="Script version">
          {scripts.map((v, i) => (
            <button key={v.id} className="chip small" aria-pressed={active === i} onClick={() => { setActive(i); setRevealed(0) }}>
              Script {i + 1} · p. {v.sourcePage}
            </button>
          ))}
        </div>
      )}

      {practice && (
        <div className="study-bar" role="status">
          <span>Ask your own question aloud, then reveal one from the script.</span>
          <span className="study-actions">
            <span className="count">{revealed}/{shownQs.length} revealed</span>
            <button className="link-btn" onClick={() => setRevealed(shownQs.length)}>Reveal all</button>
            <button className="link-btn" onClick={() => setRevealed(0)}>Hide all</button>
          </span>
        </div>
      )}

      <section className="group group-eo script" aria-label="Script">
        <div className="speech">
          <h3 lang="fr">Introduction</h3>
          <div className="arg-row"><span /><p className="arg-fr" lang="fr">{script.introduction.fr}</p><CopyButton text={script.introduction.fr} label="Copy the introduction in French" /></div>
          <Translations ar={script.introduction.ar} showAr={prefs.eo2ShowAr} showEn={prefs.eo2ShowEn} />
        </div>
        <p className="easy-note">
          <Star size={15} aria-hidden="true" fill="currentColor" />
          <strong>{easyCount} easy questions to memorise first</strong>
          <strong lang="ar" dir="rtl">أسئلة سهلة للحفظ</strong>
          <span className="small">Chosen by this site. The PDF lists its questions in another order.</span>
        </p>
        <LevelNote />
        <PickBar label="Script questions" ids={script.questions.map((q) => q.id)} selected={selected} setMany={setMany} sync />
        {filtering && shownQs.length === 0 && <p className="only-note">No question of this script is selected.</p>}
        <ol className="args">
          {shownQs.map((q, j) => {
            // Numbered as in the full list, so a question keeps its number when the others are hidden.
            const i = questions.indexOf(q)
            const hidden = practice && j >= revealed
            return (
              <li className={`arg ${q.easy ? 'is-easy' : ''}`} id={q.id} key={q.id}>
                {q.easy && <span className="badge badge-easy"><Star size={13} aria-hidden="true" fill="currentColor" /> Easy</span>}
                <div className="arg-row">
                  <span className="arg-n" aria-hidden="true">{i + 1}</span>
                  {hidden ? <p className="hidden-q">Question hidden</p> : <p className="arg-fr" lang="fr">{q.fr}</p>}
                  {hidden ? <span /> : (
                    <span className="row-actions">
                      <PickBox checked={selected.includes(q.id)} onChange={() => toggle(q.id)} label={`Select question ${i + 1} for printing`} />
                      <LevelBadge level={q.level} />
                      <CopyButton text={q.fr} label={`Copy question ${i + 1} in French`} />
                    </span>
                  )}
                </div>
                {hidden
                  ? j === revealed && <button className="reveal" onClick={() => setRevealed(j + 1)}><Eye size={16} aria-hidden="true" /> Reveal question {i + 1}</button>
                  : <Translations ar={q.ar} en={q.en} showAr={prefs.eo2ShowAr} showEn={prefs.eo2ShowEn} />}
              </li>
            )
          })}
        </ol>
        <div className="speech">
          <h3 lang="fr">Conclusion</h3>
          <div className="arg-row"><span /><p className="arg-fr" lang="fr">{script.conclusion.fr}</p><CopyButton text={script.conclusion.fr} label="Copy the conclusion in French" /></div>
          <Translations ar={script.conclusion.ar} showAr={prefs.eo2ShowAr} showEn={prefs.eo2ShowEn} />
        </div>
      </section>

      <section className="group group-eo related-qs" aria-labelledby="relq-h">
        <h2 className="group-h" id="relq-h">
          <span>Related pass-partout questions</span>
          <span className="group-sub" lang="fr">{categoryById.get(related)!.fr}</span>
        </h2>
        <PickBar label="Related questions" ids={relQs.map((q) => q.id)} selected={selected} setMany={setMany} />
        {filtering && shownRel.length === 0 && <p className="only-note">No related question is selected.</p>}
        <ol className="args">
          {shownRel.map((q) => { const i = relQs.indexOf(q); return (
            <li className="arg" key={q.id}>
              <div className="arg-row">
                <span className="arg-n" aria-hidden="true">{i + 1}</span>
                <p className="arg-fr" lang="fr">{q.fr}</p>
                <span className="row-actions">
                  <PickBox checked={selected.includes(q.id)} onChange={() => toggle(q.id)} label={`Select related question ${i + 1} for printing`} />
                  <LevelBadge level={q.level} />
                  <CopyButton text={q.fr} label={`Copy related question ${i + 1} in French`} />
                </span>
              </div>
              <Translations ar={q.ar} en={q.en} showAr={prefs.eo2ShowAr} showEn={prefs.eo2ShowEn} />
            </li>
          ) })}
        </ol>
      </section>

      <aside className="related" aria-labelledby="related-h">
        <h2 id="related-h"><MessageCircleQuestion size={18} aria-hidden="true" className="inline-icon" /> Related pass-partout questions</h2>
        <p>All-purpose questions you can reuse here. The link between the two lists was made by this site.</p>
        <a className="btn" href={eoQuestionsHref(related)}><span>Open: <span lang="fr">{categoryById.get(related)!.fr}</span></span> <ArrowRight size={17} aria-hidden="true" /></a>
      </aside>

      {s.review.length > 0 && (
        <section className="review" aria-label="Review notes">
          {s.review.map((r) => <p key={r}><Flag size={15} aria-hidden="true" /> <strong>Source note:</strong> <span>{r}</span></p>)}
        </section>
      )}

      <nav className="pager" aria-label="Subject navigation">
        {prev ? (
          <a className="pager-link" href={eo2Href(prev.id)} rel="prev">
            <ArrowLeft size={18} aria-hidden="true" />
            <span><span className="pager-label">Précédent · {prev.number}</span><span lang="fr" className="pager-title">{prev.title.fr}</span></span>
          </a>
        ) : <span />}
        {next ? (
          <a className="pager-link next" href={eo2Href(next.id)} rel="next">
            <span><span className="pager-label">Suivant · {next.number}</span><span lang="fr" className="pager-title">{next.title.fr}</span></span>
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        ) : <span />}
      </nav>
    </article>
  )
}
