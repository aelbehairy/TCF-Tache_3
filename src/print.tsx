// Printing: a button that builds a plain sheet, shown only on paper, and opens the print dialog.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { FileDown, Loader2, Printer } from 'lucide-react'

/**
 * The sheet as a PDF file, downloaded at once. Each block (`.ps-item`, `.ps-word`, `.ps-block`) is drawn by the browser, so
 * the Arabic stays right, and goes whole on an A4 page: a block is never cut between two pages.
 * The two libraries load only now: the site does not get heavier.
 */
async function downloadPdf(sheet: HTMLElement, name: string) {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas-pro')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const page = { w: 210, h: 297, margin: 12 }
  const width = page.w - 2 * page.margin
  let y = page.margin
  for (const block of sheet.querySelectorAll<HTMLElement>('.ps-item, .ps-word, .ps-block')) {
    const canvas = await html2canvas(block, { scale: 1.6, backgroundColor: '#ffffff', logging: false })
    let w = width, h = (canvas.height * width) / canvas.width
    // Taller than a page: made smaller to fit.
    const room = page.h - 2 * page.margin
    if (h > room) { w = (w * room) / h; h = room }
    if (y + h > page.h - page.margin && y > page.margin) { doc.addPage(); y = page.margin }
    doc.addImage(canvas.toDataURL('image/jpeg', 0.8), 'JPEG', page.margin, y, w, h)
    y += h + 2
  }
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.setTextColor(120)
    doc.text(`${i} / ${pages}`, page.w / 2, page.h - 5, { align: 'center' })
  }
  doc.save(`${name}.pdf`)
}

/** The sheet, saved as a PDF file named `pdf` that downloads at once. */
export function PdfButton({ label, sheet, disabled, pdf }: { label: string; sheet: () => ReactNode; disabled?: boolean; pdf: string }) {
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!busy || !box.current) return
    let done = false
    // The sheet is drawn off the screen first, with its fonts ready.
    document.fonts.ready
      .then(() => downloadPdf(box.current!, pdf))
      .then(() => setFailed(false), () => setFailed(true))
      .finally(() => { if (!done) setBusy(false) })
    return () => { done = true }
  }, [busy, pdf])
  return (
    <>
      <button className="btn ghost" onClick={() => setBusy(true)} disabled={disabled || busy} aria-busy={busy}>
        {busy ? <Loader2 size={18} aria-hidden="true" className="spin" /> : <FileDown size={18} aria-hidden="true" />} {busy ? 'Preparing the PDF…' : label}
      </button>
      {failed && <span className="small" role="alert">The PDF could not be made. Use Print, then Save as PDF.</span>}
      {busy && createPortal(<div ref={box} className="pdf-sheet" aria-hidden="true">{sheet()}</div>, document.body)}
    </>
  )
}

export function PrintButton({ label, sheet, disabled, pdf }: { label: string; sheet: () => ReactNode; disabled?: boolean; pdf?: string }) {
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
    // The browser names the PDF after the page title.
    const title = document.title
    if (pdf) {
      document.title = pdf
      window.addEventListener('afterprint', () => { document.title = title }, { once: true })
    }
    window.print()
  }
  return (
    <>
      <button className="btn ghost" onClick={onPrint} disabled={disabled} title={pdf ? 'Choose “Save as PDF” in the print window' : undefined}>
        {pdf ? <FileDown size={18} aria-hidden="true" /> : <Printer size={18} aria-hidden="true" />} {label}
      </button>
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
