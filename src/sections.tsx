// The four sections: navigation, footer credit and progress summary.
// Counts come from a tiny file so that the home page does not load the speaking data.
import { MessageCircleQuestion, Mic, PenLine, Users, type LucideIcon } from 'lucide-react'
import counts from './data/eo-counts.json'
import { data, topics, type Prefs, type Route } from './lib'

export type SectionId = 'ecrit' | 'eo-tache2' | 'eo-questions' | 'eo-outils'

const SECTIONS: { id: SectionId; href: string; long: string; short: string; icon: LucideIcon }[] = [
  { id: 'ecrit', href: '#/', long: 'Écrit T3', short: 'Écrit T3', icon: PenLine },
  { id: 'eo-tache2', href: '#/eo-tache2', long: 'Oral T2 — Sujets', short: 'Sujets T2', icon: Users },
  { id: 'eo-questions', href: '#/eo-questions', long: 'Oral T2 — Questions', short: 'Questions', icon: MessageCircleQuestion },
  { id: 'eo-outils', href: '#/eo-outils', long: 'Oral T3 — Outils', short: 'Outils T3', icon: Mic },
]

export function sectionOf(route: Route): SectionId | null {
  if (route.name === 'home' || route.name === 'topic') return 'ecrit'
  if (route.name === 'about' || route.name === 'notfound') return null
  return route.name
}

export function SectionNav({ current }: { current: SectionId | null }) {
  return (
    <nav className="tabs" aria-label="Sections">
      <ul>
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a className="tab" href={s.href} aria-label={s.long} aria-current={current === s.id ? 'page' : undefined}>
              <s.icon size={18} aria-hidden="true" />
              <span className="long" lang="fr">{s.long}</span>
              <span className="short" lang="fr">{s.short}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function SectionsSummary({ prefs }: { prefs: Prefs }) {
  const progress: Record<SectionId, { done: number; total: number; text: string }> = {
    ecrit: { done: prefs.studied.length, total: topics.length, text: 'topics studied' },
    'eo-tache2': { done: prefs.eo2Studied.length, total: counts.subjects, text: 'subjects studied' },
    'eo-questions': { done: prefs.eoqStarred.length, total: counts.questions, text: 'questions starred' },
    'eo-outils': { done: Object.keys(prefs.eoBuilder.picks).length, total: counts.steps, text: 'steps in your draft' },
  }
  return (
    <ul className="sections" aria-label="Progress by section">
      {SECTIONS.map((s) => {
        const p = progress[s.id]
        return (
          <li key={s.id}>
            <a className="section-card" href={s.href}>
              <strong lang="fr"><s.icon size={17} aria-hidden="true" /> {s.long}</strong>
              <span className="progress-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, (p.done / p.total) * 100)}%` }} /></span>
              <span className="progress-text">{p.done} / {p.total} {p.text}</span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}

export function SectionFooter({ section }: { section: SectionId | null }) {
  if (section === 'eo-tache2' || section === 'eo-questions' || section === 'eo-outils') {
    const what = {
      'eo-tache2': <>Speaking subjects and scripts: source PDF provided by the user, <cite>sujets tache 2 EO en categorie</cite>. Short titles and Arabic/English translations were added by this site.</>,
      'eo-questions': <>Questions in French and Arabic: source PDF provided by the user, <cite>questions pass-partout</cite>. English translations were added by this site.</>,
      'eo-outils': <>Sentence templates: source PDF provided by the user, <cite>outil orale</cite>. Arabic translations and Arabic/English explanations were added by this site. POUR/CONTRE arguments in the builder: ideas from <strong>Sara Toumi</strong>.</>,
    }[section]
    return <p>{what} <a href="#/about">All sources</a></p>
  }
  return (
    <p>
      Topics and argument ideas: <strong>Sara Toumi</strong>, <cite>{data.meta.source.work}</cite> ({data.meta.source.handle}).
      French wording is paraphrased; Arabic and English explanations are study aids written for this site.
    </p>
  )
}
