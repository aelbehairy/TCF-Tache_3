import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, CheckCircle2, Circle, Eye, EyeOff,
  Dumbbell, ExternalLink, FileText, Flag, GraduationCap, Info, Languages, Mic, Settings, SpellCheck, Star, ThumbsDown, ThumbsUp, Volume2,
} from 'lucide-react'
import type { Argument, Topic } from './types'
import {
  categoryById, data, eoBuilderHref, search, sourceById, topicById, topicHref, topics, usePrefs, useRoute,
  type Prefs,
} from './lib'
import { GRAMMAR_URL, PRACTICE_URL, SectionFooter, SectionNav, sectionOf } from './sections'
import Welcome from './Welcome'
import { CopyButton, LangToggles, SpeakButton, SpeechSettings, LoadBoundary, PriorityBadge, PriorityPanel, priorityRank, type PrefsApi } from './shared'
import { PrintButton, PrintLine } from './print'
import { Choice, FilterGroup, SearchAndFilters, type ActiveFilter } from './filters'
import siteIcon from '../public/favicon.svg?raw'

// Each section below ships in its own chunk together with its JSON.
const EoTache2 = lazy(() => import('./eo/Tache2'))
const EoTache3 = lazy(() => import('./eo/Tache3'))
const EoQuestions = lazy(() => import('./eo/Questions'))
const EoOutils = lazy(() => import('./eo/Outils'))
const Reading = lazy(() => import('./exams/Reading'))
const Listening = lazy(() => import('./exams/Listening'))
const Prep = lazy(() => import('./exams/Prep'))
const AboutEo = lazy(() => import('./eo/AboutEo'))

type ListFilter = 'all' | 'priority' | 'reported' | 'recommended' | 'bookmarked' | 'todo' | 'studied'

/* ================================================================ App */

