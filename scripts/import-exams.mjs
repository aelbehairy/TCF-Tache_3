// Copies the reading and listening answers out of the old one-file app, unchanged.
// Run: node scripts/import-exams.mjs [path to html]   (default: sources/exam.html)
import { readFileSync, writeFileSync } from 'node:fs'

const from = process.argv[2] ?? new URL('../sources/exam.html', import.meta.url)
const html = readFileSync(from, 'utf8')

/** The array is on one line, as plain JSON, so it is parsed and never executed. */
function grab(name) {
  const line = html.split('\n').find((l) => l.startsWith(`const ${name} = `))
  if (!line) throw new Error(`${name} not found`)
  return JSON.parse(line.slice(`const ${name} = `.length).trim().replace(/;$/, ''))
}

const counts = {}
for (const [key, name] of [['reading', 'READING_DATA'], ['listening', 'LISTENING_DATA']]) {
  const exams = grab(name)
  writeFileSync(new URL(`../src/data/exam-${key}.json`, import.meta.url), JSON.stringify(exams, null, 1) + '\n')
  counts[key] = exams.reduce((n, e) => n + e.rows.length, 0)
  console.log(`✓ ${key}: ${exams.length} tests, ${counts[key]} answers`)
}
writeFileSync(new URL('../src/data/exam-counts.json', import.meta.url), JSON.stringify(counts, null, 2) + '\n')
