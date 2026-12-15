import { useEffect, useMemo, useState } from 'react'
import { Flag, GraduationCap, Shuffle, Star } from 'lucide-react'
import { Choice, FilterGroup, SearchAndFilters, type ActiveFilter } from '../filters'
import raw from '../data/eo-questions.json'
import { eoQuestionsHref, normalize, searchIndex } from '../lib'
import { CopyButton, LangToggles, SpeakButton, LevelBadge, LevelNote, sourceCredit, Translations, type PrefsApi } from '../shared'
import type { EoQuestion, EoQuestionsData } from '../types'

const data = raw as unknown as EoQuestionsData
const categoryById = new Map(data.categories.map((c) => [c.id, c]))
const index = data.questions.map((q) => {
  const c = categoryById.get(q.category)!
  return { item: q, title: normalize([q.fr, q.ar, q.en].join(' ')), body: normalize([c.fr, c.ar, c.en].join(' ')) }
})
const catDomId = (id: string) => `cat-${id}`
const jumpTo = (id: string) => document.getElementById(catDomId(id))?.scrollIntoView({ block: 'start' })

export default function EoQuestions({ category, api }: { category?: string; api: PrefsApi }) {
  const { prefs, update, toggleIn } = api
  // A category link shows that category alone, highlighted.
  const focus = category ? categoryById.get(category) : undefined
  const [query, setQuery] = useState('')
  const [starredOnly, setStarredOnly] = useState(false)
  const [practice, setPractice] = useState(false)
  const [cardCategory, setCardCategory] = useState(category && categoryById.has(category) ? category : 'all')
  const active: ActiveFilter[] = [
    ...(starredOnly ? [{ key: 'list', label: 'My list', clear: () => setStarredOnly(false) }] : []),
    ...(focus ? [{ key: 'cat', label: focus.fr, clear: () => { window.location.hash = '#/eo-questions' } }] : []),
  ]
  const results = useMemo(() => {
    let list = searchIndex(index, query)
    if (focus) list = list.filter((q) => q.category === focus.id)
    return starredOnly ? list.filter((q) => prefs.eoqStarred.includes(q.id)) : list
  }, [query, starredOnly, prefs.eoqStarred, focus])

  useEffect(() => {
    document.title = 'Oral Tâche 2 : questions pass-partout — TCF Canada'
    if (category && categoryById.has(category)) {
      setCardCategory(category)
      jumpTo(category)
    } else {
      setCardCategory('all')
      window.scrollTo(0, 0)
    }
  }, [category])

  return (
    <div className="wrap narrow">
      <section className="hero">
        <h1 lang="fr">Questions pass-partout</h1>
        <p className="lead">{data.questions.length} all-purpose questions for the Tâche 2 role-play, by theme.</p>
        <p className="eo-note">French and Arabic: {sourceCredit(data.meta.source)}. English translations were added by this site.</p>
        {category && !categoryById.has(category) && <p role="alert">That category does not exist. Here are all the questions.</p>}
      </section>

      <div className="toolbar">
        <SearchAndFilters query={query} setQuery={setQuery} label="Search questions in French, Arabic or English" active={active}>
          <FilterGroup legend="Show" ar="عرض">
            <Choice name="eoq-list" checked={!starredOnly} onChange={() => setStarredOnly(false)} count={data.questions.length}>All questions</Choice>
            <Choice name="eoq-list" checked={starredOnly} onChange={() => setStarredOnly(true)} count={prefs.eoqStarred.length}><Star size={15} aria-hidden="true" /> My list</Choice>
          </FilterGroup>
          <FilterGroup legend="Category" ar="الفئة">
            <Choice name="eoq-cat" lang="fr" checked={!focus} onChange={() => { window.location.hash = '#/eo-questions' }} count={data.questions.length}>Toutes les catégories</Choice>
            {data.categories.map((c) => (
              <Choice key={c.id} name="eoq-cat" lang="fr" checked={c === focus} onChange={() => { window.location.hash = eoQuestionsHref(c.id) }} count={data.questions.filter((q) => q.category === c.id).length}>{c.fr}</Choice>
            ))}
          </FilterGroup>
        </SearchAndFilters>
        <div className="chip-row">
          <button className={`btn ${practice ? '' : 'ghost'}`} aria-pressed={practice} onClick={() => setPractice(!practice)}><GraduationCap size={18} aria-hidden="true" /> Practice</button>
        </div>
        <LangToggles ar={prefs.eoqShowAr} en={prefs.eoqShowEn} label="Show Arabic and English" onChange={({ ar, en }) => update({ eoqShowAr: ar, eoqShowEn: en })} />
        {prefs.eoqShowEn && <p className="site-tag">English: translation added by this site, not part of the PDF.</p>}
        <LevelNote />
      </div>

      {practice && <Flashcards category={cardCategory} setCategory={setCardCategory} showEn={prefs.eoqShowEn} />}

      <p className="result-count" aria-live="polite">
        {results.length} {results.length === 1 ? 'question' : 'questions'}
        {(query || starredOnly) && <button className="link-btn" onClick={() => { setQuery(''); setStarredOnly(false) }}>Reset</button>}
      </p>
      {results.length === 0 && (
        <div className="empty"><p>{starredOnly && !prefs.eoqStarred.length ? 'Your list is empty. Tap the star next to a question to add it.' : 'No question matches.'}</p></div>
      )}

      {data.categories.map((c) => {
        const list = results.filter((q) => q.category === c.id)
        if (!list.length) return null
        return (
          <section key={c.id} id={catDomId(c.id)} className={`group group-eo q-cat ${c === focus ? 'is-focus' : ''}`} aria-labelledby={`${catDomId(c.id)}-h`}>
            <h2 className="group-h" id={`${catDomId(c.id)}-h`}>
              <span lang="fr">{c.fr}</span>
              <span className="group-sub"><span lang="ar" dir="rtl">{c.ar}</span> · {c.en}</span>
            </h2>
            <ol className="args">
              {list.map((q) => {
                const starred = prefs.eoqStarred.includes(q.id)
                return (
                  <li className="arg" id={q.id} key={q.id}>
                    <div className="arg-row">
                      <span className="arg-n" aria-hidden="true">{Number(q.id.slice(-2))}</span>
                      <p className="arg-fr" lang="fr">{q.fr}</p>
                      <span className="row-actions">
                        <LevelBadge level={q.level} />
                        <button className="icon-btn" aria-pressed={starred} aria-label={`Star: ${q.fr}`} title="Add to my list" onClick={() => toggleIn('eoqStarred', q.id)}><Star size={17} aria-hidden="true" /></button>
                        <SpeakButton text={q.fr} label={`Listen: ${q.fr}`} />
                        <CopyButton text={q.fr} label={`Copy: ${q.fr}`} />
                      </span>
                    </div>
                    <Translations ar={q.ar} en={q.en} showAr={prefs.eoqShowAr} showEn={prefs.eoqShowEn} />
                    {q.review?.map((r) => <p className="review small" key={r}><Flag size={13} aria-hidden="true" /> {r}</p>)}
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}

      {focus && <p><a className="btn" href="#/eo-questions">Show all {data.questions.length} questions</a></p>}

      <section className="review" aria-label="Review notes">
        {data.meta.review.map((r) => <p key={r}><Flag size={15} aria-hidden="true" /> <span>{r}</span></p>)}
      </section>
    </div>
  )
}

/* =========================================================== Flashcards */

function pick(pool: EoQuestion[], not?: EoQuestion) {
  const rest = pool.length > 1 ? pool.filter((q) => q !== not) : pool
  return rest[Math.floor(Math.random() * rest.length)]
}

function Flashcards({ category, setCategory, showEn }: { category: string; setCategory: (id: string) => void; showEn: boolean }) {
  const pool = useMemo(() => data.questions.filter((q) => category === 'all' || q.category === category), [category])
  const [card, setCard] = useState(() => pick(pool))
  const [shown, setShown] = useState(false)
  // The category can also change from outside (a direct link), so keep the card inside the pool.
  const current = pool.includes(card) ? card : pool[0]
  return (
    <section className="flash" aria-label="Flashcard practice">
      <div className="controls">
        <select className="field" aria-label="Practice category" value={category} onChange={(e) => {
          const id = e.target.value
          setCategory(id)
          setShown(false)
          setCard(pick(data.questions.filter((q) => id === 'all' || q.category === id)))
        }}>
          <option value="all">Toutes les catégories</option>
          {data.categories.map((c) => <option key={c.id} value={c.id}>{c.fr}</option>)}
        </select>
        <button className="btn" onClick={() => { setCard(pick(pool, current)); setShown(false) }}><Shuffle size={17} aria-hidden="true" /> Random question</button>
      </div>
      <button className="flash-card" aria-expanded={shown} onClick={() => setShown(!shown)}>
        <span className="fr" lang="fr">{current.fr}</span>
        {shown ? (
          <>
            <span lang="ar" dir="rtl">{current.ar}</span>
            {showEn && <span lang="en" dir="ltr">{current.en}</span>}
          </>
        ) : <span className="tap">Tap to reveal the Arabic</span>}
      </button>
    </section>
  )
}