export default function App() {
  const route = useRoute()
  const api = usePrefs()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>('all')
  const [filter, setFilter] = useState<ListFilter>('all')

  useEffect(() => {
    if (route.name === 'topic') {
      const t = topicById.get(route.id)
      document.title = t ? `${t.number}. ${t.title.fr} — TCF Canada Tâche 3` : 'TCF Canada — Tâche 3'
      window.scrollTo(0, 0)
    } else if (route.name === 'about') {
      document.title = 'Sources & notes — TCF Canada Tâche 3'
      window.scrollTo(0, 0)
    } else if (route.name === 'settings') {
      document.title = 'Settings — TCF Canada Tâche 3'
      window.scrollTo(0, 0)
    } else if (route.name === 'home') {
      document.title = 'TCF Canada — Préparation complète'
      window.scrollTo(0, 0)
    } else if (route.name === 'ecrit' || route.name === 'notfound') {
      document.title = 'TCF Canada — Tâche 3'
    } // the speaking pages set their own title
  }, [route])

  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus() }}>
        Skip to content
      </a>
      <header className="site-header">
        {/* As wide as the page under it: the exam pages are wider than the others. */}
        <div className={`wrap header-inner ${route.name === 'exam-lecture' || route.name === 'exam-ecoute' ? 'is-wide' : ''}`.trim()}>
          <a className="brand" href="#/">
            {/* The site icon itself, so the two never differ. */}
            <span className="brand-mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: siteIcon }} />
            <span>
              <span className="brand-title">TCF Canada</span>
              <span className="brand-sub">Écrit &amp; oral · FR · عربي · EN</span>
            </span>
          </a>
          <SectionNav current={sectionOf(route)} />
          <nav aria-label="About this site">
            <a href={GRAMMAR_URL} className="nav-link" target="_blank" rel="noopener noreferrer" aria-label="TCF Grammar (opens a new tab)" title="TCF Grammar · القواعد"><SpellCheck size={18} aria-hidden="true" /> <span>TCF Grammar</span></a>
            <a href={PRACTICE_URL} className="nav-link" target="_blank" rel="noopener noreferrer" aria-label="French Practice Studio (opens a new tab)" title="French Practice Studio · تدريب"><Dumbbell size={18} aria-hidden="true" /> <span>Practice Studio</span></a>
            <a href="#/settings" className="nav-link" aria-label="Settings" aria-current={route.name === 'settings' ? 'page' : undefined} title="Settings · الإعدادات"><Settings size={18} aria-hidden="true" /></a>
            <a href="#/about" className="nav-link" aria-label="Sources and notes" title="Sources & notes"><Info size={18} aria-hidden="true" /> <span>Sources</span></a>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {route.name === 'home' && <Welcome prefs={api.prefs} />}
        {route.name === 'ecrit' && (
          <Home api={api} query={query} setQuery={setQuery} category={category} setCategory={setCategory} filter={filter} setFilter={setFilter} />
        )}
        {route.name === 'topic' && <TopicPage key={route.id} topic={topicById.get(route.id)!} api={api} />}
        {route.name === 'about' && <About api={api} />}
        {route.name === 'settings' && <SettingsPage />}
        {/^(eo|exam)-/.test(route.name) && (
          <LoadBoundary key={route.name}>
            <Suspense fallback={<p className="wrap loading" role="status">Loading…</p>}>
              {route.name === 'eo-tache2' && <EoTache2 id={route.id} api={api} />}
              {route.name === 'eo-tache3' && <EoTache3 id={route.id} api={api} />}
              {route.name === 'eo-questions' && <EoQuestions category={route.id} api={api} />}
              {route.name === 'eo-outils' && <EoOutils topicId={route.id} api={api} />}
              {route.name === 'exam-lecture' && <Reading id={route.id} q={route.q} />}
              {route.name === 'exam-ecoute' && <Listening id={route.id} q={route.q} />}
              {route.name === 'exam-prep' && <Prep part={route.id} api={api} />}
            </Suspense>
          </LoadBoundary>
        )}
        {route.name === 'notfound' && (
          <div className="wrap narrow empty">
            <h1>Topic not found</h1>
            <p>This link does not match any of the 78 topics.</p>
            <a className="btn" href="#/ecrit"><ArrowLeft size={18} aria-hidden="true" /> All topics</a>
          </div>
        )}
      </main>
      <footer className="site-footer">
        <div className="wrap">
          <SectionFooter section={sectionOf(route)} />
          <p>Unofficial study tool. Not affiliated with France Éducation international or IRCC.</p>
        </div>
      </footer>
    </>
  )
}

/* =========================================================== Settings */

function SettingsPage() {
  return (
    <div className="wrap narrow settings">
      <section className="hero">
        <h1>Settings · <span lang="ar" dir="rtl">الإعدادات</span></h1>
        <p className="lead">Saved on this device only.</p>
      </section>
      <section className="settings-card" aria-labelledby="set-speech-h">
        <h2 id="set-speech-h"><Volume2 size={20} aria-hidden="true" /> Read aloud · <span lang="ar" dir="rtl">القراءة بصوت عالٍ</span></h2>
        <p className="muted small">The speed and voice of every 🔊 button on the site.</p>
        <SpeechSettings />
        <p className="muted small">
          For the most natural voice: on a Mac or iPhone, download a French “Premium” voice (Thomas or Amélie) in
          Settings › Accessibility › Spoken Content, then reload this page. On Windows, use Microsoft Edge.
        </p>
      </section>
    </div>
  )
}

/* =============================================================== Home */

