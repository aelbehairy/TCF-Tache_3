// Builds the B2–C2 question banks from the two source PDFs.
// Run: node scripts/import-qcm.mjs   (reads sources/*.pdf, writes src/data/qcm-reading.json and qcm-listening.json)
import { writeFileSync } from 'node:fs'
import { pdfPages } from './pdf-text.mjs'

const SRC = new URL('../sources/', import.meta.url)
const CE_PDF = 'Comprehension ecrite B2 C1 C2 avec traduction.pdf'
const CO_PDF = 'TCF_CO_B2_C1_C2_sans_doublons.pdf'

const AR = /[؀-ۿﭐ-﷿ﹰ-﻿]/
const MARK_ONLY = /^[ً-ٰٟ\s]+$/
const LIGATURES = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', 'ﬅ': 'st', 'ﬆ': 'st' }
const fr = (s) => s.replace(/[ﬀ-ﬆ]/g, (c) => LIGATURES[c] ?? c).replace(/\s*？/g, ' ?').replace(/\s+/g, ' ').trim()

/** The PDF stores Arabic in visual order with presentation forms: turn a visual line back into logical text. */
function arabicLine(visual) {
  let s = [...visual].reverse().join('').normalize('NFKC')
  s = s.replace(/[()[\]«»]/g, (c) => ({ '(': ')', ')': '(', '[': ']', ']': '[', '«': '»', '»': '«' })[c])
  // Latin words and numbers keep their left-to-right order.
  s = s.replace(/[A-Za-z0-9](?:[A-Za-z0-9 .,:%/'’-]*[A-Za-z0-9])?/g, (r) => [...r].reverse().join(''))
  return s.replace(/\s+/g, ' ').trim()
}
/**
 * A translation is drawn as pieces, left to right; diacritics can split a visual line into several pieces.
 * The piece with ✅ ends the first visual line (✅ sits at its right edge); any later pieces form the next line.
 */
function arabicText(pieces) {
  const mark = pieces.findIndex((p) => p.includes('✅'))
  const groups = mark < 0 || mark === pieces.length - 1 ? [pieces] : [pieces.slice(0, mark + 1), pieces.slice(mark + 1)]
  // Pieces split inside a word (at a diacritic), so they join without a space.
  return groups.map((g) => arabicLine(g.map((p) => p.trim()).join(''))).join(' ').replace(/\s+/g, ' ').trim()
}

/** Wrapped lines become paragraphs: a short line ending a sentence closes its paragraph. */
function paragraphs(lines) {
  const max = Math.max(...lines.map((l) => l.length))
  const out = []
  let cur = ''
  for (const l of lines) {
    cur = cur ? `${cur} ${l.trim()}` : l.trim()
    if (l.trim().length < max - 14 && /[.!?»:…"”)]$/.test(l.trim())) { out.push(fr(cur)); cur = '' }
  }
  if (cur) out.push(fr(cur))
  return out.join('\n')
}

function options(lines, where) {
  const opts = []
  for (const l of lines) {
    const m = l.match(/^([A-D])\.\s*(.*)$/)
    if (m && m[1].charCodeAt(0) - 65 === opts.length) opts.push(m[2])
    else if (opts.length) opts[opts.length - 1] += ' ' + l.trim()
    else throw new Error(`${where}: text before option A: ${l}`)
  }
  if (opts.length !== 4) throw new Error(`${where}: ${opts.length} options`)
  const answer = opts.findIndex((o) => /✓/.test(o))
  if (answer < 0 || opts.filter((o) => /✓/.test(o)).length !== 1) throw new Error(`${where}: no single ✓`)
  return { options: opts.map((o) => fr(o.replace(/✓/g, ''))), answer }
}

/* ------------------------------------------------------------- reading */
function reading() {
  const lines = pdfPages(new URL(CE_PDF, SRC)).flat()
  const start = lines.findIndex((l) => /^Niveau B2 \(\d+ questions\)/.test(l))
  const questions = []
  let i = start
  const isHeader = (l, n) => new RegExp(`^${n}(B2|C1|C2)`).test(l)
  while (i < lines.length) {
    const n = questions.length + 1
    while (i < lines.length && !isHeader(lines[i], n)) i++
    if (i >= lines.length) break
    const level = lines[i].match(/^\d+(B2|C1|C2)/)[1]
    // Header: number + level + question, then the Arabic "N times" label, possibly over several lines.
    const head = []
    head.push(lines[i].replace(/^\d+(B2|C1|C2)/, ''))
    i++
    while (!/^Apparue dans/.test(lines[i])) head.push(lines[i++])
    const question = fr(head.map((l) => l.replace(/[؀-ۿﭐ-﻿][؀-ۿﭐ-﻿\s\d]*$/, '')).join(' '))
    let tests = lines[i++].replace(/^Apparue dans\s*:\s*/, '')
    while (/^[·\s]*T\d{2}-Q\d+/.test(lines[i])) tests += ' ' + lines[i++]
    const body = []
    while (!/^A\.\s/.test(lines[i])) body.push(lines[i++])
    const opts = []
    while (i < lines.length && !AR.test(lines[i]) && !isHeader(lines[i], n + 1) && !/^Niveau (B2|C1|C2)/.test(lines[i])) opts.push(lines[i++])
    const ar = []
    while (i < lines.length && !isHeader(lines[i], n + 1) && !/^Niveau (B2|C1|C2)/.test(lines[i])) ar.push(lines[i++])
    const answerAr = arabicText(ar).replace(/^✅?\s*ترجمة الإجابة\s*:\s*/, '').replace(/\s*✅$/, '')
    questions.push({
      id: `ce-${String(n).padStart(3, '0')}`,
      level,
      n,
      tests: [...tests.matchAll(/T(\d{2})-Q(\d+)/g)].map((t) => `${t[1]}-${t[2]}`),
      question,
      text: paragraphs(body.filter((l) => !MARK_ONLY.test(l))),
      ...options(opts, `CE ${n}`),
      answerAr,
    })
  }
  return questions
}

/* ----------------------------------------------------------- listening */
function splitQuestion(t) {
  const q = t.lastIndexOf('?')
  if (q < 0 || q < t.length - 220) return { text: t, question: '' }
  const before = t.slice(0, q)
  const ends = [...before.matchAll(/[.!?…»]\s+(?=[A-ZÀ-ÖØ-Ýa-zà-ÿ'’«])/g)]
  const start = ends.length ? ends[ends.length - 1].index + ends[ends.length - 1][0].length : 0
  const question = t.slice(start, q + 1).trim()
  if (question.length > 220 || start === 0) return { text: t, question: '' }
  return { text: t.slice(0, start).trim(), question }
}

function listening() {
  const lines = pdfPages(new URL(CO_PDF, SRC)).flat()
    .filter((l) => !/^TCF — Compréhension orale ·/.test(l) && !/^Page \d+$/.test(l) && !/^Niveau (C2|C1|B2) — /.test(l))
  const questions = []
  for (let i = 0; i < lines.length; i++) {
    const h = lines[i].match(/^(C2|C1|B2) · Question (\d+)$/)
    if (!h) continue
    const [, level, num] = h
    const c = lines[++i].match(/^×(\d+)\s*\(Tests? ([\d, ]+)\)$/)
    if (!c) throw new Error(`CO ${level}-${num}: no count line: ${lines[i]}`)
    i++
    const body = []
    while (!/^A\.\s/.test(lines[i])) body.push(lines[i++])
    const opts = []
    while (i < lines.length && !/^(C2|C1|B2) · Question \d+$/.test(lines[i])) opts.push(lines[i++])
    i--
    const { text, question } = splitQuestion(fr(body.join(' ')))
    const tests = c[2].split(',').map((t) => String(+t).padStart(2, '0'))
    if (tests.length !== +c[1]) throw new Error(`CO ${level}-${num}: ×${c[1]} but ${tests.length} tests`)
    questions.push({ id: `co-${level.toLowerCase()}-${num.padStart(3, '0')}`, level, n: +num, tests, question, text, ...options(opts, `CO ${level}-${num}`) })
  }
  return questions
}

const meta = (work, note, questions) => ({
  source: { work, note },
  levels: Object.fromEntries(['B2', 'C1', 'C2'].map((l) => [l, questions.filter((q) => q.level === l).length])),
})
const ce = reading()
const co = listening()
writeFileSync(new URL('../src/data/qcm-reading.json', import.meta.url), JSON.stringify({
  schemaVersion: 1,
  meta: meta(CE_PDF, 'Source PDF provided by the user: B2–C2 reading questions from 40 tests, duplicates removed, with the correct answer and its Arabic translation.', ce),
  questions: ce,
}, null, 1) + '\n')
writeFileSync(new URL('../src/data/qcm-listening.json', import.meta.url), JSON.stringify({
  schemaVersion: 1,
  meta: meta(CO_PDF, 'Source PDF provided by the user: B2–C2 listening questions from 40 tests, duplicates removed, with an automatic transcript and the correct answer.', co),
  questions: co,
}, null, 1) + '\n')
console.log(`✓ reading: ${ce.length} questions ${JSON.stringify(meta('', '', ce).levels)}`)
console.log(`✓ listening: ${co.length} questions ${JSON.stringify(meta('', '', co).levels)}`)
