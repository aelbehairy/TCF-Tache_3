// Every mistake of a section (or of one test), as in the exam: the text, the question and its four choices,
// to choose the correct answer again. The choices made here are kept apart, so the mistakes stay as they were.
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from 'lucide-react'
import { examHref } from '../lib'
import type { CefrLevel, Exam } from '../types'
import { markKey, useCloudSync, useMarks, type Skill } from './marks'
import { levelOf, readPicks, readRetry, writeRetry } from './examScore'
import { LevelBadge, SpeakButton } from '../shared'
import ExamTabs from './ExamTabs'
import { examName } from './Exams'

const TITLE: Record<Skill, string> = { reading: 'Compréhension écrite', listening: 'Compréhension orale' }
type Show = 'all' | 'todo' | 'fixed'
type Item = { e: Exam; r: Exam['rows'][number]; id: string }

export default function MistakesPage({ skill, exams, test }: { skill: Skill; exams: Exam[]; test?: string }) {
  useCloudSync()
  const { isWrong } = useMarks()
  const [first] = useState(() => readPicks(skill))
  const [retry, setRetry] = useState(() => readRetry(skill))
  useEffect(() => { writeRetry(skill, retry) }, [skill, retry])
  const [show, setShow] = useState<Show>('all')
  const [at, setAt] = useState(0)
  const one = test ? exams.find((e) => String(e.id) === test) : undefined
  useEffect(() => {
    document.title = `Mistakes — ${TITLE[skill]}`
    window.scrollTo(0, 0)
  }, [skill, test])

  // A mistake: ticked wrong, or answered wrong in exam mode. Only questions with their four choices can be tried again.
  const all = useMemo(() => {
    const out: Item[] = []
    for (const e of one ? [one] : exams) {
      for (const r of e.rows) {
        const id = `${e.id}-${r.no}`
        const p = first[id]
        const wrong = isWrong(markKey(skill, String(e.id), r.no)) || (p !== undefined && p >= 0 && 'ABCD'[p] !== r.letter)
        if (wrong && r.opts) out.push({ e, r, id })
      }
    }
    return out
  }, [exams, one, first, isWrong, skill])
  const isRight = (it: Item) => retry[it.id] !== undefined && 'ABCD'[retry[it.id]] === it.r.letter
  const fixed = all.filter(isRight)
  const todo = all.filter((it) => !isRight(it))
  const list = show === 'todo' ? todo : show === 'fixed' ? fixed : all
  const cur = Math.min(at, Math.max(list.length - 1, 0))
  const item = list[cur]
  useEffect(() => setAt(0), [show, test])
  const step = (d: number) => {
    const n = cur + d
    if (n < 0 || n >= list.length) return
    setAt(n)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select, [contenteditable="true"]') || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // Try again: the choices made here are cleared, for the mistakes of this page only.
  const again = () => {
    const ids = new Set(all.map((it) => it.id))
    setRetry((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !ids.has(k))))
    setShow('all')
    setAt(0)
  }
  const tried = all.filter((it) => retry[it.id] !== undefined).length

  return (
    <div className="wrap narrow exam mistakes-page">
      <ExamTabs skill={skill} current="mistakes" />
      <section className="hero">
        <h1 lang="fr">{one ? `${examName(one)} : mistakes` : `${TITLE[skill]} : mistakes`}</h1>
        <p className="lead">
          {all.length} mistakes{one ? '' : ` in ${new Set(all.map((it) => it.e.id)).size} tests`}, as in the exam: choose the correct answer again.
          The mistakes stay as they were (the ticks and the first answers); only this try is kept here.
        </p>
        <p className="lead" lang="ar" dir="rtl">كل الأخطاء كما في الامتحان: اختر الإجابة الصحيحة من جديد. تبقى الأخطاء الأصلية كما هي، وتُحفظ هذه المحاولة وحدها.</p>
        {one && <p><a href={examHref(skill, 'mistakes')}>All the mistakes of {TITLE[skill]}</a> · <a href={examHref(skill, 'results')}>Results</a></p>}
      </section>

      <div className="practice-bar mistakes-bar">
        <span role="status" className="mistakes-score"><strong>{fixed.length}</strong> corrected of {all.length} · {tried - fixed.length} still wrong · {all.length - tried} to do</span>
        <button className="btn ghost" disabled={!tried} onClick={again}><RotateCcw size={16} aria-hidden="true" /> Try again</button>
      </div>
      <div className="chip-row results-show" role="group" aria-label="Show">
        {([['all', 'All mistakes', all.length], ['todo', 'Not yet right', todo.length], ['fixed', 'Corrected', fixed.length]] as const).map(([k, label, n]) => (
          <button key={k} className="chip" aria-pressed={show === k} onClick={() => setShow(k)}>{label} ({n})</button>
        ))}
      </div>

      {!item ? (
        <div className="empty"><p>{all.length === 0 ? 'No mistakes: nothing ticked wrong or answered wrong yet.' : show === 'todo' ? 'Every mistake is corrected.' : 'None yet.'}</p></div>
      ) : (
        <>
          <MistakeCard key={item.id} skill={skill} item={item} pick={retry[item.id]} onPick={(i) => setRetry((p) => ({ ...p, [item.id]: i }))} />
          <nav className="exam-nav exam-qbuttons" aria-label="Mistakes">
            <button className="btn ghost" disabled={cur === 0} onClick={() => step(-1)}><ArrowLeft size={18} aria-hidden="true" /> Previous</button>
            <span className="small muted" aria-live="polite">{cur + 1} / {list.length}</span>
            <button className="btn" disabled={cur >= list.length - 1} onClick={() => step(1)}>Next <ArrowRight size={18} aria-hidden="true" /></button>
          </nav>
        </>
      )}
    </div>
  )
}

