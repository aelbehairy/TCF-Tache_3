// Validates src/data/topics.json before every build. Run: npm run validate
import { readFileSync } from 'node:fs'

const data = JSON.parse(readFileSync(new URL('../src/data/topics.json', import.meta.url), 'utf8'))
const errors = []
const err = (m) => errors.push(m)
const LANGS = ['fr', 'ar', 'en']
const tri = (o, where) => LANGS.forEach((l) => { if (typeof o?.[l] !== 'string' || !o[l].trim()) err(`${where}: missing "${l}"`) })

const cats = new Set(data.categories.map((c) => c.id))
const sources = new Map(data.evidenceSources.map((s) => [s.id, s]))
const ids = new Set()
const argIds = new Set()

if (data.topics.length !== 78) err(`expected 78 topics, found ${data.topics.length}`)
data.topics.forEach((t, i) => {
  const w = `topic ${t.id ?? i}`
  if (!/^[a-z0-9-]+$/.test(t.id ?? '')) err(`${w}: id must be lowercase letters, digits and dashes`)
  if (ids.has(t.id)) err(`${w}: duplicate id`)
  ids.add(t.id)
  if (t.number !== i + 1) err(`${w}: number ${t.number} out of order (expected ${i + 1})`)
  if (!cats.has(t.category)) err(`${w}: unknown category "${t.category}"`)
  for (const k of ['sourcePage', 'bodyPage', 'pdfPage']) if (!Number.isInteger(t[k])) err(`${w}: ${k} must be an integer`)
  tri(t.title, `${w} title`)
  tri(t.summary, `${w} summary`)
  for (const side of ['pour', 'contre']) {
    if (!Array.isArray(t[side]) || t[side].length === 0) err(`${w}: no ${side} arguments`)
    ;(t[side] ?? []).forEach((a, j) => {
      tri(a, `${w} ${side}[${j}]`)
      if (argIds.has(a.id)) err(`${w}: duplicate argument id ${a.id}`)
      argIds.add(a.id)
    })
  }
  const p = t.priority
  if (p) {
    if (!['reported', 'recommended'].includes(p.type)) err(`${w}: bad priority type`)
    for (const e of p.evidence ?? []) if (!sources.has(e.source)) err(`${w}: unknown evidence source "${e.source}"`)
    if (p.type === 'reported') {
      const sites = new Set((p.evidence ?? []).map((e) => sources.get(e.source)?.site))
      if (sites.size < 2) err(`${w}: "reported" needs evidence from at least 2 different sites`)
      if (!p.coverage) err(`${w}: reported priority needs "coverage"`)
    }
    if (p.type === 'recommended') tri(p.reason, `${w} priority.reason`)
  }
})

if (errors.length) {
  console.error(`✗ topics.json has ${errors.length} problem(s):\n  - ` + errors.join('\n  - '))
  process.exit(1)
}
const n = data.topics.reduce((s, t) => s + t.pour.length + t.contre.length, 0)
console.log(`✓ topics.json OK — ${data.topics.length} topics, ${n} arguments, ${ids.size} unique ids`)
