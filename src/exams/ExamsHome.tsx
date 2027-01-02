// The first page of a comprehension section: every test, with how many of its questions also come in
// other tests, how many are new, and what is marked wrong or important in it.
import { useEffect, useMemo } from 'react'
import { ArrowRight, Fingerprint, Repeat, Sparkles, Star, X } from 'lucide-react'
import { examHref } from '../lib'
import type { Exam } from '../types'
import { lastPosition, markKey, useCloudSync, useMarks, type Skill } from './marks'
import { useImportant, useImportantSync } from './important'
import { examName } from './Exams'
import ExamTabs from './ExamTabs'
import { questionGroups } from './answerWords'
import { PdfButton, PrintButton } from '../print'
import AnswerKeySheet from './AnswerKeySheet'

const NAMES: Record<Skill, { title: string; noun: string }> = {
  reading: { title: 'Compréhension écrite', noun: 'Reading' },
  listening: { title: 'Compréhension orale', noun: 'Listening' },
}

/** How many different questions: a question repeated in several tests counts once. */
function uniqueQuestions(exams: Exam[]) {
  const group = questionGroups(exams)
  return new Set(exams.flatMap((e) => e.rows.map((r) => group(`${e.id}-${r.no}`)))).size
}

export default function ExamsHome({ skill, exams }: { skill: Skill; exams: Exam[] }) {
  useCloudSync()
  useImportantSync()
  const { isWrong } = useMarks()
  const { isImportant } = useImportant()
  useEffect(() => {
    document.title = `${NAMES[skill].title} — all tests`
    window.scrollTo(0, 0)
  }, [skill])

  const stats = exams.map((e) => {
    const key = (no: number) => markKey(skill, String(e.id), no)
    const repeated = e.rows.filter((r) => r.dup).length
    return {
      exam: e,
      total: e.rows.length,
      repeated,
      fresh: e.rows.length - repeated,
      wrong: e.rows.filter((r) => isWrong(key(r.no))).length,
      important: e.rows.filter((r) => isImportant(key(r.no))).length,
    }
  })
  const sum = (k: 'total' | 'repeated' | 'fresh' | 'wrong' | 'important') => stats.reduce((n, s) => n + s[k], 0)
  const last = exams[lastPosition(skill)] ?? exams[0]
  const unique = useMemo(() => uniqueQuestions(exams), [exams])

  return (
    <div className="wrap narrow exam exams-home">
      <ExamTabs skill={skill} current="tests" />
      <section className="hero">
        <h1 lang="fr">{NAMES[skill].title}</h1>
        <p className="lead">{NAMES[skill].noun} answers for {exams.length} tests, in French and Arabic. Choose a test to start.</p>
        <a className="btn home-continue" href={examHref(skill, String(last.id))}>
          Continue: <span lang="fr">{examName(last)}</span> <ArrowRight size={18} aria-hidden="true" />
        </a>
      </section>

      <ul className="home-totals" aria-label="All tests">
        <li><strong>{exams.length}</strong> tests</li>
        <li><strong>{sum('total')}</strong> questions</li>
        <li className="is-unique"><Fingerprint size={15} aria-hidden="true" /><strong>{unique}</strong> unique questions</li>
        <li className="is-repeat"><Repeat size={15} aria-hidden="true" /><strong>{sum('repeated')}</strong> in other tests</li>
        <li className="is-new"><Sparkles size={15} aria-hidden="true" /><strong>{sum('fresh')}</strong> new</li>
        <li className="is-wrong"><X size={15} aria-hidden="true" /><strong>{sum('wrong')}</strong> wrong</li>
        <li className="is-important"><Star size={15} aria-hidden="true" /><strong>{sum('important')}</strong> important</li>
      </ul>

      {/* The correct answers of every test, test by test, with their translation. */}
      <div className="words-bar answer-key-bar">
        <PdfButton label="PDF: all correct answers" pdf={`correct-answers-${skill === 'reading' ? 'lecture' : 'ecoute'}`} sheet={() => <AnswerKeySheet skill={skill} exams={exams} />} />
        <PrintButton label="Print" sheet={() => <AnswerKeySheet skill={skill} exams={exams} />} />
      </div>
      <ol className="test-grid" aria-label="Tests">
        {stats.map((s) => (
          <li key={s.exam.id}>
            <a className={`test-card ${s.exam.id === last.id ? 'is-last' : ''}`.trim()} href={examHref(skill, String(s.exam.id))}>
              <strong lang="fr">{examName(s.exam)}</strong>
              <span className="test-split" aria-hidden="true">
                <span className="is-repeat" style={{ width: `${(s.repeated / s.total) * 100}%` }} />
                <span className="is-new" />
              </span>
              <span className="test-nums">
                <span className="is-repeat"><Repeat size={13} aria-hidden="true" /> {s.repeated} in other tests</span>
                <span className="is-new">{s.fresh} new</span>
              </span>
              {(s.wrong > 0 || s.important > 0) && (
                <span className="test-marks">
                  {s.wrong > 0 && <span className="is-wrong"><X size={13} aria-hidden="true" /> {s.wrong} wrong</span>}
                  {s.important > 0 && <span className="is-important"><Star size={13} aria-hidden="true" /> {s.important} important</span>}
                </span>
              )}
            </a>
          </li>
        ))}
      </ol>
    </div>
  )
}
