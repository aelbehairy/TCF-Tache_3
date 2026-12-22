// The eight sections: navigation, footer credit, and the cards of the welcome page with their progress.
// Counts come from a tiny file so that the home page does not load the speaking data.
import { BookOpenCheck, ClipboardCheck, Headphones, MessageCircleQuestion, Mic, PenLine, Presentation, Users, type LucideIcon } from 'lucide-react'
import counts from './data/eo-counts.json'
import examCounts from './data/exam-counts.json'
import { useMarks } from './exams/marks'
import { data, topics, type Prefs, type Route } from './lib'

/** A separate grammar practice site, linked from the header and the welcome page. */
export const GRAMMAR_URL = 'https://francais-production.up.railway.app'
/** French Practice Studio: reading and listening practice, a site of its own. */
export const PRACTICE_URL = 'https://aelbehairy.github.io/tcfceco/'

export type SectionId = 'ecrit' | 'eo-tache2' | 'eo-questions' | 'eo-tache3' | 'eo-outils' | 'exam-lecture' | 'exam-ecoute' | 'exam-prep'

/**
 * `long` names the section, `short` is its tab, `tiny` its tab on a phone; `part` is the TCF test it
 * prepares for, and `en` / `ar` say what is inside, for the welcome page.
 */
export const SECTIONS: { id: SectionId; href: string; long: string; short: string; tiny: string; icon: LucideIcon; part: string; en: string; ar: string }[] = [
  {
    id: 'ecrit', href: '#/ecrit', long: 'Écrit T3', short: 'Écrit T3', tiny: 'Écrit', icon: PenLine, part: 'Expression écrite · Tâche 3',
    en: `${topics.length} opinion topics with POUR and CONTRE arguments in French, explained in Arabic and English, and a practice subject for your 120–180-word article.`,
    ar: `${topics.length} موضوعًا للكتابة مع الحجج المؤيدة والمعارضة بالفرنسية، وشرحها بالعربية والإنجليزية.`,
  },
  {
    id: 'eo-tache2', href: '#/eo-tache2', long: 'Oral T2 — Sujets', short: 'Sujets T2', tiny: 'Sujets', icon: Users, part: 'Expression orale · Tâche 2',
    en: `${counts.subjects} role-play subjects, each with a full script: an introduction, the questions to ask the examiner, and a conclusion. Easy questions are marked, with a timer.`,
    ar: `${counts.subjects} موقفًا للحوار، لكل منها سيناريو كامل: مقدمة، والأسئلة التي تطرحها على الممتحن، وخاتمة.`,
  },
  {
    id: 'eo-questions', href: '#/eo-questions', long: 'Oral T2 — Questions', short: 'Questions', tiny: 'Quest.', icon: MessageCircleQuestion, part: 'Expression orale · Tâche 2',
    en: `${counts.questions} all-purpose questions, by theme, that fit almost any role-play. Star the ones to learn and practise with them hidden.`,
    ar: `${counts.questions} سؤالًا عامًا مرتبة حسب الموضوع، تصلح لأغلب مواقف الحوار.`,
  },
  {
    id: 'eo-tache3', href: '#/eo-tache3', long: 'Oral T3 — Sujets', short: 'Sujets T3', tiny: 'T3', icon: Presentation, part: 'Expression orale · Tâche 3',
    en: `${counts.t3Subjects} B1 opinion subjects with three advantages, three disadvantages and a concrete example, in French and Arabic.`,
    ar: `${counts.t3Subjects} موضوعًا لإبداء الرأي، مع ثلاث مزايا وثلاثة عيوب ومثال تطبيقي.`,
  },
  {
    id: 'eo-outils', href: '#/eo-outils', long: 'Oral T3 — Outils', short: 'Outils T3', tiny: 'Outils', icon: Mic, part: 'Expression orale · Tâche 3',
    en: `${counts.templates} sentence templates in speech order: introduce, give your opinion, nuance, conclude. Then build your own answer from any topic.`,
    ar: `${counts.templates} قالبًا للجمل بترتيب الكلام: المقدمة، الرأي، التوازن، الخاتمة، مع أداة لبناء إجابتك.`,
  },
  {
    id: 'exam-lecture', href: '#/exam-lecture', long: 'Lecture — Compréhension écrite', short: 'Lecture', tiny: 'Lect.', icon: BookOpenCheck, part: 'Compréhension écrite',
    en: 'Answer keys for 47 reading tests, where you mark the answers you got wrong, and a bank of B2–C2 questions with the key words highlighted.',
    ar: 'مفاتيح إجابات 47 اختبار قراءة مع تعليم الأخطاء، وبنك أسئلة B2–C2 مع إبراز الكلمات المفتاحية.',
  },
  {
    id: 'exam-ecoute', href: '#/exam-ecoute', long: 'Écoute — Compréhension orale', short: 'Écoute', tiny: 'Écoute', icon: Headphones, part: 'Compréhension orale',
    en: 'Answer keys for 47 listening tests, where you mark the answers you got wrong, and a bank of B2–C2 questions with transcripts you can listen to.',
    ar: 'مفاتيح إجابات 47 اختبار استماع مع تعليم الأخطاء، وبنك أسئلة B2–C2 مع نصوص يمكنك الاستماع إليها.',
  },
  {
    id: 'exam-prep', href: '#/exam-prep', long: 'Préparation TCF', short: 'Préparation', tiny: 'Prép.', icon: ClipboardCheck, part: 'Grammar, vocabulary and writing',
    en: `A corrected test of ${counts.prepQuestions} questions: grammar, conjugation, questions, vocabulary, error correction and a short letter, explained in Arabic. Hide the answers to test yourself.`,
    ar: `اختبار مصحَّح من ${counts.prepQuestions} سؤالًا: قواعد، تصريف، صياغة أسئلة، مفردات، تصحيح أخطاء ورسالة قصيرة، مع الشرح بالعربية.`,
  },
]

