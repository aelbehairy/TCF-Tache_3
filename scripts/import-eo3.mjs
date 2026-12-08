// Builds the Oral Tâche 3 subjects from the source spreadsheet.
// Run: node scripts/import-eo3.mjs   (reads sources/Sujets_Expression_Orale_B1_FR_AR.xlsx, writes src/data/eo-tache3.json)
import { readFileSync, writeFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'

const FILE = 'Sujets_Expression_Orale_B1_FR_AR.xlsx'
const OUT = new URL('../src/data/eo-tache3.json', import.meta.url)
const HEADER = ['N°', 'Sujet (Français)', 'ترجمة الموضوع (بالعربية)', '3 Avantages (Français - B1)', '3 مزايا (بالعربية)', '3 Inconvénients (Français - B1)', '3 عيوب (بالعربية)', 'Exemple concret (Français - B1)', 'مثال تطبيقي (بالعربية)']

/** Reads one file of a zip archive (an xlsx is a zip), using its central directory. */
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
const text = (xml) => [...xml.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1])).join('')

function rows(file) {
  const buf = readFileSync(file)
  const sharedXml = unzip(buf, 'xl/sharedStrings.xml')
  const shared = sharedXml ? [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => text(m[1])) : []
  const sheet = unzip(buf, 'xl/worksheets/sheet1.xml')
  if (!sheet) throw new Error('no first sheet')
  return [...sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) => {
    const row = []
    for (const c of r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const [, col, attrs, body = ''] = c
      const type = /t="(\w+)"/.exec(attrs)?.[1]
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
      row[col.charCodeAt(0) - 65] = (type === 's' ? shared[+v] : type === 'inlineStr' ? text(body) : v !== undefined ? decode(v) : '') ?? ''
    }
    return row
  })
}

const clean = (s) => s.replace(/\s+/g, ' ').replace(/\s+([?!:;»])/g, ' $1').replace(/«\s+/g, '« ').trim()
/** "1. …\n2. …\n3. …" → the three items, without their numbers. */
function items(cell, where) {
  const list = cell.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => clean(l.replace(/^\d+\s*[.)-]\s*/, '')))
  if (list.length !== 3) throw new Error(`${where}: expected 3 items, found ${list.length}`)
  return list
}

const [head, ...body] = rows(new URL(`../sources/${FILE}`, import.meta.url))
if (HEADER.some((h, i) => head[i]?.trim() !== h)) throw new Error(`unexpected columns: ${JSON.stringify(head)}`)

const subjects = body.filter((r) => r.some((c) => c?.trim())).map((r, i) => {
  const number = Number(r[0])
  if (number !== i + 1) throw new Error(`row ${i + 2}: number ${r[0]}, expected ${i + 1}`)
  const id = `eo3-${String(number).padStart(2, '0')}`
  for (const [col, name] of [[1, 'subject'], [2, 'subject (ar)'], [7, 'example'], [8, 'example (ar)']]) {
    if (!r[col]?.trim()) throw new Error(`${id}: empty ${name}`)
  }
  const side = (frCol, arCol, kind) => {
    const fr = items(r[frCol], `${id} ${kind}`)
    const ar = items(r[arCol], `${id} ${kind} (ar)`)
    return fr.map((t, k) => ({ id: `${id}-${kind}-${k + 1}`, fr: t, ar: ar[k] }))
  }
  return {
    id,
    number,
    title: { fr: clean(r[1]), ar: clean(r[2]) },
    pour: side(3, 4, 'pour'),
    contre: side(5, 6, 'contre'),
    example: { fr: clean(r[7]), ar: clean(r[8]) },
  }
})

const data = {
  schemaVersion: 1,
  meta: {
    source: { work: FILE.replace(/\.xlsx$/, '').replace(/_/g, ' '), note: 'Spreadsheet provided by the user: subject, 3 advantages, 3 disadvantages and a concrete example, in French (level B1) with an Arabic translation.' },
  },
  subjects,
}
writeFileSync(OUT, JSON.stringify(data, null, 2) + '\n')
console.log(`✓ ${subjects.length} Oral Tâche 3 subjects → src/data/eo-tache3.json`)
