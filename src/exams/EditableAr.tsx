// A text with a pencil button to correct it in place: an Arabic translation, or (in edit mode) the French itself.
import { useEffect, useRef, useState, type ElementType } from 'react'
import { Pencil } from 'lucide-react'
import { MAX_LENGTH, frEditId, setEdit, useEdit } from './edits'
import { SpeakButton } from '../shared'
import Marked, { wordCount, type Picker } from './Marked'

/** One line, or several lines kept as they are (a text read or heard): there Enter starts a new line. */
const clean = (s: string, multiline: boolean) =>
  multiline ? s.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n') : s.replace(/\s+/g, ' ').trim()

function useDraft(id: string, original: string, multiline: boolean) {
  const { edited, localOnly } = useEdit(id)
  const [draft, setDraft] = useState<string | null>(null)
  const pencil = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const editing = draft !== null
  const wasEditing = useRef(false)
  const text = edited ?? original

  // The keyboard follows: into the box when it opens, back to the pencil when it closes.
  useEffect(() => {
    if (editing) {
      box.current?.focus()
      box.current?.setSelectionRange(box.current.value.length, box.current.value.length)
    } else if (wasEditing.current) pencil.current?.focus()
    wasEditing.current = editing
  }, [editing])

  const save = () => {
    const next = clean(draft ?? '', multiline)
    if (!next) return
    if (next !== text) setEdit(id, next === original ? '' : next)
    setDraft(null)
  }
  return { edited, localOnly, draft, setDraft, pencil, box, editing, text, save, revert: () => { setEdit(id, ''); setDraft(null) } }
}

type Draft = ReturnType<typeof useDraft>

function EditForm({ d, lang, label, revertLabel, multiline }: { d: Draft; lang: 'ar' | 'fr'; label: string; revertLabel: string; multiline: boolean }) {
  const dir = lang === 'ar' ? 'rtl' : 'ltr'
  return (
    <form className={lang === 'ar' ? 'ar-form' : 'ar-form fr-form'} dir={dir} onSubmit={(e) => { e.preventDefault(); d.save() }}>
      <textarea
        ref={d.box}
        className="field"
        lang={lang}
        dir={dir}
        rows={multiline ? 8 : 2}
        maxLength={MAX_LENGTH}
        aria-label={label}
        value={d.draft ?? ''}
        onChange={(e) => d.setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') d.setDraft(null)
          // Several lines: Enter is a new line, Ctrl or ⌘ + Enter saves.
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && (!multiline || e.metaKey || e.ctrlKey)) { e.preventDefault(); d.save() }
        }}
      />
      <div className="ar-form-buttons" dir="rtl">
        <button className="btn" type="submit" disabled={!(d.draft ?? '').trim()}>حفظ</button>
        <button className="btn ghost" type="button" onClick={() => d.setDraft(null)}>إلغاء</button>
        {d.edited && <button className="btn ghost" type="button" onClick={d.revert}>{revertLabel}</button>}
      </div>
    </form>
  )
}

/** `fr` is the sentence being translated, `ar` its original translation, `prefix` a text shown before it. */
export default function EditableAr({ fr, ar, name, prefix = '', multiline = false }: { fr: string; ar: string; name: string; prefix?: string; multiline?: boolean }) {
  const d = useDraft(fr, ar, multiline)
  if (d.editing) return <EditForm d={d} lang="ar" label={`Arabic translation of ${name}`} revertLabel="الترجمة الأصلية" multiline={multiline} />
  return (
    <div className={`ar-line ${multiline ? 'is-multiline' : ''}`} dir="rtl">
      <p className="ar" lang="ar" dir="rtl">{prefix}{d.text}</p>
      <button ref={d.pencil} className={`icon-btn edit-ar ${d.edited ? 'is-edited' : ''}`} onClick={() => d.setDraft(d.text)} aria-label={`Edit the translation of ${name}${d.edited ? ' (edited)' : ''}`} title={d.edited ? 'معدّلة · Edited' : 'تعديل الترجمة · Edit'}>
        <Pencil size={16} aria-hidden="true" />
      </button>
      {d.edited && d.localOnly && <span className="small muted ar-local" role="status">محفوظة على هذا الجهاز فقط</span>}
    </div>
  )
}

/**
 * French text that can be corrected: the pencil shows only in edit mode, the correction shows always.
 * A correction belongs to the original text, so it shows everywhere that text is used.
 */
