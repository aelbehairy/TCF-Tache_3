import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Cloud, CloudOff, Repeat, X } from 'lucide-react'
import { examHref } from '../lib'
import type { Exam } from '../types'
import {
  exportCode, importKeys, lastPosition, markKey, parseCode, rememberPosition, setWrong, totalWrong, useCloudSync, useMarks,
  type Skill, type SyncStatus,
} from './marks'
import { useEditsSync } from './edits'
import EditableAr from './EditableAr'
import ExamTabs from './ExamTabs'
import { SpeakButton } from '../shared'

const LEVELS = [
  { level: 'A1', from: 1, to: 4 },
  { level: 'A2', from: 5, to: 10 },
  { level: 'B1', from: 11, to: 19 },
  { level: 'B2', from: 20, to: 29 },
  { level: 'C1', from: 30, to: 35 },
  { level: 'C2', from: 36, to: 39 },
]
const NAMES: Record<Skill, { title: string; noun: string }> = {
  reading: { title: 'Compréhension écrite', noun: 'Reading' },
  listening: { title: 'Compréhension orale', noun: 'Listening' },
}
const STATUS: Record<SyncStatus, string> = {
  idle: '',
  syncing: 'جاري المزامنة…',
  synced: 'متزامن',
  failed: 'فشل المزامنة',
  offline: 'بدون إنترنت، ستتم المزامنة لاحقًا',
}
const examName = (e: Exam) => e.opt ?? `Compréhension ${e.id}`
const hasSelection = () => (window.getSelection()?.toString().trim() ?? '') !== ''

