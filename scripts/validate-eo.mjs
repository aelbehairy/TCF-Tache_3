// Validates the speaking-section files before every build. Run: npm run validate
import { readFileSync } from 'node:fs'

const load = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), 'utf8'))
const t2 = load('eo-tache2')
const qs = load('eo-questions')
const ot = load('eo-outils')
const t3 = load('eo-tache3')
const counts = load('eo-counts')
const errors = []
const err = (m) => errors.push(m)

const str = (v, where) => { if (typeof v !== 'string' || !v.trim()) err(`${where}: missing or empty text`) }
const tri = (o, where) => ['fr', 'ar', 'en'].forEach((l) => str(o?.[l], `${where}.${l}`))
const list = (v, where) => (Array.isArray(v) ? v : (err(`${where}: must be a list`), []))
const page = (v, where) => { if (!Number.isInteger(v) || v < 1) err(`${where}: sourcePage must be a page number`) }
const ids = new Set()
const id = (v, prefix) => {
  if (typeof v !== 'string' || !/^[a-z0-9-]+$/.test(v) || !v.startsWith(prefix)) err(`bad id "${v}" (expected ${prefix}…)`)
  if (ids.has(v)) err(`duplicate id ${v}`)
  ids.add(v)
}
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const level = (q) => { if (!LEVELS.includes(q.level)) err(`${q.id}: level must be one of ${LEVELS.join(', ')}`) }
const siteMark = (o, langs, where) => langs.forEach((l) => { if (o?.addedBy?.[l] !== 'site') err(`${where}: addedBy.${l} must be "site"`) })

// Every string in every file: no blanks, no emoji or invisible characters, no broken lam-alef.
const walk = (v, where) => {
  if (typeof v === 'string') {
    if (!v.trim()) err(`${where}: empty string`)
    if (/[​-‏‪-‮⁠﻿️⃣�]/u.test(v)) err(`${where}: invisible or damaged character`)
    if (/[\u{1F000}-\u{1FAFF}✂-➰●]/u.test(v)) err(`${where}: leftover emoji or bullet`)
    if (/األ|اإل|اآل|اال/.test(v)) err(`${where}: broken lam-alef in "${v}"`)
    if (/[ﭐ-﷿ﹰ-ﻼ]/.test(v)) err(`${where}: Arabic presentation form`)
    if (/\s{2,}|^\s|\s$/.test(v)) err(`${where}: stray spaces`)
  } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`)
}
for (const [name, d] of Object.entries({ 'eo-tache2': t2, 'eo-questions': qs, 'eo-outils': ot })) {
  if (!Number.isInteger(d.schemaVersion)) err(`${name}: schemaVersion missing`)
  for (const k of ['author', 'work', 'note']) str(d.meta?.source?.[k], `${name}.meta.source.${k}`)
  list(d.meta?.review, `${name}.meta.review`)
  walk(d, name)
}

/* ------------------------------------------------------------ eo-tache3 */
// Imported from a spreadsheet by scripts/import-eo3.mjs: French and Arabic only.
if (!Number.isInteger(t3.schemaVersion)) err('eo-tache3: schemaVersion missing')
for (const k of ['work', 'note']) str(t3.meta?.source?.[k], `eo-tache3.meta.source.${k}`)
walk(t3, 'eo-tache3')
const AR = /[؀-ۿ]/
const bi = (o, where) => { str(o?.fr, `${where}.fr`); str(o?.ar, `${where}.ar`); if (o?.ar && !AR.test(o.ar)) err(`${where}.ar: not Arabic`); if (o?.fr && AR.test(o.fr)) err(`${where}.fr: contains Arabic`) }
list(t3.subjects, 'eo-tache3.subjects').forEach((s, i) => {
  id(s.id, 'eo3-')
  if (s.number !== i + 1 || s.id !== `eo3-${String(i + 1).padStart(2, '0')}`) err(`${s.id}: number ${s.number}, expected ${i + 1}`)
  bi(s.title, `${s.id}.title`)
  bi(s.example, `${s.id}.example`)
  for (const kind of ['pour', 'contre']) {
    const items = list(s[kind], `${s.id}.${kind}`)
    if (items.length !== 3) err(`${s.id}.${kind}: expected 3 items, found ${items.length}`)
    items.forEach((a) => { id(a.id, `${s.id}-${kind}-`); bi(a, a.id) })
  }
})

/* ------------------------------------------------------------ eo-tache2 */
const qCats = new Set(list(qs.categories, 'eo-questions.categories').map((c) => c.id))
const cats = new Set(t2.categories.map((c) => c.id))
if (cats.size !== t2.categories.length) err('eo-tache2: duplicate category id')
t2.categories.forEach((c) => {
  tri(c, `category ${c.id}`)
  str(c.icon, `category ${c.id}.icon`)
  if (!qCats.has(c.relatedQuestions)) err(`category ${c.id}: unknown relatedQuestions "${c.relatedQuestions}"`)
  if (!cats.has(c.relatedQuestions)) err(`category ${c.id}: relatedQuestions has no name in eo-tache2`)
})
const sources = new Map(t2.evidenceSources.map((s) => [s.id, s]))
t2.evidenceSources.forEach((s) => {
  for (const k of ['site', 'label', 'url', 'date', 'dateKind', 'covers']) str(s[k], `evidence source ${s.id}.${k}`)
  if (!/^https:\/\//.test(s.url ?? '')) err(`evidence source ${s.id}: url must start with https://`)
})
const script = (s, where) => {
  for (const k of ['introduction', 'conclusion']) {
    for (const l of ['fr', 'ar']) str(s[k]?.[l], `${where}.${k}.${l}`)
    siteMark(s[k], ['ar'], `${where}.${k}`)
  }
  if (list(s.questions, `${where}.questions`).length !== 10) err(`${where}: expected 10 questions, found ${s.questions?.length}`)
  s.questions.forEach((q) => { id(q.id, `${s.id}-q`); tri(q, q.id); level(q); siteMark(q, ['ar', 'en'], q.id); if (q.easy !== undefined && q.easy !== true) err(`${q.id}: easy must be true or absent`) })
  const easy = s.questions.filter((q) => q.easy).length
  if (easy < 3 || easy > 5) err(`${where}: expected 3 to 5 easy questions, found ${easy}`)
}
t2.subjects.forEach((s, i) => {
  const w = `subject ${s.id}`
  id(s.id, `eo2-${String(i + 1).padStart(2, '0')}-`)
  if (s.number !== i + 1) err(`${w}: number ${s.number} out of order`)
  if (!cats.has(s.category)) err(`${w}: unknown category "${s.category}"`)
  list(s.alsoIn, `${w}.alsoIn`).forEach((c) => { if (!cats.has(c) || c === s.category) err(`${w}: bad alsoIn "${c}"`) })
  if (s.relatedQuestions !== undefined && !qCats.has(s.relatedQuestions)) err(`${w}: unknown relatedQuestions "${s.relatedQuestions}"`)
  page(s.sourcePage, w)
  tri(s.title, `${w}.title`)
  if (s.title?.addedBy !== 'site') err(`${w}.title: addedBy must be "site"`)
  tri(s.scenario, `${w}.scenario`)
  siteMark(s.scenario, ['ar', 'en'], `${w}.scenario`)
  script(s, w)
  list(s.variants, `${w}.variants`).forEach((v) => {
    id(v.id, `${s.id}-v`)
    if (!cats.has(v.category)) err(`${v.id}: unknown category`)
    page(v.sourcePage, v.id)
    script(v, v.id)
  })
  list(s.review, `${w}.review`)
  const p = s.priority
  if (p) {
    if (!['reported', 'recommended'].includes(p.type)) err(`${w}: bad priority type`)
    list(p.evidence, `${w}.evidence`).forEach((e) => { if (!sources.has(e.source)) err(`${w}: unknown evidence source "${e.source}"`); str(e.reportedAs, `${w}.reportedAs`) })
    if (p.type === 'reported') {
      // prepmontcfca.com and tcf-canada.ca print the same lists, so they count as one site.
      const sites = new Set(p.evidence.map((e) => sources.get(e.source)?.site).map((s2) => (s2 === 'prepmontcfca.com' ? 'tcf-canada.ca' : s2)))
      if (sites.size < 2) err(`${w}: "reported" needs evidence from at least 2 different sites`)
      str(p.coverage, `${w}.coverage`)
    } else tri(p.reason, `${w}.reason`)
  }
})
const scripts = t2.subjects.reduce((n, s) => n + 1 + s.variants.length, 0)
if (scripts !== t2.meta.pdfEntries) err(`eo-tache2: ${scripts} scripts, but the PDF has ${t2.meta.pdfEntries} entries`)
cats.forEach((c) => { if (!t2.subjects.some((s) => s.category === c || s.alsoIn.includes(c))) err(`category ${c} has no subject`) })