export function EditableFr({ fr, name, editable, as: Tag = 'p', className = '', multiline = false, marks, markClass = 'kw kw-content', pick, answer, ...rest }: {
  fr: string; name: string; editable: boolean; as?: ElementType; className?: string; multiline?: boolean; role?: string; 'aria-label'?: string
  /** Key words to highlight in the text. */
  marks?: Set<string>; markClass?: string
  /** The words highlighted by hand, and what a tap does. */
  pick?: Picker
  /** The answer words and pairs, shown in red. */
  answer?: (text: string) => boolean[]
}) {
  const d = useDraft(frEditId(fr), fr, multiline)
  if (d.editing) return <EditForm d={d} lang="fr" label={`French text of ${name}`} revertLabel="النص الأصلي" multiline={multiline} />
  return (
    <Tag className={`${className} ${d.edited ? 'is-edited-fr' : ''}`.trim()} lang="fr" {...rest}>
      <Marked text={d.text} words={marks} className={markClass} pick={pick} answer={answer} />
      {editable && (
        <button ref={d.pencil} className={`icon-btn edit-ar edit-fr ${d.edited ? 'is-edited' : ''}`} onClick={() => d.setDraft(d.text)} aria-label={`Edit the French of ${name}${d.edited ? ' (edited)' : ''}`} title={d.edited ? 'معدّل · Edited' : 'تعديل النص · Edit'}>
          <Pencil size={15} aria-hidden="true" />
        </button>
      )}
    </Tag>
  )
}

const MARKS = [['A', 'B', 'C', 'D'], ['أ', 'ب', 'ج', 'د']]
/** Where the choices A, B, C (and D) start, in this order, or nothing when the text has no such list. */
function choiceStarts(s: string) {
  for (const letters of MARKS) {
    const at: number[] = []
    let from = 0
    for (const l of letters) {
      const m = new RegExp(`(?:^|\\s)(${l})${at.length ? '\\s?[.),?:]?' : '\\s?[.):]'}\\s`, 'u').exec(s.slice(from))
      if (!m) break
      const i = from + m.index + m[0].indexOf(m[1])
      at.push(i)
      from = i + 1
    }
    if (at.length >= 3) return at
  }
  return []
}
/** Each choice of a list A–D on its own line. */
const choiceLines = (s: string) => {
  const at = choiceStarts(s)
  return at.length ? [s.slice(0, at[0]), ...at.map((i, n) => s.slice(i, at[n + 1]))].join('\n') : s
}
const paragraphs = (s: string, choices = false) => s.split('\n').flatMap((l) => (choices ? choiceLines(l) : l).split('\n')).map((l) => l.trim()).filter(Boolean)

/**
 * A text read or heard with its Arabic: each French paragraph beside its translation on a wide
 * screen, and the translation right under it on a phone. When the paragraphs do not line up the two
 * texts are shown whole. In edit mode, or while the translation is being corrected, the texts are
 * shown whole too, each with its pencil.
 */
export function DocPair({ fr, ar, name, editable, label, marks, pick, listen = true }: { fr: string; ar?: string; name: string; editable: boolean; label?: string; marks?: Set<string>; pick?: Picker; listen?: boolean }) {
  const frEdit = useEdit(frEditId(fr))
  const d = useDraft(fr, ar ?? '', true)
  const frText = frEdit.edited ?? fr
  const whole = !ar || editable || d.editing

  // The choices A–D on their own rows when both texts have them, else the paragraphs as written.
  let fp = paragraphs(frText, true), ap = paragraphs(d.text, true)
  if (fp.length !== ap.length) { fp = paragraphs(frText); ap = paragraphs(d.text) }
  const rows = !whole && fp.length === ap.length ? fp.map((f, i) => [f, ap[i]]) : [[frText, d.text]]
  return (
    <div className={`doc-pair ${whole ? 'is-whole' : ''} ${ar ? '' : 'is-fr-only'}`.trim()} role="region" aria-label={label}>
      <div className="doc-tools">
        {listen && <SpeakButton text={frText} label={`Listen to ${name}`}>Listen</SpeakButton>}
        {ar && !whole && (
          <button ref={d.pencil} className={`icon-btn edit-ar ${d.edited ? 'is-edited' : ''}`} onClick={() => d.setDraft(d.text)} aria-label={`Edit the translation of ${name}${d.edited ? ' (edited)' : ''}`} title={d.edited ? 'معدّلة · Edited' : 'تعديل الترجمة · Edit'}>
            <Pencil size={16} aria-hidden="true" />
          </button>
        )}
        {ar && !whole && d.edited && d.localOnly && <span className="small muted ar-local" role="status" dir="rtl">محفوظة على هذا الجهاز فقط</span>}
      </div>
      {whole ? (
        <div className="doc-row">
          <EditableFr fr={fr} as="div" className="doc-fr" multiline editable={editable} name={name} marks={marks} pick={pick} />
          {ar && (d.editing
            ? <EditForm d={d} lang="ar" label={`Arabic translation of ${name}`} revertLabel="الترجمة الأصلية" multiline />
            : <div className="doc-ar-box"><EditableAr fr={fr} ar={ar} multiline name={name} /></div>)}
        </div>
      ) : rows.map(([f, a], i) => (
        <div className="doc-row" key={i}>
          <p className={`doc-fr ${frEdit.edited ? 'is-edited-fr' : ''}`.trim()} lang="fr"><Marked text={f} words={marks} className="kw kw-content" pick={pick} offset={rows.slice(0, i).reduce((n, [p]) => n + wordCount(p), 0)} /></p>
          <p className="doc-ar" lang="ar" dir="rtl">{a}</p>
        </div>
      ))}
    </div>
  )
}