export default function Exams({ skill, exams, id }: { skill: Skill; exams: Exam[]; id?: string }) {
  const { isWrong, countWrong } = useMarks()
  const status = useCloudSync()
  useEditsSync()
  const [onlyWrong, setOnlyWrong] = useState(false)
  const touch = useRef<{ x: number; y: number; t: number } | null>(null)

  const found = id === undefined ? lastPosition(skill) : exams.findIndex((e) => String(e.id) === id)
  const at = exams[found] ? found : 0
  const unknown = id !== undefined && found === -1
  const exam = exams[at]
  const prev = exams[at - 1]
  const next = exams[at + 1]
  const open = (e?: Exam) => { if (e) window.location.hash = examHref(skill, String(e.id)) }

  useEffect(() => {
    document.title = `${examName(exam)} — ${NAMES[skill].title}`
    rememberPosition(skill, at)
    window.scrollTo(0, 0)
  }, [skill, at, exam])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.altKey || e.ctrlKey || e.metaKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return
      if (e.key === 'ArrowLeft') open(prev)
      if (e.key === 'ArrowRight') open(next)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const key = (no: number) => markKey(skill, String(exam.id), no)
  const wrongHere = exam.rows.filter((r) => isWrong(key(r.no))).length
  const pager = (
    <div className="exam-nav">
      <button className="btn ghost" disabled={!prev} onClick={() => open(prev)}><ArrowLeft size={18} aria-hidden="true" /> Previous</button>
      <button className="btn ghost" disabled={!next} onClick={() => open(next)}>Next <ArrowRight size={18} aria-hidden="true" /></button>
    </div>
  )

  return (
    <div
      className="wrap narrow exam"
      onTouchStart={(e) => {
        // One finger on a page with no text selected; otherwise the finger may be dragging a selection handle.
        // In a text box, it moves the cursor.
        touch.current = e.touches.length === 1 && !hasSelection() && !(e.target as HTMLElement).closest('textarea')
          ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }
          : null
      }}
      onTouchMove={(e) => { if (e.touches.length > 1) touch.current = null }}
      onTouchCancel={() => { touch.current = null }}
      onTouchEnd={(e) => {
        if (!touch.current) return
        const dx = e.changedTouches[0].clientX - touch.current.x
        const dy = e.changedTouches[0].clientY - touch.current.y
        const quick = Date.now() - touch.current.t < 600
        touch.current = null
        // A long press, or a drag that ends with text selected, is selecting text: not a swipe.
        if (!quick || hasSelection()) return
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) open(dx < 0 ? next : prev)
      }}
    >
      <ExamTabs skill={skill} current="tests" />
      <section className="hero">
        <h1 lang="fr">{NAMES[skill].title}</h1>
        <p className="lead">{NAMES[skill].noun} answers for {exams.length} tests, in French and Arabic. Tick the ones you got wrong.</p>
        {unknown && <p role="alert">That test does not exist. Here is the first one.</p>}
      </section>

      <div className="exam-bar">
        <select className="field" aria-label="Choose a test" lang="fr" value={at} onChange={(e) => open(exams[Number(e.target.value)])}>
          {exams.map((e, i) => <option key={e.id} value={i}>{examName(e)}</option>)}
        </select>
        <button className="chip" aria-pressed={onlyWrong} onClick={() => setOnlyWrong(!onlyWrong)}>
          <X size={16} aria-hidden="true" /> Wrong only ({countWrong(skill)})
        </button>
        <span className="muted small">{at + 1} / {exams.length}</span>
      </div>
      <div className="progress-bar exam-progress" aria-hidden="true"><span style={{ width: `${((at + 1) / exams.length) * 100}%` }} /></div>
      {pager}

      <h2><span lang="fr">{examName(exam)}</span>{wrongHere > 0 && <span className="wrong-count"> · {wrongHere} wrong</span>}</h2>
      {onlyWrong && wrongHere === 0 && <div className="empty"><p>No wrong answers marked in this test.</p></div>}
      {LEVELS.map((l) => {
        const rows = exam.rows.filter((r) => r.no >= l.from && r.no <= l.to && (!onlyWrong || isWrong(key(r.no))))
        if (!rows.length) return null
        return (
          <section key={l.level} className="group group-eo" aria-label={`Level ${l.level}`}>
            <h3 className="group-h">{l.level}<span className="group-sub">Questions {l.from}–{l.to}</span></h3>
            <ol className="args">
              {rows.map((r) => {
                const wrong = isWrong(key(r.no))
                return (
                  <li key={r.no} className={`arg exam-row ${wrong ? 'is-wrong' : ''}`}>
                    <span className="arg-n">{r.no}</span>
                    <strong className="exam-letter">{r.letter}</strong>
                    <div>
                      <p className="arg-fr" lang="fr">{r.fr}</p>
                      <EditableAr key={r.fr} fr={r.fr} ar={r.ar} name={`question ${r.no}`} />
                      {r.dup && <p className="exam-dup"><Repeat size={13} aria-label="Also in" /> {r.dup.replaceAll(',', ', ')}</p>}
                    </div>
                    <SpeakButton text={r.fr} label={`Listen to question ${r.no}`} />
                    <input type="checkbox" aria-label={`Question ${r.no} wrong`} checked={wrong} onChange={(e) => setWrong(key(r.no), e.target.checked)} />
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
      {pager}

      <SyncPanel />
      <p className="sync-status" role="status">
        {status === 'offline' || status === 'failed' ? <CloudOff size={15} aria-hidden="true" /> : <Cloud size={15} aria-hidden="true" />}{' '}
        <span lang="ar" dir="rtl">{STATUS[status]}</span>
      </p>
    </div>
  )
}

/* ========================================================= Transfer code */

function SyncPanel() {
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  const onExport = async () => {
    const code = exportCode()
    setText(code)
    try {
      await navigator.clipboard.writeText(code)
      setMessage(`تم النسخ (${totalWrong()} سؤال)`)
    } catch {
      setMessage(`انسخ الكود يدويًا من الخانة (${totalWrong()} سؤال)`)
    }
  }
  const onImport = (replace: boolean) => {
    const keys = parseCode(text)
    if (!keys) return setMessage('الكود غير صحيح')
    if (replace && !window.confirm('سيتم حذف كل العلامات غير الموجودة في الكود، على كل أجهزتك. هل تريد المتابعة؟')) return
    importKeys(keys, replace)
    setMessage(`${replace ? 'تم الاستبدال' : 'تم الدمج'}. الإجمالي: ${totalWrong()}`)
  }
  return (
    <details className="sync-panel" lang="ar" dir="rtl">
      <summary>نقل العلامات بين الأجهزة</summary>
      <p>العلامات تتزامن تلقائيًا. يمكنك أيضًا نسخ الكود من جهاز ولصقه هنا في جهاز آخر ثم الضغط على «دمج».</p>
      <textarea dir="ltr" aria-label="Transfer code" placeholder="TCFW1:…" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="controls">
        <button className="btn" onClick={onExport}>نسخ الكود</button>
        <button className="btn ghost" onClick={() => onImport(false)}>دمج</button>
        <button className="btn ghost" onClick={() => onImport(true)}>استبدال</button>
      </div>
      <p role="status">{message}</p>
    </details>
  )
}
