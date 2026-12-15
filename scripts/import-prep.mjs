// Builds the "Préparation TCF" corrected test from the source Word document.
// Run: node scripts/import-prep.mjs   (reads sources/TCF_Canada_Test_Corrige.docx, writes src/data/prep.json)
import { readFileSync, writeFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'

const FILE = 'TCF_Canada_Test_Corrige.docx'
const OUT = new URL('../src/data/prep.json', import.meta.url)
const PART_IDS = ['grammaire', 'conjugaison', 'questions', 'vocabulaire', 'erreurs', 'ecrit']

/** Reads one file of a zip archive (a docx is a zip), using its central directory. */
function unzip(buf, name) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (end < 0) throw new Error('not a zip file')
  let p = buf.readUInt32LE(end + 16)
  for (let i = buf.readUInt16LE(end + 10); i > 0; i--) {
    const method = buf.readUInt16LE(p + 10)
    const size = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extra = buf.readUInt16LE(p + 30)
    const comment = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    if (buf.toString('utf8', p + 46, p + 46 + nameLen) === name) {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
      const data = buf.subarray(start, start + size)
      if (method === 0) return data.toString('utf8')
      if (method === 8) return inflateRawSync(data).toString('utf8')
      throw new Error(`${name}: unsupported compression ${method}`)
    }
    p += 46 + nameLen + extra + comment
  }
  return null
}

const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&')
const clean = (s) => s.split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).filter(Boolean).join('\n')

/** The paragraphs of the document: style and text (line breaks kept as \n). */
function paragraphs(file) {
  const xml = unzip(readFileSync(file), 'word/document.xml')
  if (!xml) throw new Error('no word/document.xml')
  return [...xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)].map((m) => {
    const style = /<w:pStyle w:val="([^"]+)"/.exec(m[1])?.[1] ?? ''
    let text = ''
    for (const t of m[1].matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:br\/>|<w:tab\/>/g)) {
      text += t[1] !== undefined ? decode(t[1]) : t[0] === '<w:br/>' ? '\n' : ' '
    }
    return { style, text: clean(text) }
  }).filter((p) => p.text)
}

const words = (s) => s.match(/[\p{L}\p{N}’'-]+|[^\s\p{L}\p{N}’'-]/gu) ?? []
/**
 * The part of the answer that differs from the question (the filled blank or the correction), as
 * [start, end] character offsets in the answer; none when the two sentences share too little.
 */
function changed(question, answer) {
  const q = words(question.replace(/^Corrigez\s*:\s*/, '').replace(/^Remplacez[^:]*:\s*/, '').replace(/\s*\((?:Addition|Opposition|Cause|Conséquence|Concession)\)\s*$/, '').replace(/\(\p{L}+\)\s*/gu, ''))
    .filter((w) => !/^_+$/.test(w))
  const a = words(answer)
  let pre = 0
  while (pre < a.length && pre < q.length && a[pre] === q[pre]) pre++
  let suf = 0
  while (suf < a.length - pre && suf < q.length - pre && a[a.length - 1 - suf] === q[q.length - 1 - suf]) suf++
  if (pre + suf < 2 || pre + suf >= a.length) return undefined
  // Map word positions back to characters.
  let at = 0
  const spans = a.map((w) => {
    const s = answer.indexOf(w, at)
    at = s + w.length
    return [s, at]
  })
  return [spans[pre][0], spans[a.length - 1 - suf][1]]
}

const ps = paragraphs(new URL(`../sources/${FILE}`, import.meta.url))
if (ps[0].style !== 'Title') throw new Error('the first paragraph should be the title')
const meta = { title: ps[0].text, titleAr: ps[1].text, intro: ps[2].text }

const parts = []
let group
let q
for (let i = 3; i < ps.length; i++) {
  const { style, text } = ps[i]
  if (style === 'Heading1') {
    const m = /^(\d)\.\s*(.+?)\s*\((\d+) points\)$/.exec(text)
    if (!m) throw new Error(`unexpected part heading: ${text}`)
    const ar = ps[++i].text
    if (!/[؀-ۿ]/.test(ar)) throw new Error(`part ${m[1]}: no Arabic title`)
    group = { questions: [] }
    parts.push({ id: PART_IDS[+m[1] - 1], number: +m[1], title: { fr: m[2], ar }, points: +m[3], groups: [group] })
  } else if (style === 'Heading2') {
    const part = parts.at(-1)
    group = { title: text, questions: [] }
    if (part.groups[0].questions.length === 0 && !part.groups[0].title) part.groups[0] = group
    else part.groups.push(group)
  } else if (/^Réponse\b/.test(text)) {
    q.answer = text.replace(/^Réponse\s*/, '')
  } else if (/^الشرح/.test(text)) {
    q.explanation = text.replace(/^الشرح\s*/, '')
  } else {
    const m = /^(\d+)\.\s*([\s\S]+)$/.exec(text)
    if (!m || !parts.length) throw new Error(`unexpected paragraph: ${text}`)
    const part = parts.at(-1)
    q = { id: `prep-${part.number}-${m[1].padStart(2, '0')}`, n: +m[1], question: m[2] }
    group.questions.push(q)
  }
}

let total = 0
for (const part of parts) {
  for (const g of part.groups) {
    for (const x of g.questions) {
      if (!x.answer || !x.explanation) throw new Error(`${x.id}: missing answer or explanation`)
      const mark = changed(x.question, x.answer)
      if (mark) x.mark = mark
      total++
    }
  }
}
if (parts.length !== 6) throw new Error(`expected 6 parts, found ${parts.length}`)
if (parts.reduce((s, p) => s + p.points, 0) !== 100) throw new Error('the points should add up to 100')

writeFileSync(OUT, JSON.stringify({
  schemaVersion: 1,
  meta: {
    ...meta,
    source: { work: FILE.replace(/\.docx$/, '').replace(/_/g, ' '), note: 'Word document provided by the user: an admission test with the corrected answers and explanations in Arabic.' },
  },
  parts,
}, null, 2) + '\n')
console.log(`✓ ${total} questions in ${parts.length} parts → src/data/prep.json`)
