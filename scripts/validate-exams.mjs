// Validates the reading and listening answers before every build. Run: npm run validate
import { readFileSync } from 'node:fs'

const load = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), 'utf8'))
const counts = load('exam-counts')
const errors = []
for (const skill of ['reading', 'listening']) {
  const exams = load(`exam-${skill}`)
  const ids = new Set()
  for (const e of exams) {
    const where = `${skill} ${e.id}`
    if (!/^[0-9A-Za-z]+$/.test(String(e.id)) || ids.has(String(e.id))) errors.push(`${where}: bad or duplicate id`)
    ids.add(String(e.id))
    if (e.rows.length !== 39) errors.push(`${where}: expected 39 rows, found ${e.rows.length}`)
    e.rows.forEach((r, i) => {
      if (r.no !== i + 1) errors.push(`${where}: question ${r.no} out of order`)
      if (!/^[A-D—]$/.test(r.letter)) errors.push(`${where} q${r.no}: bad letter "${r.letter}"`)
      for (const k of ['fr', 'ar']) if (typeof r[k] !== 'string' || !r[k].trim()) errors.push(`${where} q${r.no}: missing ${k}`)
      if ((r.q !== undefined || r.qar !== undefined) && [r.q, r.qar].some((x) => typeof x !== 'string' || !x.trim())) errors.push(`${where} q${r.no}: q and qar go together`)
      if (r.doc !== undefined && (typeof r.doc !== 'string' || !r.doc.trim())) errors.push(`${where} q${r.no}: empty text`)
      if (r.docar !== undefined && (typeof r.docar !== 'string' || !r.docar.trim() || !r.doc)) errors.push(`${where} q${r.no}: docar needs a text and doc`)
      if (typeof r.dup !== 'string') errors.push(`${where} q${r.no}: dup must be text`)
      if (r.opts !== undefined) {
        if (!Array.isArray(r.opts) || r.opts.length !== 4 || r.opts.some((o) => typeof o !== 'string' || !o.trim())) errors.push(`${where} q${r.no}: opts must be 4 choices`)
        else if (r.opts['ABCD'.indexOf(r.letter)] !== r.fr) errors.push(`${where} q${r.no}: choice ${r.letter} is not the answer text`)
      }
    })
  }
  const total = exams.reduce((n, e) => n + e.rows.length, 0)
  if (counts[skill] !== total) errors.push(`exam-counts.json: ${skill} is ${counts[skill]}, should be ${total}`)
}
if (errors.length) {
  console.error(`✗ exam data has ${errors.length} problem(s):\n  - ` + errors.join('\n  - '))
  process.exit(1)
}
console.log(`✓ exam data OK — ${counts.reading} reading and ${counts.listening} listening answers`)