function MistakeCard({ skill, item, pick, onPick }: { skill: Skill; item: Item; pick?: number; onPick: (i: number) => void }) {
  const { e, r } = item
  const opts = r.opts ?? []
  const answered = pick !== undefined
  const at = 'ABCD'.indexOf(r.letter)
  return (
    <article className="qcm-card mistake-card" aria-label={`${examName(e)}, question ${r.no}`}>
      <div className="qcm-meta">
        <LevelBadge level={levelOf(r.no) as CefrLevel} />
        <a className="tag tag-id" href={`${examHref(skill, String(e.id))}/${r.no}`}>{skill === 'reading' ? 'CE' : 'CO'} · {examName(e).replace(/^Compréhension /, 'Test ')} · Q{r.no}</a>
      </div>
      {r.doc && (
        <div className="qcm-text" lang="fr">
          <div className="title-row"><p className="qcm-label">{skill === 'reading' ? 'Text' : 'Transcript'}</p><SpeakButton text={r.doc} label="Listen to the text" /></div>
          {r.doc.split('\n').map((p, i) => <p key={i}>{p}</p>)}
          {answered && r.docar && <div className="mistake-ar" lang="ar" dir="rtl">{r.docar.split('\n').map((p, i) => <p key={i}>{p}</p>)}</div>}
        </div>
      )}
      <div className="title-row qcm-ask">
        <h2 className="qcm-q" lang="fr">{r.q ?? <span className="muted">Question {r.no}</span>}</h2>
        {r.q && <SpeakButton text={r.q} label="Listen to the question" />}
      </div>
      {answered && r.qar && <p className="mistake-ar" lang="ar" dir="rtl">{r.qar}</p>}
      <ol className="qcm-opts" aria-label={`Choices of question ${r.no}`}>
        {opts.map((o, i) => {
          const state = answered && i === at ? 'is-correct' : pick === i ? 'is-wrong' : ''
          const label = <><span className="opt-letter">{'ABCD'[i]}</span><span lang="fr">{o}</span>{state === 'is-correct' && <Check size={17} aria-label="correct answer" className="opt-icon" />}{state === 'is-wrong' && <X size={17} aria-label="your choice, wrong" className="opt-icon" />}</>
          return <li key={i}>{answered ? <div className={`opt ${state}`}>{label}</div> : <button className="opt" onClick={() => onPick(i)}>{label}</button>}</li>
        })}
      </ol>
      {answered && (
        <div className="qcm-answer">
          <p className={pick === at ? 'ok' : 'bad'} role="status">{pick === at ? 'Correct!' : `Not quite: the answer is ${r.letter}.`}</p>
          {r.ar && <p lang="ar" dir="rtl">الإجابة: {r.ar}</p>}
        </div>
      )}
    </article>
  )
}
