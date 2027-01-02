// Every test at once: one row a test, one cell a question, each linked to its question. A cell says
// whether the question was answered right or wrong in exam mode, or ticked wrong; a row gives the score.
import { useEffect, useMemo, useState } from 'react'
import { Check, RotateCcw, X } from 'lucide-react'
import { examHref } from '../lib'
import type { Exam } from '../types'
import { markKey, useCloudSync, useMarks, type Skill } from './marks'
import { bandOf, LEVELS, nclcOf, pointsOf, readPicks } from './examScore'
import ExamTabs from './ExamTabs'
import { examName } from './Exams'

const TITLE: Record<Skill, string> = { reading: 'Compréhension écrite', listening: 'Compréhension orale' }
const NOS = Array.from({ length: 39 }, (_, i) => i + 1)
type Show = 'all' | 'taken' | 'mistakes'
type Cell = { no: number; state: 'right' | 'wrong' | 'shown' | 'none' | 'missing'; marked: boolean }

export default function ResultsPage({ skill, exams }: { skill: Skill; exams: Exam[] }) {
  const { isWrong } = useMarks()
  // The ticks of every device, as on the tests.
  useCloudSync()
  const [picks] = useState(() => readPicks(skill))
  const [show, setShow] = useState<Show>('all')
  useEffect(() => {
    document.title = `Results — ${TITLE[skill]}`
    window.scrollTo(0, 0)
  }, [skill])

  const rows = useMemo(() => exams.map((e) => {
    const cells: Cell[] = NOS.map((no) => {
      const r = e.rows.find((x) => x.no === no)
      const marked = isWrong(markKey(skill, String(e.id), no))
      if (!r) return { no, state: 'missing', marked: false }
      const pick = picks[`${e.id}-${no}`]
      const state = pick === undefined ? 'none' : pick < 0 ? 'shown' : 'ABCD'[pick] === r.letter ? 'right' : 'wrong'
      return { no, state, marked }
    })
    const mistakes = cells.filter((c) => c.state === 'wrong' || c.marked)
    // Answered in exam mode: the choices made. Otherwise, with ticks only (the test done before, its mistakes
    // ticked): every question not ticked counts as correct, an estimate.
    const picked = cells.filter((c) => c.state === 'right' || c.state === 'wrong')
    const estimate = picked.length === 0 && mistakes.length > 0
    const counted = estimate ? cells.filter((c) => c.state !== 'missing') : picked
    const right = estimate ? counted.filter((c) => !c.marked) : cells.filter((c) => c.state === 'right')
    const points = right.reduce((s, c) => s + pointsOf(c.no), 0)
    return { e, cells, answered: counted.length, right: right.length, mistakes, points, estimate }
  }), [exams, picks, isWrong, skill])

  // Tests with a result: answered in exam mode, or with ticks.
  const taken = rows.filter((r) => r.answered > 0)
  const shown = show === 'taken' ? taken : show === 'mistakes' ? rows.filter((r) => r.mistakes.length > 0) : rows
  const totalMistakes = rows.reduce((s, r) => s + r.mistakes.length, 0)
  const answered = taken.reduce((s, r) => s + r.answered, 0)
  const right = taken.reduce((s, r) => s + r.right, 0)
  const best = taken.length ? Math.max(...taken.map((r) => r.points)) : 0
  const mean = taken.length ? Math.round(taken.reduce((s, r) => s + r.points, 0) / taken.length) : 0
  const link = (e: Exam, no?: number) => `${examHref(skill, String(e.id))}${no ? `/${no}` : ''}`

  return (
    <div className="wrap exam results-page">
      <ExamTabs skill={skill} current="results" />
      <section className="hero">
        <h1 lang="fr">{TITLE[skill]} : results</h1>
        <p className="lead">
          Every test, question by question: answered right or wrong in exam mode, or ticked wrong. Each cell opens its question.
        </p>
        <p className="lead" lang="ar" dir="rtl">كل الاختبارات سؤالًا سؤالًا: الإجابات الصحيحة والخاطئة في وضع الامتحان، والأسئلة المعلَّمة خطأ. كل خانة تفتح سؤالها.</p>
      </section>

      <div className="result-stats results-sum" aria-label="All tests">
        <p><strong>{taken.length} / {exams.length}</strong><span>tests with results</span></p>
        <p><strong>{right} / {answered}</strong><span>correct</span></p>
        <p><strong>{answered ? Math.round((right / answered) * 100) : 0}%</strong><span>score</span></p>
        <p><strong>{mean}</strong><span>mean points</span></p>
        <p><strong>{best}</strong><span>best points</span></p>
        <p><strong>{totalMistakes}</strong><span>mistakes</span></p>
      </div>

      <div className="chip-row results-show" role="group" aria-label="Show">
        {([['all', 'All tests', rows.length], ['taken', 'With results', taken.length], ['mistakes', 'Mistakes only', rows.filter((r) => r.mistakes.length).length]] as const).map(([k, label, n]) => (
          <button key={k} className="chip" aria-pressed={show === k} onClick={() => setShow(k)}>{label} ({n})</button>
        ))}
      </div>
      {show === 'mistakes' && totalMistakes > 0 && (
        <p className="results-retry">
          <a className="btn" href={examHref(skill, 'mistakes')}><RotateCcw size={16} aria-hidden="true" /> Try these mistakes again <span lang="ar" dir="rtl">أعد المحاولة</span></a>
          <span className="small muted">As in the exam, only the mistakes; the mistakes themselves are kept.</span>
        </p>
      )}
      <p className="results-legend small">
        <span className="rc is-right"><Check size={12} aria-hidden="true" /></span> correct
        <span className="rc is-wrong"><X size={12} aria-hidden="true" /></span> wrong
        <span className="rc is-none has-mark" /> ticked wrong
        <span className="rc is-shown">?</span> answer shown
        <span className="rc is-none" /> not answered
      </p>

      {shown.length === 0 ? (
        <div className="empty"><p>{show === 'mistakes' ? 'No mistakes yet.' : 'No test taken yet: answer the questions in exam mode.'}</p></div>
      ) : (
        <div className="results-scroll">
          <table className="results-matrix" aria-label="Results by test and question">
            <thead>
              <tr>
                <th rowSpan={2} scope="col" className="rm-test">Test</th>
                <th rowSpan={2} scope="col">Correct</th>
                <th rowSpan={2} scope="col">Points</th>
                <th rowSpan={2} scope="col">Level</th>
                <th rowSpan={2} scope="col">NCLC</th>
                {LEVELS.map((l) => <th key={l.level} colSpan={l.to - l.from + 1} scope="colgroup" className="rm-level">{l.level}</th>)}
              </tr>
              <tr>{NOS.map((no) => <th key={no} scope="col" className="rm-no">{no}</th>)}</tr>
            </thead>
            <tbody>
              {shown.map(({ e, cells, answered, right, mistakes, points, estimate }) => (
                <tr key={e.id} aria-label={examName(e)}>
                  <th scope="row" className="rm-test">
                    <a href={link(e)} lang="fr">{examName(e).replace(/^Compréhension /, 'Test ')}</a>
                    {mistakes.length > 0 && <a className="rm-retry" href={examHref(skill, `mistakes/${e.id}`)} aria-label={`Try the mistakes of ${examName(e)} again`}>Try again</a>}
                  </th>
                  <td className="rm-num" title={estimate ? 'From the ticks: every question not ticked counts as correct' : undefined}>
                    {answered ? `${estimate ? '≈ ' : ''}${right} / ${answered}` : '—'}
                    {mistakes.length > 0 && <small className="rm-miss">{mistakes.length} mistakes</small>}
                  </td>
                  <td className="rm-num">{answered ? points : '—'}</td>
                  <td className="rm-num">{answered ? bandOf(points) : '—'}</td>
                  <td className="rm-num">{answered ? nclcOf(skill, points) : '—'}</td>
                  {cells.map((c) => {
                    // Mistakes only: the other cells are left blank.
                    const off = show === 'mistakes' && !(c.state === 'wrong' || c.marked)
                    const label = `${examName(e)} · Q${c.no}: ${c.state === 'right' ? 'correct' : c.state === 'wrong' ? 'wrong' : c.state === 'shown' ? 'answer shown' : 'not answered'}${c.marked ? ', ticked wrong' : ''}`
                    return (
                      <td key={c.no}>
                        {c.state === 'missing' ? null : (
                          <a href={link(e, c.no)} className={`rc is-${off ? 'none' : c.state}${c.marked && !off ? ' has-mark' : ''}`} aria-label={label} title={label}>
                            {!off && c.state === 'right' && <Check size={12} aria-hidden="true" />}
                            {!off && c.state === 'wrong' && <X size={12} aria-hidden="true" />}
                            {!off && c.state === 'shown' && '?'}
                          </a>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">Points follow the TCF scale (699 in all), from the questions answered right; ≈: a test with ticks only, where every question not ticked counts as correct; the level and NCLC are an estimate. The answers are kept on this device; the ticks are synced.</p>
    </div>
  )
}
