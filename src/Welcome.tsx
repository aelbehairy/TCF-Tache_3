// The home page: what the TCF Canada is, what each section of this site is for, a study plan, and the
// tools every section shares.
import { ArrowRight, ExternalLink, Filter, GraduationCap, Languages, Printer, Save, Settings, Volume2, type LucideIcon } from 'lucide-react'
import { GRAMMAR_URL, SectionsSummary } from './sections'
import type { Prefs } from './lib'

/** The four tests of the TCF Canada, and the sections of this site that prepare for each. */
const PARTS: { fr: string; ar: string; format: string; sections: [string, string][] }[] = [
  { fr: 'Compréhension orale', ar: 'فهم المسموع', format: '39 questions · 35 min', sections: [['Écoute', '#/exam-ecoute']] },
  { fr: 'Compréhension écrite', ar: 'فهم المقروء', format: '39 questions · 60 min', sections: [['Lecture', '#/exam-lecture']] },
  { fr: 'Expression écrite', ar: 'التعبير الكتابي', format: '3 tâches · 60 min', sections: [['Écrit T3', '#/ecrit'], ['Préparation', '#/exam-prep']] },
  { fr: 'Expression orale', ar: 'التعبير الشفهي', format: '3 tâches · 12 min', sections: [['Sujets T2', '#/eo-tache2'], ['Questions', '#/eo-questions'], ['Sujets T3', '#/eo-tache3'], ['Outils T3', '#/eo-outils']] },
]

const PLAN: { en: string; ar: string; href: string; go: string }[] = [
  { en: 'Check your level with the corrected test, and read the explanation of every mistake.', ar: 'قِس مستواك بالاختبار المصحَّح، واقرأ شرح كل خطأ.', href: '#/exam-prep', go: 'Préparation' },
  { en: 'Do the reading and listening tests, mark your wrong answers, then redo only those.', ar: 'حلّ اختبارات القراءة والاستماع، وعلّم أخطاءك ثم أعد حلّها فقط.', href: '#/exam-lecture', go: 'Lecture' },
  { en: 'Learn the all-purpose questions, then rehearse a Tâche 2 role-play with the timer.', ar: 'احفظ الأسئلة العامة، ثم تدرّب على حوار المهمة الثانية مع المؤقّت.', href: '#/eo-questions', go: 'Questions' },
  { en: 'Pick a Tâche 3 subject and say your opinion aloud with the sentence templates.', ar: 'اختر موضوعًا للمهمة الثالثة وعبّر عن رأيك بصوت عالٍ باستخدام القوالب.', href: '#/eo-tache3', go: 'Sujets T3' },
  { en: 'Write a 120–180-word article on a written topic, using its arguments.', ar: 'اكتب مقالًا من 120 إلى 180 كلمة عن موضوع كتابي مستعينًا بحججه.', href: '#/ecrit', go: 'Écrit T3' },
]

const TOOLS: { icon: LucideIcon; en: string; ar: string }[] = [
  { icon: Volume2, en: 'Listen to any French sentence with the 🔊 button. Choose the speed and voice in Settings.', ar: 'استمع لأي جملة فرنسية بزر 🔊، واختر السرعة والصوت من الإعدادات.' },
  { icon: Languages, en: 'Arabic and English translations, which you can show or hide.', ar: 'ترجمة بالعربية والإنجليزية يمكنك إظهارها أو إخفاؤها.' },
  { icon: Filter, en: 'Search and filter every list: by theme, by level, or what you have not studied yet.', ar: 'ابحث وصفِّ كل قائمة: حسب الموضوع أو المستوى أو ما لم تدرسه بعد.' },
  { icon: GraduationCap, en: 'Practice modes hide the answers until you have tried.', ar: 'وضع التدريب يخفي الإجابات حتى تحاول بنفسك.' },
  { icon: Printer, en: 'Print a topic, the questions you ticked, or a test without its answers.', ar: 'اطبع موضوعًا أو الأسئلة التي اخترتها أو اختبارًا بدون إجابات.' },
  { icon: Save, en: 'Your progress stays on this device; wrong-answer marks also sync between your devices.', ar: 'يُحفظ تقدّمك على هذا الجهاز، وتتزامن علامات الأخطاء بين أجهزتك.' },
]

export default function Welcome({ prefs }: { prefs: Prefs }) {
  return (
    <div className="wrap welcome">
      <section className="hero">
        <h1>Préparez le TCF Canada</h1>
        <p className="title-ar" lang="ar" dir="rtl">استعد لاختبار TCF كندا</p>
        <p className="lead">
          A free study site for the four tests of the TCF Canada: subjects, scripts, arguments, answer keys and a
          corrected test, in French, with Arabic and English help.
        </p>
        <p className="lead" lang="ar" dir="rtl">
          موقع مجاني للتحضير لاختبارات TCF كندا الأربعة: مواضيع، سيناريوهات، حجج، مفاتيح إجابات واختبار مصحَّح، بالفرنسية مع مساعدة بالعربية والإنجليزية.
        </p>
        <div className="welcome-cta">
          <a className="btn" href="#/exam-prep">Check your level <ArrowRight size={18} aria-hidden="true" /></a>
          <button className="btn ghost" onClick={() => document.getElementById('sections-h')?.scrollIntoView({ behavior: 'smooth' })}>See all sections</button>
          <a className="btn ghost" href={GRAMMAR_URL} target="_blank" rel="noopener noreferrer">TCF Grammar <ExternalLink size={16} aria-label="opens a new tab" /></a>
          <a className="btn ghost" href="#/settings"><Settings size={18} aria-hidden="true" /> Settings</a>
        </div>
      </section>

      <section aria-labelledby="exam-h">
        <h2 id="exam-h">The TCF Canada in brief · <span lang="ar" dir="rtl">الاختبار باختصار</span></h2>
        <p className="muted">
          Four tests, each scored separately. Immigration programmes ask for a level (NCLC) in each of them.
        </p>
        <ul className="exam-parts">
          {PARTS.map((p) => (
            <li key={p.fr}>
              <strong lang="fr">{p.fr}</strong>
              <span lang="ar" dir="rtl">{p.ar}</span>
              <span className="exam-format">{p.format}</span>
              <span className="exam-links">Practise in: {p.sections.map(([name, href], i) => <span key={href}>{i > 0 && ', '}<a href={href} lang="fr">{name}</a></span>)}</span>
            </li>
          ))}
        </ul>
        <p className="muted small">Formats as published by France Éducation international; check the official site before your exam.</p>
      </section>

      <section aria-labelledby="sections-h" className="welcome-sections">
        <h2 id="sections-h">Eight sections · <span lang="ar" dir="rtl">الأقسام الثمانية</span></h2>
        <p className="muted">Each one is a tab at the top of every page. Your progress is shown on its card.</p>
        <SectionsSummary prefs={prefs} />
      </section>

      <section aria-labelledby="plan-h">
        <h2 id="plan-h">A study plan · <span lang="ar" dir="rtl">خطة مذاكرة</span></h2>
        <ol className="plan">
          {PLAN.map((s) => (
            <li key={s.href}>
              <span>{s.en} <a href={s.href} lang="fr">{s.go} <ArrowRight size={14} aria-hidden="true" /></a></span>
              <span lang="ar" dir="rtl">{s.ar}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="tools-h">
        <h2 id="tools-h">In every section · <span lang="ar" dir="rtl">في كل قسم</span></h2>
        <ul className="tools">
          {TOOLS.map((t) => (
            <li key={t.en}>
              <t.icon size={20} aria-hidden="true" />
              <span>{t.en}</span>
              <span lang="ar" dir="rtl">{t.ar}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
