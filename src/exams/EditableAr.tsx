// An Arabic translation with a pencil button to correct it in place.
import { useEffect, useRef, useState } from 'react'
import { Pencil } from 'lucide-react'
import { MAX_LENGTH, setEdit, useEdit } from './edits'

/** `fr` is the sentence being translated, `ar` its original translation, `prefix` a text shown before it. */
export default function EditableAr({ fr, ar, name, prefix = '' }: { fr: string; ar: string; name: string; prefix?: string }) {
  const { edited, localOnly } = useEdit(fr)
  const [draft, setDraft] = useState<string | null>(null)
  const pencil = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const editing = draft !== null
  const wasEditing = useRef(false)
  const text = edited ?? ar

  // The keyboard follows: into the box when it opens, back to the pencil when it closes.
  useEffect(() => {
    if (editing) {
      box.current?.focus()
      box.current?.setSelectionRange(box.current.value.length, box.current.value.length)
    } else if (wasEditing.current) pencil.current?.focus()
    wasEditing.current = editing
  }, [editing])

  const save = () => {
    const next = (draft ?? '').replace(/\s+/g, ' ').trim()
    if (!next) return
    if (next !== text) setEdit(fr, next === ar ? '' : next)
    setDraft(null)
  }

  if (!editing) {
    return (
      <div className="ar-line" dir="rtl">
        <p className="ar" lang="ar" dir="rtl">{prefix}{text}</p>
        <button ref={pencil} className={`icon-btn edit-ar ${edited ? 'is-edited' : ''}`} onClick={() => setDraft(text)} aria-label={`Edit the translation of ${name}${edited ? ' (edited)' : ''}`} title={edited ? 'معدّلة · Edited' : 'تعديل الترجمة · Edit'}>
          <Pencil size={16} aria-hidden="true" />
        </button>
        {edited && localOnly && <span className="small muted ar-local" role="status">محفوظة على هذا الجهاز فقط</span>}
      </div>
    )
  }
  return (
    <form className="ar-form" dir="rtl" onSubmit={(e) => { e.preventDefault(); save() }}>
      <textarea
        ref={box}
        className="field"
        rows={2}
        maxLength={MAX_LENGTH}
        aria-label={`Arabic translation of ${name}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setDraft(null)
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); save() }
        }}
      />
      <div className="ar-form-buttons">
        <button className="btn" type="submit" disabled={!draft.trim()}>حفظ</button>
        <button className="btn ghost" type="button" onClick={() => setDraft(null)}>إلغاء</button>
        {edited && <button className="btn ghost" type="button" onClick={() => { setEdit(fr, ''); setDraft(null) }}>الترجمة الأصلية</button>}
      </div>
    </form>
  )
}
