// Select a word anywhere in a test, and a small card says whether it is only ever in correct answers:
// in all its forms, and exactly as written. From there it can be added to the Answer words, or searched.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, KeyRound, Plus, Search, Trash2, X } from 'lucide-react'
import { examHref } from '../lib'
import type { Exam } from '../types'
import type { Skill } from './marks'
import { WORD } from './examKeywords'
import { parseTerms, searchIndex, searchWords, type Result } from './wordSearch'
import { addedId, answerMarks, exactForm, exactUses, keptWords, parseAdded, removedId } from './answerWords'
import { setEdit, useEditValues } from './edits'

/** Where the words are, in the page: the card scrolls with them. */
type Found = { text: string; top: number; bottom: number; left: number }

/** The words selected on the page, when they are one to four words outside a field. */
function selected(): Found | null {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null
  const text = sel.toString().trim().replace(/[.,;:!?«»"()]+$/g, '').replace(/^[«»"(]+/, '').trim()
  const words = text.match(WORD) ?? []
  if (!words.length || words.length > 4 || text.length > 60) return null
  const node = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement
  if (!node || node.closest('input, textarea, [contenteditable="true"], .sel-lookup')) return null
  const rect = sel.getRangeAt(0).getBoundingClientRect()
  if (!rect.width && !rect.height) return null
  return { text, top: rect.top + window.scrollY, bottom: rect.bottom + window.scrollY, left: rect.left + window.scrollX + rect.width / 2 }
}

function verdict(r: Result) {
  if (!r.questions) return <span className="ws-verdict is-mixed">In no choice</span>
  if (!r.wrong) return <span className="ws-verdict is-right"><Check size={14} aria-hidden="true" /> Only in correct answers</span>
  if (!r.right) return <span className="ws-verdict is-wrong"><X size={14} aria-hidden="true" /> Only in wrong choices</span>
  return <span className="ws-verdict is-mixed">In both</span>
}

export default function SelectionLookup({ skill, exams }: { skill: Skill; exams: Exam[] }) {
  const [found, setFound] = useState<Found | null>(null)
  const timer = useRef<number>(undefined)
  useEffect(() => {
    // After the selection stops changing, also on phones where it is dragged by its handles.
    const onChange = () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setFound(selected()), 350)
    }
    const hide = () => setFound(null)
    document.addEventListener('selectionchange', onChange)
    window.addEventListener('hashchange', hide)
    window.addEventListener('resize', hide)
    return () => {
      window.clearTimeout(timer.current)
      document.removeEventListener('selectionchange', onChange)
      window.removeEventListener('hashchange', hide)
      window.removeEventListener('resize', hide)
    }
  }, [])

  const rows = useMemo(() => searchIndex(exams), [exams])
  const value = useEditValues()
  const added = parseAdded(value(addedId(skill)))
  const removedRaw = value(removedId(skill)) ?? ''
  const removed = useMemo(() => parseAdded(removedRaw), [removedRaw])
  const kept = useMemo(() => { const k = keptWords(exams, removed); return [...k.singles, ...k.pairs] }, [exams, removed])
  const auto = useMemo(() => answerMarks(kept), [kept])
  if (!found) return null

  const terms = parseTerms(found.text)
  if (!terms.length) return null
  const results = searchWords(rows, terms)
  // One word: its result. Several: the choices that have all of them.
  const all = results[results.length - 1]
  const one = (found.text.match(WORD) ?? []).length === 1
  const form = one ? exactForm(found.text) : ''
  const exact = one ? exactUses(exams, form) : undefined
  const isAdded = one && added.includes(form)
  const inList = isAdded || auto(found.text).some(Boolean)
  const canAdd = one && !inList && !!exact && exact.right.length > 0 && exact.wrong === 0
  // Taking it off: the word added by hand, and the found words or pairs the selection has.
  const remove = () => {
    if (isAdded) setEdit(addedId(skill), added.filter((f) => f !== form).join('|'))
    const hits = kept.filter((w) => answerMarks([w])(found.text).some(Boolean)).map((w) => w.word)
    if (hits.length) setEdit(removedId(skill), [...removed, ...hits].join('|'))
  }
  const width = 350
  const left = Math.max(8, Math.min(document.documentElement.clientWidth - width - 8, found.left - width / 2))
  // Under the words, or over them when there is no room below.
  const below = found.bottom - window.scrollY + 240 < window.innerHeight
  const top = below ? found.bottom + 8 : Math.max(window.scrollY + 8, found.top - 248)

  return (
    // Pressing in the card keeps the words selected.
    <div className="sel-lookup" role="dialog" aria-label={`${found.text} in the choices`} style={{ top, left, width }} onMouseDown={(e) => e.preventDefault()}>
      <div className="sel-head">
        <strong lang="fr">{found.text}</strong>
        <button className="icon-btn" aria-label="Close" onClick={() => setFound(null)}><X size={16} aria-hidden="true" /></button>
      </div>
      <p className="sel-line">
        {verdict(all)}
        <span className="muted small">{all.questions} question{all.questions === 1 ? '' : 's'} · <b className="is-right">{all.right}</b> correct · <b className="is-wrong">{all.wrong}</b> wrong{one ? ', all forms' : ', together'}</span>
      </p>
      {exact && (exact.right.length > 0 || exact.wrong > 0) && (
        <p className="sel-line muted small">Exactly as written: {exact.right.length} correct · {exact.wrong} wrong</p>
      )}
      <p className="sel-line">
        {inList
          ? <span className="ws-verdict is-right"><KeyRound size={14} aria-hidden="true" /> Already in Answer words</span>
          : <span className="ws-verdict is-wrong"><X size={14} aria-hidden="true" /> Not in Answer words</span>}
      </p>
      <div className="sel-actions">
        {inList && <button className="btn ghost sel-remove" onClick={remove}><Trash2 size={15} aria-hidden="true" /> Remove from Answer words</button>}
        {canAdd && <button className="btn" onClick={() => setEdit(addedId(skill), [...added, form].join('|'))}><Plus size={15} aria-hidden="true" /> Add to Answer words</button>}
        <a className="btn ghost" href={`${examHref(skill, 'search')}/${encodeURIComponent(found.text)}`}><Search size={15} aria-hidden="true" /> Word search</a>
      </div>
    </div>
  )
}
