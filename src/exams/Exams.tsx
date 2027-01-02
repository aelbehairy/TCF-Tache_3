import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronUp, FastForward, GraduationCap, RotateCcw, KeyRound, Sparkles, ArrowLeft, ArrowRight, Cloud, CloudOff, Eye, EyeOff, GalleryHorizontal, Highlighter, Languages, List, MessageCircleQuestion, Pencil, Repeat, Split, Star, TriangleAlert, X } from 'lucide-react'
import { examHref } from '../lib'
import type { Exam } from '../types'
import {
  exportCode, importKeys, lastPosition, markKey, parseCode, rememberPosition, setWrong, totalWrong, useCloudSync, useMarks,
  type Skill, type SyncStatus,
} from './marks'
import { useEditsSync } from './edits'
import { setImportant, useImportant, useImportantSync } from './important'
import { similarChoices } from './similar'
import { keywordIndex } from './examKeywords'
import { addedId, answerMarks, keptWords, parseAdded, removedId } from './answerWords'
import { setEdit, useEditValues } from './edits'
import type { Picker } from './Marked'
import { sameAnswerElsewhere, wrongElsewhere, type OtherQuestion, type WrongElsewhere } from './sameAnswer'
import EditableAr, { DocPair, EditableFr } from './EditableAr'
import ExamTabs from './ExamTabs'
import { ActiveFilters, Choice, FilterGroup, FilterMenu, type ActiveFilter } from '../filters'
import { SpeakButton } from '../shared'
import { bandOf, LEVELS, nclcOf, pointsOf, readPicks, writePicks } from './examScore'
import { PdfButton } from '../print'
import AnswerKeySheet from './AnswerKeySheet'
import QuestionMedia, { useListeningMedia } from './QuestionMedia'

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
/** "Test 15", "Test 41 (قديم)", "Free test 1": the name of a test in the header of each question. */
const testName = (e: Exam) => e.opt?.replace(/^Compréhension /, 'Test ') ?? `Test ${e.id}`
export const examName = (e: Exam) => e.opt ?? `Compréhension ${e.id}`
const ONLY_CORRECT_KEY = 'tcf-exam-only-correct:v1'
const readOnlyCorrect = () => { try { return localStorage.getItem(ONLY_CORRECT_KEY) === '1' } catch { return false } }
// Remembered on this device: every question of the test on the page, or one at a time.
const VIEW_KEY = 'tcf-exam-view:v1'
type View = 'all' | 'one'
const HEADS_KEY = 'tcf-exam-hide-heads:v1'
const readHideHeads = () => { try { return localStorage.getItem(HEADS_KEY) === '1' } catch { return false } }
const QS_KEY = 'tcf-exam-hide-qs:v1'
const readHideQs = () => { try { return localStorage.getItem(QS_KEY) === '1' } catch { return false } }
const KW_KEY = 'tcf-exam-keywords:v1'
const readKeywords = () => { try { return localStorage.getItem(KW_KEY) !== '0' } catch { return true } }
const AR_KEY = 'tcf-exam-hide-ar:v1'
const readHideAr = () => { try { return localStorage.getItem(AR_KEY) === '1' } catch { return false } }
const EDIT_KEY = 'tcf-exam-edit:v1'
// Remembered on this device: as in the exam, the question and its choices only, the answer shown once chosen.
const PRACTICE_KEY = 'tcf-exam-practice:v1'
const readPractice = () => { try { return localStorage.getItem(PRACTICE_KEY) === '1' } catch { return false } }
const readEditMode = () => { try { return localStorage.getItem(EDIT_KEY) === '1' } catch { return false } }
const readView = (): View => { try { return localStorage.getItem(VIEW_KEY) === 'one' ? 'one' : 'all' } catch { return 'all' } }
const hasSelection =() => (window.getSelection()?.toString().trim() ?? '') !== ''

