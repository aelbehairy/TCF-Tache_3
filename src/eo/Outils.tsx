import { useEffect } from 'react'
import { Check, Flag, Hammer, Plus, Trash2 } from 'lucide-react'
import raw from '../data/eo-outils.json'
import { data as t3, topicById, topicHref, topics, type BuilderDraft } from '../lib'
import { CopyButton, CountdownTimer, SpeakButton, LangToggles, sourceCredit, Translations, type PrefsApi } from '../shared'
import type { EoOutilsData, Topic } from '../types'

const data = raw as unknown as EoOutilsData
const { sections } = data
/** Sections where a POUR/CONTRE argument can be slotted in. */
const SLOTS = [
  { id: 'premier-argument', label: '1er argument' },
  { id: 'deuxieme-argument', label: '2e argument' },
  { id: 'nuancer', label: 'Nuancer' },
]
const EMPTY: BuilderDraft = { topic: null, picks: {}, args: {} }
const scrollToId = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start' })

export default function EoOutils({ topicId, api }: { topicId?: string; api: PrefsApi }) {
  const { prefs, update } = api
  const draft = prefs.eoBuilder
  const linked = topicId ? topicById.get(topicId) ?? topics.find((t) => String(t.number) === topicId) : undefined

  useEffect(() => {
    document.title = 'Oral Tâche 3 : outils — TCF Canada'
    if (linked) scrollToId('builder')
    else window.scrollTo(0, 0)
  }, [linked])

  // A "Practise this topic orally" link selects the topic and keeps the chosen templates.
  useEffect(() => {
    if (linked && draft.topic !== linked.id) update({ eoBuilder: { ...draft, topic: linked.id, args: {} } })
    // Only when the link changes: afterwards the topic can be changed in the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked])

  const pickTemplate = (section: string, template: string) => {
    const picks = { ...draft.picks }
    if (!template || picks[section] === template) delete picks[section]
    else picks[section] = template
    update({ eoBuilder: { ...draft, picks } })
  }

  return (
    <div className="wrap narrow">
      <section className="hero">
        <h1 lang="fr">Oral Tâche 3 : outils</h1>
        <p className="lead">Sentence templates for giving your opinion aloud, in speech order.</p>
        <p className="eo-note">
          French templates: {sourceCredit(data.meta.source)}. The Arabic translations, and the Arabic and English notes on when to use each template, were added by this site.
        </p>
        {topicId && !linked && <p role="alert">That topic does not exist. You can choose one below.</p>}
      </section>

      <ol className="steps" aria-label="Speech steps">
        {sections.map((s, i) => (
          <li key={s.id}><button className="chip small" onClick={() => scrollToId(`sec-${s.id}`)}>{i + 1}. <span lang="fr">{shortTitle(s.fr)}</span>{draft.picks[s.id] && <Check size={14} aria-label="chosen" />}</button></li>
        ))}
        <li><button className="chip small" onClick={() => scrollToId('builder')}><Hammer size={14} aria-hidden="true" /> Build my answer</button></li>
      </ol>

      <CountdownTimer seconds={prefs.eotTimerSec} onSeconds={(eotTimerSec) => update({ eotTimerSec })} note="Approximate. Tâche 3 lasts about 4:30, without preparation time." />
      <LangToggles ar={prefs.eotShowAr} en={prefs.eotShowEn} label="Show translations and explanations" onChange={({ ar, en }) => update({ eotShowAr: ar, eotShowEn: en })} />
      {(prefs.eotShowAr || prefs.eotShowEn) && <p className="site-tag">Study aid added by this site, not part of the PDF.</p>}

      {sections.map((s, i) => (
        <section key={s.id} id={`sec-${s.id}`} className="group group-eo q-cat" aria-labelledby={`sec-${s.id}-h`}>
          <h2 className="group-h" id={`sec-${s.id}-h`}>
            <span lang="fr">{i + 1}. {s.fr}</span>
            <span className="group-sub"><span lang="ar" dir="rtl">{s.ar}</span> · {s.en}</span>
          </h2>
          <div className="speech muted">
            <p lang="fr">{s.hint}</p>
            {prefs.eotShowAr && <p lang="ar" dir="rtl" className="ar">{s.hintAr}</p>}
          </div>
          {s.review.length > 0 && (
            <div className="speech review">
              {s.review.map((r) => <p key={r}><Flag size={14} aria-hidden="true" /> <strong>Source note:</strong> <span>{r}</span></p>)}
            </div>
          )}
          <ol className="args">
            {s.templates.map((t, j) => {
              const chosen = draft.picks[s.id] === t.id
              return (
                <li className="arg" id={t.id} key={t.id}>
                  <div className="arg-row">
                    <span className="arg-n" aria-hidden="true">{j + 1}</span>
                    <p className="arg-fr" lang="fr">{t.fr}</p>
                    <span className="row-actions">
                      <button className="icon-btn" aria-pressed={chosen} aria-label={`Use in my answer: ${t.fr}`} title="Use in my answer" onClick={() => pickTemplate(s.id, t.id)}>
                        {chosen ? <Check size={17} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
                      </button>
                      <SpeakButton text={t.fr} label={`Listen: ${t.fr}`} />
                      <CopyButton text={t.fr} label={`Copy: ${t.fr}`} />
                    </span>
                  </div>
                  <Translations ar={t.translation.ar} arNote={t.ar} en={t.en} showAr={prefs.eotShowAr} showEn={prefs.eotShowEn} />
                </li>
              )
            })}
          </ol>
        </section>
      ))}

      <Builder draft={draft} setDraft={(eoBuilder) => update({ eoBuilder })} pickTemplate={pickTemplate} />

      <section className="review" aria-label="Review notes">
        {data.meta.review.map((r) => <p key={r}><Flag size={15} aria-hidden="true" /> <span>{r}</span></p>)}
      </section>
    </div>
  )
}

const shortTitle = (fr: string) => fr.replace(' – ORAL', '').replace(' DU SUJET', '').replace('DONNER ', '').toLowerCase().replace(/^./, (c) => c.toUpperCase())

/* ============================================================== Builder */

function Builder({ draft, setDraft, pickTemplate }: {
  draft: BuilderDraft
  setDraft: (d: BuilderDraft) => void
  pickTemplate: (section: string, template: string) => void
}) {
  const topic = draft.topic ? topicById.get(draft.topic) : undefined
  const argById = new Map(topic ? [...topic.pour, ...topic.contre].map((a) => [a.id, a]) : [])
  const argsOf = (section: string) => (draft.args[section] ?? []).flatMap((id) => argById.get(id) ?? [])
  const toggleArg = (section: string, id: string) => {
    const list = draft.args[section] ?? []
    setDraft({ ...draft, args: { ...draft.args, [section]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] } })
  }
  const steps = sections.map((s) => ({ section: s, template: s.templates.find((t) => t.id === draft.picks[s.id]), args: argsOf(s.id) }))
  const filled = steps.filter((x) => x.template || x.args.length)
  const text = [
    ...(topic ? [`Sujet : ${topic.title.fr}`] : []),
    ...filled.map((x) => [x.section.fr, ...(x.template ? [x.template.fr] : []), ...x.args.map((a) => `– ${a.fr}`)].join('\n')),
  ].join('\n\n')
  // What is read aloud: the sentences only, without the step headings.
  const spoken = [...(topic ? [topic.title.fr] : []), ...filled.flatMap((x) => [...(x.template ? [x.template.fr] : []), ...x.args.map((a) => a.fr)])].join('\n')

  return (
    <section className="builder" id="builder" aria-labelledby="builder-h">
      <h2 id="builder-h"><Hammer size={19} aria-hidden="true" className="inline-icon" /> Build my answer</h2>
      <p className="muted small">Choose a template per step, then slot in arguments from one of the {topics.length} written Tâche 3 topics.</p>
      <label>Tâche 3 topic
        <select className="field" value={topic?.id ?? ''} onChange={(e) => setDraft({ ...draft, topic: e.target.value || null, args: {} })}>
          <option value="">No topic</option>
          {t3.categories.map((c) => (
            <optgroup key={c.id} label={c.fr}>
              {topics.filter((t) => t.category === c.id).map((t) => <option key={t.id} value={t.id}>{t.number}. {t.title.fr}</option>)}
            </optgroup>
          ))}
        </select>
      </label>

      <div className="builder-grid">
        <div>
          {steps.map(({ section: s, template, args }, i) => (
            <div className="builder-step" key={s.id}>
              <label><span lang="fr">{i + 1}. {shortTitle(s.fr)}</span>
                <select className="field" lang="fr" value={template?.id ?? ''} onChange={(e) => pickTemplate(s.id, e.target.value)}>
                  <option value="">—</option>
                  {s.templates.map((t) => <option key={t.id} value={t.id}>{t.fr}</option>)}
                </select>
              </label>
              {args.length > 0 && <ul lang="fr">{args.map((a) => <li key={a.id}>{a.fr}</li>)}</ul>}
            </div>
          ))}
        </div>
        <div className="builder-args">
          {topic ? <TopicArgs topic={topic} draft={draft} onToggle={toggleArg} /> : <p className="muted">Choose a topic to see its POUR and CONTRE arguments here.</p>}
        </div>
      </div>

      <div className="outline" aria-live="polite">
        {filled.length === 0 ? <p className="muted">Your outline will appear here.</p> : (
          <>
            {topic && <p lang="fr"><strong>Sujet : {topic.title.fr}</strong></p>}
            {filled.map((x) => (
              <div key={x.section.id}>
                <h4 lang="fr">{x.section.fr}</h4>
                {x.template && <p lang="fr">{x.template.fr}</p>}
                {x.args.map((a) => <p key={a.id} lang="fr">– {a.fr}</p>)}
              </div>
            ))}
            <div className="controls">
              <SpeakButton text={spoken} label="Listen to my answer">Listen to my answer</SpeakButton>
              <CopyButton text={text} label="Copy the whole outline">Copy my answer</CopyButton>
              <button className="btn ghost" onClick={() => setDraft(EMPTY)}><Trash2 size={17} aria-hidden="true" /> Clear</button>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

function TopicArgs({ topic, draft, onToggle }: { topic: Topic; draft: BuilderDraft; onToggle: (section: string, id: string) => void }) {
  const labels = topic.groupLabels ?? { pour: { fr: 'POUR' }, contre: { fr: 'CONTRE' } }
  return (
    <>
      <p className="small muted">Argument ideas: Sara Toumi. <a href={topicHref(topic.id)}>Open the written topic</a></p>
      {(['pour', 'contre'] as const).map((side) => (
        <div key={side}>
          <h3 lang="fr">{labels[side].fr}</h3>
          <ul>
            {topic[side].map((a) => (
              <li key={a.id}>
                <p lang="fr">{a.fr}</p>
                <div className="chip-row" role="group" aria-label="Add to">
                  {SLOTS.map((s) => (
                    <button key={s.id} className="chip small" lang="fr" aria-pressed={(draft.args[s.id] ?? []).includes(a.id)} onClick={() => onToggle(s.id, a.id)}>{s.label}</button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  )
}
