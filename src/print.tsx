// Printing: a button that builds a plain sheet, shown only on paper, and opens the print dialog.
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { Printer } from 'lucide-react'

export function PrintButton({ label, sheet, disabled }: { label: string; sheet: () => ReactNode; disabled?: boolean }) {
  const [open, setOpen] = useState(false)

  // The sheet stays until the next action on the page: phones return from print() before the
  // preview is drawn, so removing it earlier could print an empty page.
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', close, true)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', close, true)
    }
  }, [open])

  const onPrint = () => {
    flushSync(() => setOpen(true))
    window.print()
  }
  return (
    <>
      <button className="btn ghost" onClick={onPrint} disabled={disabled}><Printer size={18} aria-hidden="true" /> {label}</button>
      {open && createPortal(<div className="print-sheet">{sheet()}</div>, document.body)}
    </>
  )
}

/** A French line with the chosen translations. */
export function PrintLine({ fr, ar, en, showAr, showEn }: { fr: ReactNode; ar: string; en?: string; showAr: boolean; showEn: boolean }) {
  return (
    <>
      <p lang="fr">{fr}</p>
      {showAr && <p lang="ar" dir="rtl">{ar}</p>}
      {showEn && en && <p className="ps-en" lang="en">{en}</p>}
    </>
  )
}