function Home(props: {
  api: PrefsApi
  query: string; setQuery: (s: string) => void
  category: string; setCategory: (s: string) => void
  filter: ListFilter; setFilter: (f: ListFilter) => void
}) {
  const { api, query, setQuery, category, setCategory, filter, setFilter } = props
  const { prefs } = api

  const results = useMemo(() => {
    let list = search(query)
    if (category !== 'all') list = list.filter((t) => t.category === category)
    switch (filter) {
      case 'priority': list = list.filter((t) => t.priority); break
      case 'reported': list = list.filter((t) => t.priority?.type === 'reported'); break
      case 'recommended': list = list.filter((t) => t.priority?.type === 'recommended'); break
      case 'bookmarked': list = list.filter((t) => prefs.bookmarks.includes(t.id)); break
      case 'studied': list = list.filter((t) => prefs.studied.includes(t.id)); break
      case 'todo': list = list.filter((t) => !prefs.studied.includes(t.id)); break
    }
    // Priority topics first, then guide order. While searching, keep best matches first.
    // Copy before sorting: search('') returns the shared topics array.
    return query.trim() ? list : [...list].sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || a.number - b.number)
  }, [query, category, filter, prefs.bookmarks, prefs.studied])

  const studiedCount = prefs.studied.length
  const pct = Math.round((studiedCount / topics.length) * 100)
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of topics) m.set(t.category, (m.get(t.category) ?? 0) + 1)
    return m
  }, [])

  const filters: { id: ListFilter; label: string; icon?: ReactNode; count?: number; sub?: boolean }[] = [
    { id: 'all', label: 'All topics', count: topics.length },
    { id: 'priority', label: 'Priority topics', icon: <Star size={15} aria-hidden="true" />, count: topics.filter((t) => t.priority).length },
    { id: 'reported', label: 'Frequently reported', sub: true, count: topics.filter((t) => t.priority?.type === 'reported').length },
    { id: 'recommended', label: 'Recommended practice', sub: true, count: topics.filter((t) => t.priority?.type === 'recommended').length },
    { id: 'bookmarked', label: 'Bookmarked', icon: <Bookmark size={15} aria-hidden="true" />, count: prefs.bookmarks.length },
    { id: 'todo', label: 'Not studied', count: topics.length - studiedCount },
    { id: 'studied', label: 'Studied', icon: <CheckCircle2 size={15} aria-hidden="true" />, count: studiedCount },
  ]
  const cat = data.categories.find((c) => c.id === category)
  const active: ActiveFilter[] = [
    ...(filter !== 'all' ? [{ key: 'filter', label: filters.find((f) => f.id === filter)!.label, clear: () => setFilter('all') }] : []),
    ...(cat ? [{ key: 'cat', label: cat.fr, clear: () => setCategory('all') }] : []),
  ]

  return (
    <div className="wrap">
      <section className="hero">
        <h1>78 sujets pour la Tâche 3</h1>
        <p className="lead">
          Arguments <strong>POUR</strong> et <strong>CONTRE</strong> in French, with explanations in
          <span lang="ar" dir="rtl"> العربية </span> and English. Based on Sara Toumi’s guide.
        </p>
        <div className="progress" aria-label={`Progress: ${studiedCount} of ${topics.length} topics studied`}>
          <div className="progress-bar"><span style={{ width: `${pct}%` }} /></div>
          <span className="progress-text">{studiedCount} / {topics.length} studied</span>
        </div>
      </section>

      <div className="toolbar">
        <SearchAndFilters query={query} setQuery={setQuery} label="Search topics in French, Arabic or English" active={active}>
          <FilterGroup legend="Show" ar="عرض" note={<a href="#/about">How priority is decided</a>}>
            {filters.map((f) => (
              <Choice key={f.id} name="ecrit-filter" checked={filter === f.id} onChange={() => setFilter(f.id)} count={f.count} sub={f.sub}>{f.icon}{f.label}</Choice>
            ))}
          </FilterGroup>
          <FilterGroup legend="Category" ar="الفئة">
            <Choice name="ecrit-cat" lang="fr" checked={category === 'all'} onChange={() => setCategory('all')} count={topics.length}>Toutes les catégories</Choice>
            {data.categories.map((c) => (
              <Choice key={c.id} name="ecrit-cat" lang="fr" checked={category === c.id} onChange={() => setCategory(c.id)} count={counts.get(c.id)}>{c.fr}</Choice>
            ))}
          </FilterGroup>
        </SearchAndFilters>
      </div>

      <p className="result-count" aria-live="polite">
        {results.length} {results.length === 1 ? 'topic' : 'topics'}
        {(query || category !== 'all' || filter !== 'all') && (
          <button className="link-btn" onClick={() => { setQuery(''); setCategory('all'); setFilter('all') }}>Reset</button>
        )}
      </p>

      {results.length === 0 ? (
        <div className="empty"><p>No topic matches. Try another word, or reset the filters.</p></div>
      ) : (
        <>
          <div className="print-bar">
            <PrintButton
              label={results.length === topics.length ? `Print all ${topics.length} topics` : `Print these topics (${results.length})`}
              sheet={() => results.map((t) => <TopicSheet key={t.id} topic={t} prefs={prefs} />)}
            />
            <LangToggles ar={prefs.showAr} en={prefs.showEn} label="Print with" onChange={({ ar, en }) => api.update({ showAr: ar, showEn: en })} />
          </div>
          <ul className="card-list">
            {results.map((t) => (
              <li key={t.id}><TopicCard topic={t} prefs={prefs} /></li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

function TopicCard({ topic: t, prefs }: { topic: Topic; prefs: Prefs }) {
  const cat = categoryById.get(t.category)!
  const studied = prefs.studied.includes(t.id)
  const marked = prefs.bookmarks.includes(t.id)
  return (
    <a className={`card ${studied ? 'is-studied' : ''}`} href={topicHref(t.id)}>
      <div className="card-top">
        <span className="num">{t.number}</span>
        <span className="cat">{cat.fr}</span>
        <span className="card-icons">
          {marked && <BookmarkCheck size={17} aria-label="Bookmarked" />}
          {studied && <CheckCircle2 size={17} aria-label="Studied" className="ok" />}
        </span>
      </div>
      <h2 lang="fr">{t.title.fr}</h2>
      <p className="card-ar" lang="ar" dir="rtl">{t.title.ar}</p>
      <p className="card-en" lang="en">{t.title.en}</p>
      {t.priority && <PriorityBadge type={t.priority.type} />}
    </a>
  )
}

const groupLabels = (t: Topic) => t.groupLabels ?? {
  pour: { fr: 'POUR', ar: 'مع', en: 'FOR' },
  contre: { fr: 'CONTRE', ar: 'ضد', en: 'AGAINST' },
}

function TopicSheet({ topic: t, prefs }: { topic: Topic; prefs: Prefs }) {
  const shown = { showAr: prefs.showAr, showEn: prefs.showEn }
  const labels = groupLabels(t)
  return (
    <article className="ps-item">
      <p className="ps-cat" lang="fr">{categoryById.get(t.category)!.fr}{t.priority?.type === 'reported' && ' ★'}</p>
      <h2 lang="fr">{t.number}. {t.title.fr}</h2>
      {shown.showAr && <p className="ps-title" lang="ar" dir="rtl">{t.title.ar}</p>}
      {shown.showEn && <p className="ps-title ps-en" lang="en">{t.title.en}</p>}
      <PrintLine {...t.summary} {...shown} />
      <div className="ps-columns">
        {(['pour', 'contre'] as const).map((kind) => (
          <section key={kind}>
            <h3 lang="fr">{labels[kind].fr}</h3>
            <ol>{t[kind].map((a) => <li key={a.id}><PrintLine fr={a.fr} ar={a.ar} en={a.en} {...shown} /></li>)}</ol>
          </section>
        ))}
      </div>
    </article>
  )
}

/* ========================================================== Topic page */

function TopicPage({ topic: t, api }: { topic: Topic; api: PrefsApi }) {
  const { prefs, update, toggleIn } = api
  const cat = categoryById.get(t.category)!
  const idx = topics.indexOf(t)
  const prev = topics[idx - 1]
  const next = topics[idx + 1]
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  const allIds = useMemo(() => [...t.pour, ...t.contre].map((a) => a.id), [t])
  const anyLang = prefs.showAr || prefs.showEn
  const studied = prefs.studied.includes(t.id)
  const marked = prefs.bookmarks.includes(t.id)
  const labels = groupLabels(t)

  const toggleReveal = (id: string) =>
    setRevealed((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  // Keyboard: ← / → for previous / next topic (ignored while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.altKey || e.ctrlKey || e.metaKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return
      if (e.key === 'ArrowLeft' && prev) window.location.hash = topicHref(prev.id)
      if (e.key === 'ArrowRight' && next) window.location.hash = topicHref(next.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prev, next])

  return (
    <article className="wrap narrow topic">
      <a className="back" href="#/ecrit"><ArrowLeft size={18} aria-hidden="true" /> Tous les sujets</a>

      <div className="topic-meta">
        <span className="num big">{t.number}</span>
        <span className="cat">{cat.fr} · <span lang="ar" dir="rtl">{cat.ar}</span> · {cat.en}</span>
      </div>
      <div className="title-row"><h1 lang="fr">{t.title.fr}</h1><SpeakButton text={t.title.fr} label="Listen to the title" /></div>
      <p className="title-ar" lang="ar" dir="rtl">{t.title.ar}</p>
      <p className="title-en">{t.title.en}</p>

      <p className="page-ref">
        <FileText size={15} aria-hidden="true" className="inline-icon" />{' '}
        Guide de Sara Toumi : p. {t.sourcePage} (table des matières)
        {t.bodyPage !== t.sourcePage && <> · le sujet commence p. {t.bodyPage}</>}
      </p>

      {t.priority && <PriorityPanel priority={t.priority} sources={sourceById} checkedOn={data.meta.evidenceCheckedOn} noun="topic" />}

      <section className="summary" aria-label="About this topic">
        <div className="title-row"><p lang="fr">{t.summary.fr}</p><SpeakButton text={t.summary.fr} label="Listen to the summary" /></div>
        {prefs.showAr && <p lang="ar" dir="rtl" className="ar">{t.summary.ar}</p>}
        {prefs.showEn && <p lang="en" className="en">{t.summary.en}</p>}
      </section>

      <div className="controls" role="group" aria-label="Study controls">
        <div className="seg" role="radiogroup" aria-label="Show explanations in">
          <Languages size={18} aria-hidden="true" className="seg-icon" />
          {([
            ['FR', false, false],
            ['العربية', true, false],
            ['English', false, true],
            ['AR + EN', true, true],
          ] as const).map(([label, ar, en]) => (
            <button
              key={label}
              role="radio"
              aria-checked={prefs.showAr === ar && prefs.showEn === en}
              onClick={() => update({ showAr: ar, showEn: en })}
              lang={label === 'العربية' ? 'ar' : undefined}
              title={label === 'FR' ? 'French only' : undefined}
            >{label}</button>
          ))}
        </div>
        <button className="btn ghost" aria-pressed={prefs.studyMode} onClick={() => { update({ studyMode: !prefs.studyMode }); setRevealed(new Set()) }}>
          <GraduationCap size={18} aria-hidden="true" /> Study mode
        </button>
        <button className="btn ghost" aria-pressed={marked} onClick={() => toggleIn('bookmarks', t.id)}>
          {marked ? <BookmarkCheck size={18} aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />} {marked ? 'Bookmarked' : 'Bookmark'}
        </button>
        <button className={`btn ${studied ? 'done' : 'ghost'}`} aria-pressed={studied} onClick={() => toggleIn('studied', t.id)}>
          {studied ? <CheckCircle2 size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />} {studied ? 'Studied' : 'Mark studied'}
        </button>
        <a className="btn ghost" href={eoBuilderHref(t.id)}><Mic size={18} aria-hidden="true" /> Practise this topic orally</a>
        <PrintButton label="Print" sheet={() => <TopicSheet topic={t} prefs={prefs} />} />
      </div>

      {prefs.studyMode && (
        <div className="study-bar" role="status">
          {anyLang ? (
            <>
              <span>Read each French argument, explain it to yourself, then reveal.</span>
              <span className="study-actions">
                <span className="count">{revealed.size}/{allIds.length} revealed</span>
                <button className="link-btn" onClick={() => setRevealed(new Set(allIds))}>Reveal all</button>
                <button className="link-btn" onClick={() => setRevealed(new Set())}>Hide all</button>
              </span>
            </>
          ) : (
            <span>Choose Arabic, English or both above to study the explanations one argument at a time.</span>
          )}
        </div>
      )}

      <div className="columns">
        <ArgGroup kind="pour" label={labels.pour} args={t.pour} prefs={prefs} revealed={revealed} onReveal={toggleReveal} />
        <ArgGroup kind="contre" label={labels.contre} args={t.contre} prefs={prefs} revealed={revealed} onReveal={toggleReveal} />
      </div>

      <section className="practice" aria-labelledby="practice-h">
        <h2 id="practice-h"><span className="tag">Practice material</span> Sujet d’entraînement</h2>
        <p lang="fr">
          Sur un site Internet, vous avez lu deux opinions sur le thème « {t.title.fr} ». Rédigez un article de
          120 à 180 mots : présentez d’abord les deux points de vue avec vos propres mots (40–60 mots), puis donnez
          votre avis argumenté (80–120 mots).
        </p>
        <p className="muted small">Written for this site to help you practise; it is not from Sara Toumi’s guide and not an official exam subject.</p>
      </section>

      {(t.review?.length || t.notes?.length) ? (
        <section className="review" aria-label="Review notes">
          {t.review?.map((r, i) => (
            <p key={`r${i}`}><Flag size={15} aria-hidden="true" /> <strong>Source note:</strong> <span lang="fr">{r}</span></p>
          ))}
          {t.notes?.map((r, i) => (
            <p key={`n${i}`}><Info size={15} aria-hidden="true" /> <strong>Note:</strong> <span lang="fr">{r}</span></p>
          ))}
        </section>
      ) : null}

      <nav className="pager" aria-label="Topic navigation">
        {prev ? (
          <a className="pager-link" href={topicHref(prev.id)} rel="prev">
            <ArrowLeft size={18} aria-hidden="true" />
            <span><span className="pager-label">Précédent · {prev.number}</span><span lang="fr" className="pager-title">{prev.title.fr}</span></span>
          </a>
        ) : <span />}
        {next ? (
          <a className="pager-link next" href={topicHref(next.id)} rel="next">
            <span><span className="pager-label">Suivant · {next.number}</span><span lang="fr" className="pager-title">{next.title.fr}</span></span>
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        ) : <span />}
      </nav>
      <p className="muted small center">Tip: use the ← and → keys to move between topics.</p>
    </article>
  )
}

function ArgGroup(props: {
  kind: 'pour' | 'contre'
  label: { fr: string; ar: string; en: string }
  args: Argument[]
  prefs: Prefs
  revealed: Set<string>
  onReveal: (id: string) => void
}) {
  const { kind, label, args, prefs, revealed, onReveal } = props
  const Icon = kind === 'pour' ? ThumbsUp : ThumbsDown
  const headingId = `h-${kind}`
  return (
    <section className={`group group-${kind}`} aria-labelledby={headingId}>
      <h2 id={headingId} className="group-h">
        <Icon size={20} aria-hidden="true" />
        <span lang="fr">{label.fr}</span>
        <span className="group-sub"><span lang="ar" dir="rtl">{label.ar}</span> · {label.en}</span>
      </h2>
      <ol className="args">
        {args.map((a, i) => (
          <ArgItem key={a.id} arg={a} n={i + 1} prefs={prefs} shown={!prefs.studyMode || revealed.has(a.id)} onReveal={() => onReveal(a.id)} />
        ))}
      </ol>
    </section>
  )
}

function ArgItem({ arg, n, prefs, shown, onReveal }: { arg: Argument; n: number; prefs: Prefs; shown: boolean; onReveal: () => void }) {
  const anyLang = prefs.showAr || prefs.showEn
  const explId = `${arg.id}-expl`

  return (
    <li className="arg" id={arg.id}>
      <div className="arg-row">
        <span className="arg-n" aria-hidden="true">{n}</span>
        <p className="arg-fr" lang="fr">{arg.fr}</p>
        <span className="line-tools">
          <SpeakButton text={arg.fr} label={`Listen to argument ${n}`} />
          <CopyButton text={arg.fr} label={`Copy argument ${n} in French`} />
        </span>
      </div>
      {anyLang && (
        prefs.studyMode && !shown ? (
          <button className="reveal" onClick={onReveal} aria-expanded="false" aria-controls={explId}>
            <Eye size={16} aria-hidden="true" /> Reveal explanation
          </button>
        ) : (
          <div className="expl" id={explId}>
            {prefs.showAr && <p lang="ar" dir="rtl" className="ar">{arg.ar}</p>}
            {prefs.showEn && <p lang="en" className="en">{arg.en}</p>}
            {prefs.studyMode && (
              <button className="reveal subtle" onClick={onReveal} aria-expanded="true" aria-controls={explId}>
                <EyeOff size={15} aria-hidden="true" /> Hide
              </button>
            )}
          </div>
        )
      )}
    </li>
  )
}

/* ================================================================ About */

function About({ api }: { api: PrefsApi }) {
  const reported = topics.filter((t) => t.priority?.type === 'reported')
  const recommended = topics.filter((t) => t.priority?.type === 'recommended')
  const reviewed = topics.filter((t) => t.review?.length)
  const pageDiffs = topics.filter((t) => t.sourcePage !== t.bodyPage).length
  const [confirmReset, setConfirmReset] = useState(false)
  return (
    <div className="wrap narrow about">
      <a className="back" href="#/"><ArrowLeft size={18} aria-hidden="true" /> Home</a>
      <h1>Sources & notes</h1>

      <h2>Source guide</h2>
      <p>
        All 78 topics, their categories and the ideas behind each argument come from <strong>Sara Toumi</strong>,
        <cite> {data.meta.source.work}</cite> ({data.meta.source.handle}). The French arguments on this site are
        reworded as full sentences for practice; the Arabic and English explanations were written for this site.
      </p>
      <p>{data.meta.source.note}</p>

      <h2>Priority badges</h2>
      <p><PriorityBadge type="reported" /> — {reported.length} topics. {data.meta.evidencePolicy}</p>
      <p><PriorityBadge type="recommended" /> — {recommended.length} topics chosen because they are broad and reusable,
        or because only one website reports them. Each topic page gives the reason.</p>
      <h3>Evidence sources</h3>
      <ul className="evidence">
        {data.evidenceSources.map((s) => (
          <li key={s.id}>
            <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label} <ExternalLink size={13} aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span></a>
            <span className="ev-meta">{s.dateKind}: {s.date} · {s.covers}</span>
          </li>
        ))}
      </ul>

      <h2>Notes on the scanned PDF</h2>
      <ul className="plain">
        <li>The PDF is a copy-protected scan (images only), so the text was read with OCR and checked against the page images.</li>
        <li>Page numbers: the table of contents and the actual pages drift apart ({pageDiffs} of 78 topics start 1–5 pages later than the contents says). Each topic shows both.</li>
        {reviewed.map((t) => t.review!.map((r, i) => (
          <li key={`${t.id}-${i}`}><a href={topicHref(t.id)}>{t.number}. {t.title.fr}</a> — <span lang="fr">{r}</span></li>
        )))}
      </ul>

      <LoadBoundary>
        <Suspense fallback={<p className="muted" role="status">Loading the speaking sources…</p>}><AboutEo /></Suspense>
      </LoadBoundary>

      <h2>Your data</h2>
      <p>Bookmarks, stars, progress, drafts and language choices for the writing and speaking sections are saved only in this browser (localStorage) and are not sent anywhere.</p>
      <p>The questions ticked for printing on the speaking subjects are saved in this browser and, while the subjects are open, synced with the same online database as the marks below, so they appear on every device. Everyone who uses this site shares the same ticks.</p>
      <p>The wrong-answer marks of the two Compréhension tabs are also saved in this browser. While one of those tabs is open, they are synced with one shared online database (Firebase), so everyone who uses this site shares the same marks. The reset button below does not erase them.</p>
      {confirmReset ? (
        <p>
          <button className="btn danger" onClick={() => { api.reset(); setConfirmReset(false) }}>Yes, erase my progress</button>{' '}
          <button className="btn ghost" onClick={() => setConfirmReset(false)}>Cancel</button>
        </p>
      ) : (
        <button className="btn ghost" onClick={() => setConfirmReset(true)}>Reset progress & bookmarks (writing and speaking)</button>
      )}
    </div>
  )
}
