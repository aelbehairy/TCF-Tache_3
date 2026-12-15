// Speaking-section part of the Sources page. Loaded on demand because it needs all three data files.
import { ExternalLink } from 'lucide-react'
import rawOutils from '../data/eo-outils.json'
import rawQuestions from '../data/eo-questions.json'
import rawSubjects from '../data/eo-tache2.json'
import rawT3 from '../data/eo-tache3.json'
import { eo2Href } from '../lib'
import { PriorityBadge, sourceCredit } from '../shared'
import type { EoOutilsData, EoQuestionsData, EoTache2Data, EoTache3Data } from '../types'

const t2 = rawSubjects as unknown as EoTache2Data
const qs = rawQuestions as unknown as EoQuestionsData
const ot = rawOutils as unknown as EoOutilsData
const t3 = rawT3 as unknown as EoTache3Data

export default function AboutEo() {
  const count = (type: string) => t2.subjects.filter((s) => s.priority?.type === type).length
  return (
    <>
      <h2>Speaking sections: sources</h2>
      <ul className="plain">
        {[t2, qs, ot].map((d) => <li key={d.meta.source.work}><cite>{d.meta.source.work}</cite> — {sourceCredit(d.meta.source)}. {d.meta.source.note}</li>)}
        <li><cite>{t3.meta.source.work}</cite> — Oral Tâche 3 subjects. {t3.meta.source.note}</li>
        <li><cite>TCF Canada Test Corrigé</cite> — Préparation TCF. Word document provided by the user: an admission test with the corrected answers and explanations in Arabic.</li>
      </ul>

      <h2>Speaking subjects: priority badges</h2>
      <p><PriorityBadge type="reported" /> — {count('reported')} subjects. {t2.meta.evidencePolicy}</p>
      <p><PriorityBadge type="recommended" /> — {count('recommended')} subjects chosen because they are broad and reusable. Each subject page gives the reason. Checked on {t2.meta.evidenceCheckedOn}.</p>
      <ul className="evidence">
        {t2.evidenceSources.map((s) => (
          <li key={s.id}>
            <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label} <ExternalLink size={13} aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span></a>
            <span className="ev-meta">{s.dateKind}: {s.date} · {s.covers}</span>
          </li>
        ))}
      </ul>

      <h2>Notes on the speaking PDFs</h2>
      <ul className="plain">
        {[...t2.meta.review, ...qs.meta.review, ...ot.meta.review].map((r) => <li key={r}>{r}</li>)}
        {t2.subjects.flatMap((s) => s.review.map((r) => <li key={s.id + r}><a href={eo2Href(s.id)} lang="fr">{s.number}. {s.title.fr}</a> — {r}</li>))}
        {qs.questions.flatMap((q) => (q.review ?? []).map((r) => <li key={q.id + r}><span lang="fr">{q.fr}</span> — {r}</li>))}
        {ot.sections.flatMap((s) => s.review.map((r) => <li key={s.id + r}><span lang="fr">{s.fr}</span> — {r}</li>))}
      </ul>
    </>
  )
}