export function sectionOf(route: Route): SectionId | null {
  if (route.name === 'ecrit' || route.name === 'topic') return 'ecrit'
  if (route.name === 'home' || route.name === 'about' || route.name === 'settings' || route.name === 'notfound') return null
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
              <span className="long" lang="fr">{s.short}</span>
              <span className="short" lang="fr">{s.tiny}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function SectionsSummary({ prefs }: { prefs: Prefs }) {
  const { countWrong } = useMarks()
  const progress: Record<SectionId, { done: number; total: number; text: string }> = {
    ecrit: { done: prefs.studied.length, total: topics.length, text: 'topics studied' },
    'eo-tache2': { done: prefs.eo2Studied.length, total: counts.subjects, text: 'subjects studied' },
    'eo-questions': { done: prefs.eoqStarred.length, total: counts.questions, text: 'questions starred' },
    'eo-tache3': { done: prefs.eo3Studied.length, total: counts.t3Subjects, text: 'subjects studied' },
    'eo-outils': { done: Object.keys(prefs.eoBuilder.picks).length, total: counts.steps, text: 'steps in your draft' },
    'exam-lecture': { done: countWrong('reading'), total: examCounts.reading, text: 'marked wrong' },
    'exam-ecoute': { done: countWrong('listening'), total: examCounts.listening, text: 'marked wrong' },
    'exam-prep': { done: prefs.prepKnown.length, total: counts.prepQuestions, text: 'answered right' },
  }
  return (
    <ul className="sections" aria-label="Progress by section">
      {SECTIONS.map((s) => {
        const p = progress[s.id]
        return (
          <li key={s.id}>
            <a className={`section-card sec-${s.id}`} href={s.href}>
              <strong lang="fr"><s.icon size={17} aria-hidden="true" /> {s.long}</strong>
              <span className="section-part" lang="fr">{s.part}</span>
              <span className="section-en">{s.en}</span>
              <span className="section-ar" lang="ar" dir="rtl">{s.ar}</span>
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
  if (section === 'exam-lecture' || section === 'exam-ecoute') {
    return <p>Test answers and Arabic translations: imported from the user’s own study app. Wrong-answer marks are synced online. <a href="#/about">About your data</a></p>
  }
  if (section === 'exam-prep') {
    return <p>Test, corrected answers and Arabic explanations: Word document provided by the user, <cite>TCF Canada Test Corrigé</cite>. <a href="#/about">All sources</a></p>
  }
  if (section === 'eo-tache2' || section === 'eo-questions' || section === 'eo-tache3' || section === 'eo-outils') {
    const what = {
      'eo-tache3': <>Tâche 3 subjects, advantages, disadvantages and examples in French and Arabic: spreadsheet provided by the user, <cite>Sujets Expression Orale B1 FR AR</cite>.</>,
      'eo-tache2': <>Speaking subjects and scripts: source PDF provided by the user, <cite>sujets tache 2 EO en categorie</cite>. Short titles and Arabic/English translations were added by this site.</>,
      'eo-questions': <>Questions in French and Arabic: source PDF provided by the user, <cite>questions pass-partout</cite>. English translations were added by this site.</>,
      'eo-outils': <>Sentence templates: source PDF provided by the user, <cite>outil orale</cite>. Arabic translations and Arabic/English explanations were added by this site. POUR/CONTRE arguments in the builder: ideas from <strong>Sara Toumi</strong>.</>,
    }[section]
    return <p>{what} <a href="#/about">All sources</a></p>
  }
  if (section === null) return <p>Every section credits its own source. <a href="#/about">All sources</a></p>
  return (
    <p>
      Topics and argument ideas: <strong>Sara Toumi</strong>, <cite>{data.meta.source.work}</cite> ({data.meta.source.handle}).
      French wording is paraphrased; Arabic and English explanations are study aids written for this site.
    </p>
  )
}
