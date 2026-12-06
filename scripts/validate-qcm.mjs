// Validates the B2–C2 question banks (src/data/qcm-*.json) before every build. Run: npm run validate
import { readFileSync } from 'node:fs'

const load = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), 'utf8'))
const errors = []
const err = (m) => errors.push(m)
const text = (v, where) => { if (typeof v !== 'string' || !v.trim()) err(`${where}: missing text`) }
const LEVELS = ['B2', 'C1', 'C2']
const AR = /[؀-ۿ]/
const BROKEN = /[ﭐ-﷿ﹰ-﻿\0�]/ // Arabic presentation forms, NUL or replacement characters

const summary = []
for (const [skill, prefix, testRe] of [['reading', 'ce-', /^\d{2}-\d{1,2}$/], ['listening', 'co-', /^\d{2}$/]]) {
  const d = load(`qcm-${skill}`)
  if (d.schemaVersion !== 1) err(`${skill}: schemaVersion must be 1`)
  text(d.meta?.source?.work, `${skill}.meta.source.work`)
  text(d.meta?.source?.note, `${skill}.meta.source.note`)
  const ids = new Set()
  for (const q of d.questions) {
    const w = `${skill} ${q.id}`
    if (typeof q.id !== 'string' || !q.id.startsWith(prefix) || ids.has(q.id)) err(`${w}: bad or duplicate id`)
    ids.add(q.id)
    if (!LEVELS.includes(q.level)) err(`${w}: bad level "${q.level}"`)
    if (!Array.isArray(q.tests) || !q.tests.length || q.tests.some((t) => !testRe.test(t))) err(`${w}: bad tests list`)
    if (skill === 'reading') text(q.question, `${w}.question`)
    else if (typeof q.question !== 'string') err(`${w}: question must be text (it may be empty)`)
    text(q.text, `${w}.text`)
    if (!Array.isArray(q.options) || q.options.length !== 4) err(`${w}: expected 4 options`)
    else q.options.forEach((o, i) => text(o, `${w}.options[${i}]`))
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) err(`${w}: answer must be 0 to 3`)
    if (skill === 'reading' && !(typeof q.answerAr === 'string' && AR.test(q.answerAr))) err(`${w}: missing Arabic answer`)
    for (const v of [q.question, q.text, ...(q.options ?? []), q.answerAr ?? '']) if (BROKEN.test(v)) err(`${w}: damaged characters`)
    if (/[✓✅]/.test([q.question, q.text, ...(q.options ?? []), q.answerAr ?? ''].join(' '))) err(`${w}: leftover check mark`)
  }
  for (const l of LEVELS) {
    const n = d.questions.filter((q) => q.level === l).length
    if (d.meta.levels?.[l] !== n) err(`${skill}: meta.levels.${l} is ${d.meta.levels?.[l]}, should be ${n}`)
  }
  summary.push(`${d.questions.length} ${skill}`)
}
if (errors.length) {
  console.error(`✗ question banks have ${errors.length} problem(s):\n  - ` + errors.join('\n  - '))
  process.exit(1)
}
console.log(`✓ question banks OK — ${summary.join(' and ')} questions`)