/** `q`, from the link, is the number of the question to open one at a time. */
export default function Exams({ skill, exams, id, q: qParam }: { skill: Skill; exams: Exam[]; id?: string; q?: string }) {
  const { isWrong, countWrong } = useMarks()
  const status = useCloudSync()
  useEditsSync()
  useImportantSync()
  const { isImportant, countImportant } = useImportant()
  const [onlyWrong, setOnlyWrong] = useState(false)
  const [onlyImportant, setOnlyImportant] = useState(false)
  const [onlySimilar, setOnlySimilar] = useState(false)
  // Only the questions that come in no other test, or only those that do.
  const [onlyNew, setOnlyNew] = useState(false)
  const [onlyRepeated, setOnlyRepeated] = useState(false)
  // Only the questions that come again in a later test, after this one in the list.
  const [onlyLater, setOnlyLater] = useState(false)
  const placeOf = useMemo(() => new Map(exams.map((e, i) => [String(e.id), i])), [exams])
  // The questions whose choices look alike, in every test of this section ("test-question").
  // The questions whose answer is also the answer of a different question, in another test.
  const sameAnswer = useMemo(() => sameAnswerElsewhere(exams), [exams])
  // The questions whose correct answer is a wrong choice in another question.
  const wrongElse = useMemo(() => wrongElsewhere(exams), [exams])
  // The question ("test-number") whose same-answer questions are open under its choices.
  const [openSame, setOpenSame] = useState<string | null>(null)
  const sameButton = (no: number) => {
    const k = `${exam.id}-${no}`
    if (!sameAnswer.has(k) && !wrongElse.has(k)) return null
    const open = openSame === k
    return (
      <button
        className={`icon-btn same-btn ${open ? 'is-open' : ''}`.trim()}
        aria-expanded={open}
        aria-label={`Questions with the same answer as question ${no}`}
        title="Same answer, different question · نفس الإجابة لسؤال مختلف"
        onClick={() => setOpenSame(open ? null : k)}
      >
        <Split size={17} aria-hidden="true" />
      </button>
    )
  }
  const similarRows = useMemo(() => new Set(exams.flatMap((e) => e.rows.filter((r) => r.opts && similarChoices(r.opts).length).map((r) => `${e.id}-${r.no}`))), [exams])
  // Remembered on this device: every choice, or only the correct answer.
  const [onlyCorrect, setOnlyCorrect] = useState(readOnlyCorrect)
  const toggleOnlyCorrect = () => {
    setOnlyCorrect(!onlyCorrect)
    try { localStorage.setItem(ONLY_CORRECT_KEY, onlyCorrect ? '0' : '1') } catch { /* storage unavailable */ }
  }
  const [view, setView] = useState<View>(readView)
  const chooseView = (v: View) => {
    setView(v)
    try { localStorage.setItem(VIEW_KEY, v) } catch { /* storage unavailable */ }
  }
  // Remembered on this device: the header above each question (test, level, points, important) or not.
  const [hideHeads, setHideHeads] = useState(readHideHeads)
  const toggleHeads = () => {
    setHideHeads(!hideHeads)
    try { localStorage.setItem(HEADS_KEY, hideHeads ? '0' : '1') } catch { /* storage unavailable */ }
  }
  // Remembered on this device: the question asked above the choices, or only the choices.
  // Key words highlighted: on unless turned off on this device.
  const [showKw, setShowKw] = useState(readKeywords)
  const toggleKw = () => {
    setShowKw(!showKw)
    try { localStorage.setItem(KW_KEY, showKw ? '0' : '1') } catch { /* storage unavailable */ }
  }
  const keywords = useMemo(() => keywordIndex(exams), [exams])
  // Listening: the recordings and pictures of the questions that have them.
  const media = useListeningMedia(skill === 'listening')
  // Listening: the transcripts opened, by "test-question"; closed at first.
  const [openDocs, setOpenDocs] = useState<Set<string>>(() => new Set())
  const toggleDoc = (id: string) => setOpenDocs((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  // The words and pairs of words only ever in correct answers (the Answer words page): shown in red in the choices.
  // Without those taken off by hand.
  const editValue = useEditValues()
  const removedAnswers = editValue(removedId(skill)) ?? ''
  const autoAnswers = useMemo(() => {
    const k = keptWords(exams, parseAdded(removedAnswers))
    return [...k.singles, ...k.pairs]
  }, [exams, removedAnswers])
  // With the words added by hand from the word search, exactly as written.
  const added = editValue(addedId(skill)) ?? ''
  const answerStems = useMemo(() => answerMarks([...autoAnswers, ...parseAdded(added).map((f) => ({ word: f, form: f, forms: [f], uses: [], exact: true }))]), [autoAnswers, added])
  const hasAnswerWord = (text: string) => answerStems(text).some(Boolean)
  const kw = (no: number) => (showKw && !examMode ? keywords.get(`${exam.id}-${no}`) : undefined)
  // Words highlighted or un-highlighted by hand, each in its own place, saved and synced like the corrections:
  // "+part:n" highlighted, "-part:n" a key word's highlight taken away. Parts: q the question, d the text,
  // o0–o3 the choices, a the answer when there are no choices.
  const [markMode, setMarkMode] = useState(false)
  const userId = (no: number) => `\u0002kw ${skill} ${exam.id}-${no}`
  const userMarks = (no: number) => {
    const add = new Set<string>(), remove = new Set<string>()
    for (const t of (editValue(userId(no)) ?? '').split(' ')) {
      if (!t.includes(':')) continue
      if (t.startsWith('+')) add.add(t.slice(1))
      else if (t.startsWith('-')) remove.add(t.slice(1))
    }
    return { add, remove }
  }
  const pickFor = (no: number, part: string): Picker | undefined => examMode ? undefined : ({
    part,
    user: userMarks(no),
    onPick: markMode ? (place, highlighted) => {
      const u = userMarks(no)
      if (highlighted) { if (!u.add.delete(place)) u.remove.add(place) } else if (!u.remove.delete(place)) u.add.add(place)
      setEdit(userId(no), [...[...u.add].map((x) => `+${x}`), ...[...u.remove].map((x) => `-${x}`)].join(' '))
    } : undefined,
  })
  const [hideAr, setHideAr] = useState(readHideAr)
  const toggleAr = () => {
    setHideAr(!hideAr)
    try { localStorage.setItem(AR_KEY, hideAr ? '0' : '1') } catch { /* storage unavailable */ }
  }
  const [hideQs, setHideQs] = useState(readHideQs)
  const toggleQs = () => {
    setHideQs(!hideQs)
    try { localStorage.setItem(QS_KEY, hideQs ? '0' : '1') } catch { /* storage unavailable */ }
  }
  // Remembered on this device: a pencil on every French text, to correct it.
  const [editMode, setEditMode] = useState(readEditMode)
  const toggleEditMode = () => {
    setEditMode(!editMode)
    try { localStorage.setItem(EDIT_KEY, editMode ? '0' : '1') } catch { /* storage unavailable */ }
  }
  const hasOpts = exams.some((e) => e.rows.some((r) => r.opts))
  // Exam mode: no answer, translation, highlight nor note until a choice is made. A wrong choice shows the
  // correct one, and ticks the question as wrong. The choices made are kept on this device until Start again.
  const [examMode, setExamMode] = useState(readPractice)
  const toggleExamMode = () => {
    setExamMode(!examMode)
    try { localStorage.setItem(PRACTICE_KEY, examMode ? '0' : '1') } catch { /* storage unavailable */ }
    // Starting exam mode goes straight to the first question of the test.
    if (!examMode) {
      setQ(0)
      requestAnimationFrame(() => document.querySelector('.exam-row')?.scrollIntoView({ block: 'start' }))
    }
  }
  /**
   * The choice made, by "test-question": its place, or -1 when the answer was only asked for.
   * Kept on this device, so that a test stopped half-way (the page reloaded, the tablet put away) goes on where it was.
   */
  const [picks, setPicks] = useState<Record<string, number>>(() => readPicks(skill))
  useEffect(() => { writePicks(skill, picks) }, [skill, picks])
  // The result asked for with the button, before the last question is answered: by test.
  const [resultFor, setResultFor] = useState<string | null>(null)
  const choose = (no: number, i: number, right: boolean) => {
    setPicks((p) => ({ ...p, [`${exam.id}-${no}`]: i }))
    if (i >= 0 && !right) setWrong(key(no), true)
  }
  const hasQs = exams.some((e) => e.rows.some((r) => r.q))
  // The choices of the Filter panel that are on, each as a chip that turns it off.
  const shownFilters: ActiveFilter[] = [
    ...(onlyWrong ? [{ key: 'wrong', label: 'Wrong only', clear: () => filter(setOnlyWrong, false) }] : []),
    ...(onlyImportant ? [{ key: 'important', label: 'Important only', clear: () => filter(setOnlyImportant, false) }] : []),
    ...(onlySimilar ? [{ key: 'similar', label: 'Similar choices only', clear: () => filter(setOnlySimilar, false) }] : []),
    ...(onlyNew ? [{ key: 'new', label: 'New only', clear: () => filter(setOnlyNew, false) }] : []),
    ...(onlyRepeated ? [{ key: 'repeated', label: 'Repeated only', clear: () => filter(setOnlyRepeated, false) }] : []),
    ...(onlyLater ? [{ key: 'later', label: 'Repeated in later tests', clear: () => filter(setOnlyLater, false) }] : []),
  ]
  // The View choices that differ from the default, the same way.
  const viewChoices: ActiveFilter[] = [
    ...(view === 'one' ? [{ key: 'one', label: 'One by one', clear: () => chooseView('all') }] : []),
    ...(examMode ? [{ key: 'practice', label: 'Exam mode', clear: toggleExamMode }] : []),
    ...(onlyCorrect && hasOpts && !examMode ? [{ key: 'correct', label: 'Correct answer only', clear: toggleOnlyCorrect }] : []),
    ...(hideHeads ? [{ key: 'heads', label: 'Headers hidden', clear: toggleHeads }] : []),
    ...(hideQs && hasQs ? [{ key: 'qs', label: 'Questions hidden', clear: toggleQs }] : []),
    ...(hideAr ? [{ key: 'ar', label: 'Translation hidden', clear: toggleAr }] : []),
    ...(!showKw ? [{ key: 'kw', label: 'Key words off', clear: toggleKw }] : []),
    ...(markMode ? [{ key: 'mark', label: 'Marking words', clear: () => setMarkMode(false) }] : []),
    ...(editMode ? [{ key: 'edit', label: 'Edit texts', clear: toggleEditMode }] : []),
  ]
  // Exam mode shows every question of the test: the filters do not apply there.
  const active = [...(examMode ? [] : shownFilters), ...viewChoices]
  // The question shown one at a time, as a place in the list of questions that pass the filters,
  // kept with its test: the place in another test does not apply.
  const [pos, setPos] = useState({ at: -1, q: 0 })
  const startAtEnd = useRef(false)
  const touch = useRef<{ x: number; y: number; t: number } | null>(null)

  const found = id === undefined ? lastPosition(skill) : exams.findIndex((e) => String(e.id) === id)
  const at = exams[found] ? found : 0
  const unknown = id !== undefined && found === -1
  const exam = exams[at]
  const prev = exams[at - 1]
  const next = exams[at + 1]
  const open = (e?: Exam) => { if (e) window.location.hash = examHref(skill, String(e.id)) }
  const setQ = (n: number) => setPos({ at, q: n })

  useEffect(() => {
    document.title = `${examName(exam)} — ${NAMES[skill].title}`
    rememberPosition(skill, at)
    window.scrollTo(0, 0)
    setPos({ at, q: startQ() })
    startAtEnd.current = false
  }, [skill, at, exam])

  // A link with a question number opens that question, one at a time.
  useEffect(() => {
    const i = fromLink()
    if (i < 0) return
    chooseView('one')
    setQ(i)
  }, [qParam]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.altKey || e.ctrlKey || e.metaKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return
      // In exam mode only the buttons move between questions and tests.
      if (examMode) return
      if (e.key === 'ArrowLeft') back()
      if (e.key === 'ArrowRight') forward()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const key = (no: number) => markKey(skill, String(exam.id), no)
  const wrongHere = exam.rows.filter((r) => isWrong(key(r.no))).length
  // The questions of this test that also come in other tests.
  const repeatedHere = new Set(exam.rows.filter((r) => r.dup).map((r) => r.no))
  // Those that come again in a test after this one ("4-3>B" is test 4, question 3).
  const laterHere = new Set(exam.rows.filter((r) => r.dup?.split(',').some((d) => (placeOf.get(d.split('-')[0]) ?? -1) > at)).map((r) => r.no))
  const importantHere = exam.rows.filter((r) => isImportant(key(r.no))).length
  const shown = (no: number) => examMode || (!onlyWrong || isWrong(key(no))) && (!onlyImportant || isImportant(key(no))) && (!onlySimilar || similarRows.has(`${exam.id}-${no}`))
    && (!onlyNew || !repeatedHere.has(no)) && (!onlyRepeated || repeatedHere.has(no)) && (!onlyLater || laterHere.has(no))
  const visible = exam.rows.filter((r) => shown(r.no))
  const one = view === 'one'
  const qi = Math.max(0, Math.min(pos.at === at ? pos.q : startQ(), visible.length - 1))
  const current = one ? visible[qi] : undefined
  function fromLink() {
    return qParam === undefined ? -1 : visible.findIndex((r) => String(r.no) === qParam)
  }
  // Where a test opens: the question named in the link, the last one when going back from the next test, or the first.
  function startQ() {
    const i = fromLink()
    return i >= 0 ? i : startAtEnd.current ? visible.length - 1 : 0
  }
  // The link follows the question shown, so that it can be bookmarked or opened again later.
  // Replacing it does not add a step to the history, nor reload the page.
  useEffect(() => {
    const section = examHref(skill, '').slice(0, -1), hash = window.location.hash
    const href = examHref(skill, String(exam.id)) + (current ? `/${current.no}` : '')
    if (!unknown && hash !== href && (hash === section || hash.startsWith(`${section}/`))) window.location.replace(href)
  }, [skill, exam.id, current, unknown])
  const goQ = (n: number) => {
    if (n < 0) {
      if (!prev) return
      startAtEnd.current = true
      open(prev)
    } else if (n >= visible.length) {
      open(next)
    } else {
      setQ(n)
      // The buttons are under the question: show the next one from its top.
      requestAnimationFrame(() => document.querySelector('.exam-row')?.scrollIntoView({ block: 'start' }))
    }
  }
  // One at a time, the arrows and swipes move between questions, and on to the next test after the last one.
  // Exam mode: the result, shown with the button on the last question; the button is active once a choice is made there.
  const lastScored = exam.rows.filter((r) => r.opts).at(-1)
  const canShowResult = !!lastScored && resultFor !== String(exam.id)
  const lastAnswered = !!lastScored && picks[`${exam.id}-${lastScored.no}`] !== undefined
  const showResultButton = (
    <button className="btn" disabled={!lastAnswered} title={lastAnswered ? undefined : 'Choose an answer first · اختر إجابة أولًا'} onClick={() => setResultFor(String(exam.id))}>
      <GraduationCap size={17} aria-hidden="true" /> Show result <span lang="ar" dir="rtl">عرض النتيجة</span>
    </button>
  )
  const back = () => (one ? goQ(qi - 1) : open(prev))
  const forward = () => (one ? goQ(qi + 1) : open(next))
  const filter = (set: (v: boolean) => void, v: boolean) => { set(v); setQ(0) }
  // The test before and the test after, with their names, above the questions.
  const pager = (
    <nav className="exam-nav exam-tests-nav" aria-label="Tests">
      <button className="btn ghost" disabled={!prev} onClick={() => open(prev)}>
        <ArrowLeft size={18} aria-hidden="true" />
        <span className="nav-label">Previous test{prev && <small lang="fr">{examName(prev)}</small>}</span>
      </button>
      <button className="btn ghost" disabled={!next} onClick={() => open(next)}>
        <span className="nav-label">Next test{next && <small lang="fr">{examName(next)}</small>}</span>
        <ArrowRight size={18} aria-hidden="true" />
      </button>
    </nav>
  )

  return (
    <div
      className={`wrap narrow exam ${hideAr ? 'hide-ar' : ''}`.trim()}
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
        if (!touch.current || examMode) return
        const dx = e.changedTouches[0].clientX - touch.current.x
        const dy = e.changedTouches[0].clientY - touch.current.y
        const quick = Date.now() - touch.current.t < 600
        touch.current = null
        // A long press, or a drag that ends with text selected, is selecting text: not a swipe.
        if (!quick || hasSelection()) return
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? forward : back)()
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
        {!examMode && <FilterMenu active={shownFilters.length}>
          <FilterGroup legend="Show" ar="عرض">
            <Choice type="checkbox" checked={onlyWrong} onChange={() => filter(setOnlyWrong, !onlyWrong)} count={countWrong(skill)}>
              <X size={15} aria-hidden="true" /> Wrong only
            </Choice>
            <Choice type="checkbox" checked={onlyImportant} onChange={() => filter(setOnlyImportant, !onlyImportant)} count={countImportant(skill)}>
              <Star size={15} aria-hidden="true" /> Important only
            </Choice>
            {hasOpts && (
              <Choice type="checkbox" checked={onlySimilar} onChange={() => filter(setOnlySimilar, !onlySimilar)} count={similarRows.size}>
                <TriangleAlert size={15} aria-hidden="true" /> Similar choices only
              </Choice>
            )}
          </FilterGroup>
          <FilterGroup legend="In other tests" ar="في امتحانات أخرى" note="Counted in this test. Later tests: those after this one in the list.">
            {/* One at a time: turning one on turns the others off. */}
            <Choice type="checkbox" checked={onlyNew} onChange={() => { setOnlyRepeated(false); setOnlyLater(false); filter(setOnlyNew, !onlyNew) }} count={exam.rows.length - repeatedHere.size}>
              <Sparkles size={15} aria-hidden="true" /> New only
            </Choice>
            <Choice type="checkbox" checked={onlyRepeated} onChange={() => { setOnlyNew(false); setOnlyLater(false); filter(setOnlyRepeated, !onlyRepeated) }} count={repeatedHere.size}>
              <Repeat size={15} aria-hidden="true" /> Repeated only
            </Choice>
            <Choice type="checkbox" checked={onlyLater} onChange={() => { setOnlyNew(false); setOnlyRepeated(false); filter(setOnlyLater, !onlyLater) }} count={laterHere.size}>
              <FastForward size={15} aria-hidden="true" /> Repeated in later tests
            </Choice>
          </FilterGroup>
        </FilterMenu>}
        <FilterMenu active={viewChoices.length} label="View" icon={<Eye size={18} aria-hidden="true" />} panelLabel="View options">
          <FilterGroup legend="Questions" ar="الأسئلة">
            <Choice name="exam-view" checked={!one} onChange={() => chooseView('all')}><List size={15} aria-hidden="true" /> All questions</Choice>
            <Choice name="exam-view" checked={one} onChange={() => chooseView('one')}><GalleryHorizontal size={15} aria-hidden="true" /> One by one</Choice>
          </FilterGroup>
          <FilterGroup legend="Practice" ar="تدريب" note="The question and its choices only, as in the exam. Choose an answer to see the correct one: a wrong choice ticks the question as wrong.">
            <Choice type="checkbox" checked={examMode} onChange={toggleExamMode}><GraduationCap size={15} aria-hidden="true" /> Exam mode</Choice>
          </FilterGroup>
          <FilterGroup legend="On each question" ar="في كل سؤال">
            {hasOpts && <Choice type="checkbox" checked={onlyCorrect} onChange={toggleOnlyCorrect}><Check size={15} aria-hidden="true" /> Correct answer only</Choice>}
            <Choice type="checkbox" checked={hideHeads} onChange={toggleHeads}><EyeOff size={15} aria-hidden="true" /> Hide headers</Choice>
            {hasQs && <Choice type="checkbox" checked={hideQs} onChange={toggleQs}><EyeOff size={15} aria-hidden="true" /> Hide questions</Choice>}
            <Choice type="checkbox" checked={hideAr} onChange={toggleAr}><Languages size={15} aria-hidden="true" /> Hide translation</Choice>
            <Choice type="checkbox" checked={showKw} onChange={toggleKw}><Highlighter size={15} aria-hidden="true" /> Highlight key words</Choice>
            <Choice type="checkbox" checked={markMode} onChange={() => setMarkMode(!markMode)}><Highlighter size={15} aria-hidden="true" /> Mark words</Choice>
          </FilterGroup>
          <FilterGroup legend="Edit" ar="تعديل" note="A pencil on every French text: the question, the text and the choices.">
            <Choice type="checkbox" checked={editMode} onChange={toggleEditMode}><Pencil size={15} aria-hidden="true" /> Edit texts</Choice>
          </FilterGroup>
        </FilterMenu>
        <span className="muted small">{at + 1} / {exams.length}</span>
      </div>
      <ActiveFilters items={active} />
      {markMode && (
        <p className="mark-hint" role="status">
          <Highlighter size={16} aria-hidden="true" /> Tap any word of a question, its text or its choices to highlight it; tap it again to take the highlight away. Saved and synced.
          <span lang="ar" dir="rtl">اضغط على أي كلمة لتمييزها، واضغط مرة أخرى لإزالة التمييز.</span>
        </p>
      )}
      <div className="progress-bar exam-progress" aria-hidden="true"><span style={{ width: `${((at + 1) / exams.length) * 100}%` }} /></div>
      {pager}

      <h2><span lang="fr">{examName(exam)}</span>{wrongHere > 0 && <span className="wrong-count"> · {wrongHere} wrong</span>}{importantHere > 0 && <span className="important-count"> · {importantHere} important</span>}</h2>
      {(() => {
        const repeated = exam.rows.filter((r) => r.dup).length
        return (
          <p className="exam-dup-sum" aria-label="Questions repeated in other tests">
            <span className="tag tag-repeat"><Repeat size={13} aria-hidden="true" /> {repeated} in other tests</span>
            <span className="tag tag-new">{exam.rows.length - repeated} new</span>
            <span className="muted small">of {exam.rows.length} questions</span>
            {/* The correct answers of this test and their translation, as a PDF; not in exam mode, where they are hidden. */}
            {!examMode && <PdfButton label="PDF: correct answers" pdf={`correct-answers-${skill === 'reading' ? 'lecture' : 'ecoute'}-${exam.id}`} sheet={() => <AnswerKeySheet skill={skill} exams={[exam]} all={exams} />} />}
          </p>
        )
      })()}
      {!onlyCorrect && exams.some((e) => e.rows.some((r) => r.opts)) && !exam.rows.some((r) => r.opts) && <p className="muted small">The choices of this test are not available: only the correct answers are shown.</p>}
      {!examMode && (onlyWrong || onlyImportant || onlySimilar || onlyNew || onlyRepeated || onlyLater) && !exam.rows.some((r) => shown(r.no)) && (
        <div className="empty"><p>No {onlyNew || onlyRepeated || onlyLater
          ? `${onlyNew ? 'new question' : onlyLater ? 'question repeated in a later test' : 'question repeated in other tests'}${onlyWrong || onlyImportant || onlySimilar ? ' among those chosen' : ''}`
          : onlySimilar
          ? (onlyWrong || onlyImportant ? 'question with similar choices among those marked' : 'question with similar choices')
          : onlyWrong && onlyImportant ? 'question marked both wrong and important' : onlyWrong ? 'wrong answers marked' : 'important questions marked'} in this test.</p></div>
      )}
      {examMode && (() => {
        const done = exam.rows.filter((r) => (picks[`${exam.id}-${r.no}`] ?? -1) >= 0)
        const good = done.filter((r) => 'ABCD'[picks[`${exam.id}-${r.no}`]] === r.letter).length
        return (
          <div className="practice-bar">
            <GraduationCap size={18} aria-hidden="true" />
            <span><strong>Exam mode</strong> · choose an answer to see the correct one.</span>
            <span className="qcm-score" role="status">{good} correct of {done.length} answered</span>
            <button className="btn ghost" disabled={!exam.rows.some((r) => `${exam.id}-${r.no}` in picks)} onClick={() => setPicks((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !k.startsWith(`${exam.id}-`))))}>
              <RotateCcw size={16} aria-hidden="true" /> Start again
            </button>
          </div>
        )
      })()}
      {/* One at a time, the question to show is chosen at the top. */}
      {current && (
        <div className="exam-qnav">
          <select className="field" aria-label="Go to question" value={qi} onChange={(e) => goQ(Number(e.target.value))}>
            {visible.map((r, i) => <option key={r.no} value={i}>Question {r.no}</option>)}
          </select>
          <span className="muted small">{qi + 1} / {visible.length}</span>
        </div>
      )}
      {LEVELS.map((l) => {
        const rows = (current ? [current] : visible).filter((r) => r.no >= l.from && r.no <= l.to)
        if (!rows.length) return null
        return (
          <section key={l.level} className="group group-eo" aria-label={`Level ${l.level}`}>
            <h3 className="group-h">{l.level}<span className="group-sub">Questions {l.from}–{l.to}</span></h3>
            <ol className="args">
              {rows.map((r) => {
                const wrong = isWrong(key(r.no))
                const important = isImportant(key(r.no))
                const pick = picks[`${exam.id}-${r.no}`]
                // In exam mode, nothing that gives the answer away until it is chosen.
                const hidden = examMode && pick === undefined
                // A wrong choice: the translation shows, even when it is hidden.
                const missed = examMode && pick !== undefined && pick >= 0 && 'ABCD'[pick] !== r.letter
                // Listening in exam mode, as in the exam: the recording only, its transcript and question once answered.
                const recorded = !!media?.tests[`${exam.id}-${r.no}`]
                const heard = hidden && recorded
                // Listening: the question asked, right under the recording; no reading aloud where the recording is.
                const ask = r.q && r.qar && (
                  <div className="exam-ask">
                    <MessageCircleQuestion size={20} aria-hidden="true" className="exam-q-icon" />
                    <div className="exam-q-body">
                      <p className="exam-q-kicker">{skill === 'reading' ? 'Question' : 'Question · in the recording'}</p>
                      <EditableFr key={`fr:${r.q}`} fr={r.q} className="exam-q-fr" editable={editMode} name={`the question of question ${r.no}`} marks={kw(r.no)?.content} pick={pickFor(r.no, 'q')} />
                      <EditableAr key={`ar:${r.q}`} fr={r.q} ar={r.qar} name={`the question of question ${r.no}`} />
                    </div>
                    {!recorded && <SpeakButton text={r.q} label={`Listen to the question of question ${r.no}`} />}
                  </div>
                )
                const docOpen = openDocs.has(`${exam.id}-${r.no}`)
                return (
                  <li key={r.no} className={`arg exam-row ${wrong ? 'is-wrong' : ''} ${important ? 'is-important' : ''} ${hidden ? 'practice-hide' : ''} ${missed ? 'show-ar' : ''}`}>
                    {!hideHeads && <p className="exam-head">
                      <span className="tag tag-id">{skill === 'reading' ? 'CE' : 'CO'} · {testName(exam)} · Q{r.no}</span>
                      <span className={`tag tag-level level-${l.level[0].toLowerCase()}`}><span className="sr-only">Level </span>{l.level}</span>
                      <span className="tag tag-pts">{l.pts} pts</span>
                      <label className="tag tag-important">
                        <input type="checkbox" checked={important} onChange={(e) => setImportant(key(r.no), e.target.checked)} aria-label={`Question ${r.no} important`} />
                        <Star size={14} aria-hidden="true" /> Important
                      </label>
                    </p>}
                    <span className="arg-n">{r.no}</span>
                    <div>
                      {skill === 'listening' && <QuestionMedia kind="tests" id={`${exam.id}-${r.no}`} label={`question ${r.no}`} />}
                      {((r.q && r.qar) || r.doc) && !hideQs && !heard && (
                        <div className="exam-q">
                          {/* The text first, as in the exam; the question asked under it, just above the choices. */}
                          {skill === 'reading' ? (<>
                            {r.doc && <DocPair key={`doc:${r.doc}`} fr={r.doc} ar={r.docar} editable={editMode} name={`the text of question ${r.no}`} label={`Text of question ${r.no}`} marks={kw(r.no)?.content} pick={pickFor(r.no, 'd')} />}
                            {ask}
                          </>) : (<>
                            {/* Listening: the question under the recording, then the transcript, closed until asked for. */}
                            {ask}
                            {r.doc && (
                              <button className="btn ghost doc-toggle" aria-expanded={docOpen} onClick={() => toggleDoc(`${exam.id}-${r.no}`)}>
                                {docOpen ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />} {docOpen ? 'Hide the transcript' : 'Show the transcript'}
                              </button>
                            )}
                            {r.doc && docOpen && <DocPair key={`doc:${r.doc}`} fr={r.doc} ar={r.docar} editable={editMode} name={`the transcript of question ${r.no}`} label={`Transcript of question ${r.no}`} marks={kw(r.no)?.content} pick={pickFor(r.no, 'd')} listen={!recorded} />}
                          </>)}
                        </div>
                      )}
                      {!examMode && <SameAnswerNote skill={skill} others={sameAnswer.get(`${exam.id}-${r.no}`)} wrong={wrongElse.get(`${exam.id}-${r.no}`)} />}
                      {examMode ? (r.opts ? (
                        <ol className="exam-opts exam-practice" aria-label={`Choices of question ${r.no}`}>
                          {r.opts.map((o, i) => {
                            const right = 'ABCD'[i] === r.letter
                            if (pick === undefined) return (
                              <li key={i}>
                                <button className="practice-opt" onClick={() => choose(r.no, i, right)}>
                                  <span className="opt-letter">{'ABCD'[i]}</span><span lang="fr">{o}</span>
                                </button>
                              </li>
                            )
                            return (
                              <li key={i} className={right ? 'is-correct' : pick === i ? 'is-picked-wrong' : 'is-other'}>
                                <span className="opt-letter">{'ABCD'[i]}</span>
                                {right ? (
                                  <div className="opt-body">
                                    <span lang="fr" className="arg-fr">{o}</span>
                                    <EditableAr key={`ar:${r.fr}`} fr={r.fr} ar={r.ar} name={`question ${r.no}`} />
                                  </div>
                                ) : <span lang="fr">{o}</span>}
                                {right && (
                                  <span className="opt-end">
                                    <SpeakButton text={r.fr} label={`Listen to question ${r.no}`} />
                                    <Check size={16} aria-label={pick === i ? 'correct answer, your choice' : 'correct answer'} className="opt-icon" />
                                  </span>
                                )}
                                {!right && pick === i && <X size={17} aria-label="your choice, wrong" className="opt-icon opt-x" />}
                              </li>
                            )
                          })}
                        </ol>
                      ) : pick === undefined ? (
                        // The choices of this test are not known: the answer on demand.
                        <button className="btn ghost practice-show" onClick={() => choose(r.no, -1, true)}><Eye size={16} aria-hidden="true" /> Show the answer</button>
                      ) : (
                        <ol className="exam-opts" aria-label={`Correct answer of question ${r.no}`}>
                          <li className="is-correct">
                            <span className="opt-letter">{r.letter}</span>
                            <div className="opt-body">
                              <span lang="fr" className="arg-fr">{r.fr}</span>
                              <EditableAr key={`ar:${r.fr}`} fr={r.fr} ar={r.ar} name={`question ${r.no}`} />
                            </div>
                            <span className="opt-end"><Check size={16} aria-label="correct answer" className="opt-icon" /></span>
                          </li>
                        </ol>
                      )) : r.opts && !onlyCorrect ? (
                        <>
                        <SimilarNote opts={r.opts} />
                        <ol className="exam-opts" aria-label={`Choices of question ${r.no}`}>
                          {r.opts.map((o, i) => {
                            const right = 'ABCD'[i] === r.letter
                            const alike = similarChoices(r.opts!).some((p) => p.a === i || p.b === i)
                            return (
                              <li key={i} className={[right && 'is-correct', alike && 'is-similar'].filter(Boolean).join(' ')}>
                                <span className="opt-letter">{'ABCD'[i]}</span>
                                {right ? (
                                  <div className="opt-body">
                                    <EditableFr fr={o} as="span" className="arg-fr" editable={editMode} name={`choice ${'ABCD'[i]} of question ${r.no}`} marks={kw(r.no)?.answer} pick={pickFor(r.no, `o${i}`)} markClass="kw kw-answer" answer={answerStems} />
                                    <EditableAr key={`ar:${r.fr}`} fr={r.fr} ar={r.ar} name={`question ${r.no}`} />
                                    {hasAnswerWord(o) && <AnswerWordNote skill={skill} />}
                                  </div>
                                ) : hasAnswerWord(o) ? (
                                  <div className="opt-body">
                                    <EditableFr fr={o} as="span" editable={editMode} name={`choice ${'ABCD'[i]} of question ${r.no}`} pick={pickFor(r.no, `o${i}`)} markClass="kw kw-answer" answer={answerStems} />
                                    <AnswerWordNote skill={skill} />
                                  </div>
                                ) : <EditableFr fr={o} as="span" editable={editMode} name={`choice ${'ABCD'[i]} of question ${r.no}`} pick={pickFor(r.no, `o${i}`)} markClass="kw kw-answer" />}
                                {right && (
                                  <span className="opt-end">
                                    {sameButton(r.no)}
                                    <SpeakButton text={r.fr} label={`Listen to question ${r.no}`} />
                                    <Check size={16} aria-label="correct answer" className="opt-icon" />
                                  </span>
                                )}
                              </li>
                            )
                          })}
                        </ol>
                        </>
                      ) : (
                        // The correct answer alone, in the same card as among the choices.
                        <ol className="exam-opts" aria-label={`Correct answer of question ${r.no}`}>
                          <li className="is-correct">
                            <span className="opt-letter">{r.letter}</span>
                            <div className="opt-body">
                              <EditableFr key={`fr:${r.fr}`} fr={r.fr} as="span" className="arg-fr" editable={editMode} name={`the answer of question ${r.no}`} marks={kw(r.no)?.answer} pick={pickFor(r.no, r.opts ? `o${'ABCD'.indexOf(r.letter)}` : 'a')} markClass="kw kw-answer" answer={answerStems} />
                              <EditableAr key={`ar:${r.fr}`} fr={r.fr} ar={r.ar} name={`question ${r.no}`} />
                              {hasAnswerWord(r.fr) && <AnswerWordNote skill={skill} />}
                            </div>
                            <span className="opt-end">
                              {sameButton(r.no)}
                              <SpeakButton text={r.fr} label={`Listen to question ${r.no}`} />
                              <Check size={16} aria-label="correct answer" className="opt-icon" />
                            </span>
                          </li>
                        </ol>
                      )}
                      {openSame === `${exam.id}-${r.no}` && <SameAnswerPanel skill={skill} exams={exams} no={r.no} others={sameAnswer.get(`${exam.id}-${r.no}`) ?? []} wrong={wrongElse.get(`${exam.id}-${r.no}`) ?? []} />}
                      {r.dup && !examMode && <p className="exam-dup"><Repeat size={13} aria-label="Also in" /> {r.dup.replaceAll(',', ', ')}</p>}
                    </div>
                    <input type="checkbox" aria-label={`Question ${r.no} wrong`} checked={wrong} onChange={(e) => setWrong(key(r.no), e.target.checked)} />
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
      {examMode && (
        <>
          {/* The whole test on the page: the result can be asked for under it at any time. */}
          {!current && canShowResult && <p className="exam-show-result">{showResultButton}</p>}
          <ExamResult skill={skill} exam={exam} picks={picks} force={resultFor === String(exam.id)} onAgain={() => { setResultFor(null); setPicks((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !k.startsWith(`${exam.id}-`)))) }} />
        </>
      )}
      {/* One at a time, the question buttons come under the question, and stay within this test. */}
      {current && (
        <nav className="exam-nav exam-qbuttons" aria-label="Questions">
          <button className="btn ghost" disabled={qi === 0} onClick={() => goQ(qi - 1)}>
            <ArrowLeft size={18} aria-hidden="true" /> Previous question
          </button>
          {/* In exam mode, the last question gives the result in place of the next one. */}
          {examMode && canShowResult && qi === visible.length - 1 ? showResultButton : (
            <button className="btn" disabled={qi === visible.length - 1} onClick={() => goQ(qi + 1)}>
              Next question <ArrowRight size={18} aria-hidden="true" />
            </button>
          )}
        </nav>
      )}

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

/** A warning above choices that look alike: which ones, and the words they share. */
function SimilarNote({ opts }: { opts: string[] }) {
  const pairs = similarChoices(opts)
  if (!pairs.length) return null
  return (
    <p className="exam-similar" role="note">
      <TriangleAlert size={17} aria-hidden="true" />
      <span>
        <strong>Similar choices:</strong>{' '}
        {pairs.map((p) => `${'ABCD'[p.a]} and ${'ABCD'[p.b]} (${p.shared.join(', ')})`).join(' · ')}. Read the difference carefully.
        <span className="ar-note" lang="ar" dir="rtl">اختيارات متشابهة: اقرأ الفرق بينها بعناية.</span>
      </span>
    </p>
  )
}

const qLink = (skill: Skill, test: string, no: number) => `${examHref(skill, test)}/${no}`

/**
 * Warnings on the answer: it is also the answer of a different question, or it is a wrong choice in
 * another question. Either way it cannot be chosen by memory.
 */
function SameAnswerNote({ skill, others, wrong }: { skill: Skill; others?: OtherQuestion[]; wrong?: WrongElsewhere[] }) {
  if (!others?.length && !wrong?.length) return null
  return (
    <div className="exam-same-answer" role="note">
      <Split size={17} aria-hidden="true" />
      <div>
        {!!others?.length && <>
          <p><strong>Same answer, different question.</strong> This answer is also the answer of:</p>
          <ul aria-label="Questions with the same answer">
            {others.map((o) => (
              <li key={`${o.test}-${o.no}`}>
                <a href={qLink(skill, o.test, o.no)}>Test {o.test} · Q{o.no}</a>
                {o.q && <> <span lang="fr">« {o.q} »</span></>}
              </li>
            ))}
          </ul>
          <p className="ar-note" lang="ar" dir="rtl">نفس الإجابة لسؤال مختلف: أجب من النص، لا من الذاكرة.</p>
        </>}
        {!!wrong?.length && <>
          <details className="same-wrong">
          <summary className="same-wrong-title"><strong>Correct here, wrong elsewhere</strong> · a wrong choice in {wrong.length} {wrong.length === 1 ? 'question' : 'questions'}</summary>
          <ul aria-label="Questions where this answer is wrong">
            {wrong.map((o) => (
              <li key={`${o.test}-${o.no}`}>
                <a href={qLink(skill, o.test, o.no)}>Test {o.test} · Q{o.no}</a> (choice {o.letter})
                {o.q && <> <span lang="fr">« {o.q} »</span></>}
              </li>
            ))}
          </ul>
          </details>
          <p className="ar-note" lang="ar" dir="rtl">هذه الإجابة صحيحة هنا لكنها خاطئة في سؤال آخر: انتبه.</p>
        </>}
      </div>
    </div>
  )
}

/** Every choice of another question, its correct one marked, and the choice with the same words as this answer. */
function OtherChoices({ skill, exams, test, no, trap }: { skill: Skill; exams: Exam[]; test: string; no: number; trap?: string }) {
  const row = exams.find((e) => String(e.id) === test)?.rows.find((r) => r.no === no)
  if (!row) return null
  return (
    <article className="same-q">
      <p className="same-q-head">
        <a href={qLink(skill, test, no)}>Test {test} · Q{no}</a>
        {row.q && <span className="same-q-text" lang="fr">{row.q}</span>}
      </p>
      {row.opts ? (
        <ol className="exam-opts same-opts" aria-label={`Choices of test ${test} question ${no}`}>
          {row.opts.map((op, i) => {
            const right = 'ABCD'[i] === row.letter, isTrap = 'ABCD'[i] === trap
            return (
              <li key={i} className={[right && 'is-correct', isTrap && 'is-trap'].filter(Boolean).join(' ')}>
                <span className="opt-letter">{'ABCD'[i]}</span>
                <span lang="fr">{op}</span>
                {right && <Check size={16} aria-label="correct answer" className="opt-icon" />}
                {isTrap && <span className="trap-tag"><X size={14} aria-hidden="true" /> wrong here</span>}
              </li>
            )
          })}
        </ol>
      ) : (
        <ol className="exam-opts same-opts" aria-label={`Correct answer of test ${test} question ${no}`}>
          <li className="is-correct"><span className="opt-letter">{row.letter}</span><span lang="fr">{row.fr}</span><Check size={16} aria-label="correct answer" className="opt-icon" /></li>
        </ol>
      )}
    </article>
  )
}

/** Opened by the icon beside the answer: those questions, each with every choice. */
function SameAnswerPanel({ skill, exams, no, others, wrong }: { skill: Skill; exams: Exam[]; no: number; others: OtherQuestion[]; wrong: WrongElsewhere[] }) {
  return (
    <section className="same-panel" aria-label={`Questions with the same answer as question ${no}`}>
      {!!others.length && <p className="same-group">Same answer, different question</p>}
      {others.map((o) => <OtherChoices key={`s${o.test}-${o.no}`} skill={skill} exams={exams} test={o.test} no={o.no} />)}
      {!!wrong.length && <p className="same-group is-wrong">Correct here, wrong there</p>}
      {wrong.map((o) => <OtherChoices key={`w${o.test}-${o.no}`} skill={skill} exams={exams} test={o.test} no={o.no} trap={o.letter} />)}
    </section>
  )
}

/** In exam mode, once every question with choices is answered: the score of the whole test. */
function ExamResult({ skill, exam, picks, force, onAgain }: { skill: Skill; exam: Exam; picks: Record<string, number>; force: boolean; onAgain: () => void }) {
  const scored = exam.rows.filter((r) => r.opts)
  const pick = (no: number) => picks[`${exam.id}-${no}`] ?? -1
  // Shown when asked for with the button: a question left out counts as not correct.
  const finished = scored.length > 0 && force
  const box = useRef<HTMLElement>(null)
  const was = useRef(finished)
  useEffect(() => {
    if (finished && !was.current) box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    was.current = finished
  }, [finished])
  if (!finished) return null
  const right = (r: Exam['rows'][number]) => 'ABCD'[pick(r.no)] === r.letter
  const ptsOf = pointsOf
  const good = scored.filter(right)
  const points = good.reduce((s, r) => s + ptsOf(r.no), 0)
  const most = scored.reduce((s, r) => s + ptsOf(r.no), 0)
  const band = bandOf(points)
  const nclc = nclcOf(skill, points)
  const missed = scored.filter((r) => pick(r.no) >= 0 && !right(r))
  const skipped = scored.filter((r) => pick(r.no) < 0)
  return (
    <section ref={box} className="exam-result" aria-label="Test result">
      <h2><GraduationCap size={22} aria-hidden="true" /> Result <span lang="ar" dir="rtl">النتيجة</span></h2>
      <div className="result-stats">
        <p><strong>{good.length} / {scored.length}</strong><span>correct</span></p>
        <p><strong>{Math.round((good.length / scored.length) * 100)}%</strong><span>score</span></p>
        <p><strong>{points} / {most}</strong><span>TCF points</span></p>
        <p><strong>{band}</strong><span>level</span></p>
        <p><strong>{nclc}</strong><span>NCLC</span></p>
      </div>
      <table className="result-levels">
        <thead><tr><th scope="col">Level</th><th scope="col">Correct</th><th scope="col">Points</th></tr></thead>
        <tbody>
          {LEVELS.map((l) => {
            const rows = scored.filter((r) => r.no >= l.from && r.no <= l.to)
            if (!rows.length) return null
            const ok = rows.filter(right).length
            return <tr key={l.level}><th scope="row">{l.level}</th><td>{ok} / {rows.length}</td><td>{ok * l.pts} / {rows.length * l.pts}</td></tr>
          })}
        </tbody>
      </table>
      {missed.length > 0 && (
        <p className="result-missed">
          <span>Wrong answers:</span>{' '}
          {missed.map((r) => <a key={r.no} className="tag" href={qLink(skill, String(exam.id), r.no)}>Q{r.no}</a>)}
        </p>
      )}
      {skipped.length > 0 && (
        <p className="result-missed">
          <span>Not answered:</span>{' '}
          {skipped.map((r) => <a key={r.no} className="tag" href={qLink(skill, String(exam.id), r.no)}>Q{r.no}</a>)}
        </p>
      )}
      <p className="muted small">The points follow the TCF scale (699 in all); the level and NCLC are an estimate.</p>
      <button className="btn" onClick={() => { onAgain(); window.scrollTo(0, 0) }}>
        <RotateCcw size={16} aria-hidden="true" /> Start again
      </button>
    </section>
  )
}

/** Under a choice with an answer word: that word was only ever in correct answers. */
function AnswerWordNote({ skill }: { skill: Skill }) {
  return (
    <a className="aw-note" href={`${examHref(skill, '').slice(0, -1)}/words`} title="Words only ever in correct answers · كلمات لم تأتِ إلا في إجابات صحيحة">
      <KeyRound size={13} aria-hidden="true" /> Answer word: select this answer
      <span lang="ar" dir="rtl">اختر هذه الإجابة</span>
    </a>
  )
}