/* --------------------------------------------------------- eo-questions */
qs.categories.forEach((c) => tri(c, `question category ${c.id}`))
qs.questions.forEach((q) => {
  id(q.id, `eoq-${q.category}-`)
  if (!qCats.has(q.category)) err(`${q.id}: unknown category`)
  page(q.sourcePage, q.id)
  tri(q, q.id)
  level(q)
  siteMark(q, ['en'], q.id)
})

/* ------------------------------------------------------------ eo-outils */
ot.sections.forEach((s) => {
  id(s.id, '')
  tri(s, `section ${s.id}`)
  for (const k of ['hint', 'hintAr']) str(s[k], `section ${s.id}.${k}`)
  page(s.sourcePage, s.id)
  list(s.review, `section ${s.id}.review`)
  siteMark(s, ['ar', 'en'], `section ${s.id}`)
  list(s.templates, `section ${s.id}.templates`).forEach((t) => { id(t.id, `eot-${s.id}-`); tri(t, t.id); page(t.sourcePage, t.id); siteMark(t, ['ar', 'en'], t.id); str(t.translation?.ar, `${t.id}.translation.ar`); siteMark(t.translation, ['ar'], `${t.id}.translation`) })
})
const templates = ot.sections.reduce((n, s) => n + s.templates.length, 0)

/* ------------------------------------------------------------ eo-counts */
const prep = load('prep')
const prepAr = load('prep-ar')
const prepIds = prep.parts.flatMap((p) => p.groups.flatMap((g) => g.questions.map((q) => q.id)))
for (const id of prepIds) if (!/[؀-ۿ]/.test(prepAr[id]?.a ?? '')) err(`prep-ar.json: ${id} has no Arabic translation`)
for (const id of Object.keys(prepAr)) if (!prepIds.includes(id)) err(`prep-ar.json: unknown id ${id}`)
const real = { prepQuestions: prep.parts.reduce((n, p) => n + p.groups.reduce((m, g) => m + g.questions.length, 0), 0), subjects: t2.subjects.length, t3Subjects: t3.subjects.length, questions: qs.questions.length, templates, steps: ot.sections.length }
for (const [k, n] of Object.entries(real)) if (counts[k] !== n) err(`eo-counts.json: ${k} is ${counts[k]}, should be ${n}`)

if (errors.length) {
  console.error(`✗ speaking data has ${errors.length} problem(s):\n  - ` + errors.join('\n  - '))
  process.exit(1)
}
console.log(`✓ speaking data OK — ${real.subjects} subjects (${scripts} scripts), ${real.questions} questions, ${templates} templates, ${ids.size} unique ids`)
