// The correct answers of the tests, test by test, each with its Arabic translation: printed or saved as PDF.
// The corrections made on the site (French or Arabic) are used.
import type { ReactNode } from 'react'
import type { Exam } from '../types'
import type { Skill } from './marks'
import { frEditId, useEditValues } from './edits'
import { examName } from './Exams'
import { levelOf } from './examScore'
import { addedId, answerMarks, keptWords, parseAdded, removedId } from './answerWords'
import { WORD } from './examKeywords'

const TITLE: Record<Skill, string> = { reading: 'Compréhension écrite', listening: 'Compréhension orale' }
/** Rows a block: a block goes whole on a page, so a test is one page. */
const ROWS = 39

/** The answer words of a text in bold: the words only ever in correct answers (the Answer words page). */
function Bolded({ text, hit }: { text: string; hit: (t: string) => boolean[] }) {
  const h = hit(text)
  const out: ReactNode[] = []
  let last = 0
  let i = 0
  for (const m of text.matchAll(WORD)) {
    if (h[i]) {
      out.push(text.slice(last, m.index), <strong key={m.index} className="ps-aw">{m[0]}</strong>)
      last = m.index! + m[0].length
    }
    i++
  }
  out.push(text.slice(last))
  return <>{out}</>
}

/** exams: the tests to print; all: every test of the section, where the answer words are found. */
export default function AnswerKeySheet({ skill, exams, all = exams }: { skill: Skill; exams: Exam[]; all?: Exam[] }) {
  const value = useEditValues()
  // As on the test pages: the found words without those taken off by hand, with those added by hand.
  const k = keptWords(all, parseAdded(value(removedId(skill)) ?? ''))
  const hit = answerMarks([...k.singles, ...k.pairs, ...parseAdded(value(addedId(skill)) ?? '').map((f) => ({ word: f, form: f, forms: [f], uses: [], exact: true }))])
  return (
    <>
      {/* One test is one page, its name on the table; several have a first page saying what they are. */}
      {exams.length > 1 && (
        <div className="ps-item">
          <p className="ps-cat">{TITLE[skill]} · Correct answers · {exams.length} tests</p>
          <h2 lang="fr">Les bonnes réponses</h2>
          <p lang="ar" dir="rtl">الإجابات الصحيحة لكل اختبار مع ترجمتها</p>
          <p className="ps-note">Words in <strong>bold</strong>: words only ever in correct answers · الكلمات بالخط العريض لا تأتي إلا في إجابات صحيحة</p>
        </div>
      )}
      {exams.map((e) => {
        const rows = e.rows.map((r) => {
          const fr = r.opts?.['ABCD'.indexOf(r.letter)] ?? r.fr
          return { no: r.no, letter: r.letter, fr: value(frEditId(fr)) ?? fr, ar: value(r.fr) ?? r.ar }
        })
        const blocks: (typeof rows)[] = []
        for (let i = 0; i < rows.length; i += ROWS) blocks.push(rows.slice(i, i + ROWS))
        return blocks.map((part, b) => (
          <table key={`${e.id}-${b}`} className="ps-block ps-table ps-key">
            <caption lang="fr">{examName(e)}{blocks.length > 1 && <span className="ps-n"> · Q{part[0].no}–{part[part.length - 1].no}</span>}</caption>
            <thead><tr><th>Q</th><th></th><th>Réponse</th><th lang="ar" dir="rtl">الترجمة</th></tr></thead>
            <tbody>
              {part.map((r) => (
                <tr key={r.no}>
                  <td className="ps-num">{r.no}<small> {levelOf(r.no)}</small></td>
                  <td className="ps-num"><strong>{r.letter}</strong></td>
                  <td lang="fr"><Bolded text={r.fr} hit={hit} /></td>
                  <td lang="ar" dir="rtl">{r.ar}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))
      })}
    </>
  )
}
