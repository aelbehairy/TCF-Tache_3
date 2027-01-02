import { test as base, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const load = (n) => JSON.parse(readFileSync(new URL(`../src/data/${n}.json`, import.meta.url), 'utf8'))
const t2 = load('eo-tache2')
const qs = load('eo-questions')
const ot = load('eo-outils')
// The tests the site shows: Free tests 1 and 2 and the old 41 are hidden, also from each "also in" list.
const HIDDEN = new Set(['F1', 'F2', '41'])
const shown = (n) => load(n).filter((e) => !HIDDEN.has(String(e.id))).map((e) => ({ ...e, rows: e.rows.map((r) => ({ ...r, dup: r.dup && r.dup.split(',').filter((d) => !HIDDEN.has(d.split('-')[0])).join(',') })) }))
const exams = { lecture: shown('exam-reading'), ecoute: shown('exam-listening') }
// The reading bank as the site shows it: the PDF's questions, then each B2–C2 question of the tests it does not have, once.
function readingBank() {
  const bank = load('qcm-reading').questions
  const known = new Set(bank.flatMap((q) => q.tests.map((t) => t.replace(/^0+(?=\d)/, ''))))
  const added = new Map()
  let n = 1000
  for (const e of exams.lecture) for (const r of e.rows) {
    const here = `${e.id}-${r.no}`, answer = 'ABCD'.indexOf(r.letter)
    if (r.no < 20 || !r.opts || !r.q || !r.doc || answer < 0 || known.has(here)) continue
    const others = (r.dup ? r.dup.split(',') : []).map((d) => d.split('>')[0]).filter(Boolean)
    const key = [here, ...others].sort().join(' ')
    if (others.some((o) => known.has(o)) || added.has(key)) continue
    added.set(key, { id: `ce-t${here}`, level: r.no >= 36 ? 'C2' : r.no >= 30 ? 'C1' : 'B2', n: n++, tests: [here, ...others], question: r.q, text: r.doc, options: r.opts, answer, answerAr: r.ar })
  }
  return [...bank, ...added.values()]
}
const topics = load('topics').topics
const KEY = 'tcf-tache3:v1'
// The exam options: which questions in the Filter panel, how they look in the View panel.
// Opens the right panel when closed and gives its tick box, or its radio button for the two views.
const STOP = new Set('a à au aux avec ce ces cet cette d de des du elle elles en est et il ils je l la le les leur leurs lui m ma mais me mes moi mon n ne nos notre nous on ou où par pas pour plus qu que qui s sa se ses son sont sur t ta te tes toi ton tu un une vos votre vous y être avoir ont été fait faire peut doit sans dans ni très bien tout tous toute toutes même autre autres afin entre chez lors dont si comme car donc aussi encore déjà quand alors cela ça celui celle ceux celles'.split(' '))
const stems = (s) => new Set(s.replace(/[’']/g, ' ').split(/[^\p{L}\p{N}]+/u).map((w) => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.slice(0, 6)))
const similar = (opts) => opts.some((a, i) => opts.some((b, j) => j > i && [...stems(a)].filter((w) => stems(b).has(w)).length >= 2))

async function option(page, name) {
  const filter = /Wrong only|Important only|Similar choices only|New only|Repeated only|Repeated in later tests/.test(String(name))
  const button = page.locator('.exam-bar').getByRole('button', { name: filter ? /^Filter/ : /^View/ })
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click()
  const role = /All questions|One by one/.test(String(name)) ? 'radio' : 'checkbox'
  return page.getByRole('group', { name: filter ? 'Filters' : 'View options' }).getByRole(role, { name })
}
/** Turns an exam option on or off, then closes the panel. */
async function toggle(page, name) {
  await (await option(page, name)).click()
  await page.keyboard.press('Escape')
}

// `go` opens a hash route; every test fails on console errors, page errors or failed requests.
const test = base.extend({
  // A fake database, so that tests never read or change the real marks.
  cloud: async ({ context }, provide) => {
    // `edits` holds the corrected translations; `refuse` makes the database unreachable for them.
    // `data` holds the wrong-answer marks, `picks` the questions ticked for printing.
    const cloud = { data: {}, picks: {}, edits: {}, important: {}, refuse: false, requests: 0 }
    await context.route(/firebaseio\.com/, async (route) => {
      cloud.requests++
      const req = route.request()
      const isEdits = req.url().includes('/aredits-')
      if (isEdits && cloud.refuse) return route.abort('aborted')
      const doc = isEdits ? cloud.edits : req.url().includes('/important-') ? cloud.important : req.url().includes('/eo2picks-') ? cloud.picks : cloud.data
      if (req.method() === 'PATCH') Object.assign(doc, JSON.parse(req.postData()))
      await route.fulfill({ json: Object.keys(doc).length ? doc : null, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PATCH' } })
    })
    await provide(cloud)
  },
  go: async ({ page, context, cloud }, provide, info) => {
    const problems = []
    page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) })
    page.on('pageerror', (e) => problems.push(String(e)))
    // A reload cancels pending requests; that is not an error.
    page.on('requestfailed', (r) => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') problems.push(`failed: ${r.url()}`) })
    page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`) })
    const root = info.project.metadata.base
    if (root.startsWith('http')) await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    // Records what the page copies; works on file:// too, where reading the clipboard is not allowed.
    await page.addInitScript(() => {
      window.__copied = []
      const orig = navigator.clipboard?.writeText?.bind(navigator.clipboard)
      if (orig) navigator.clipboard.writeText = (t) => { window.__copied.push(t); return Promise.resolve() }
    })
    await provide((hash = '#/ecrit') => page.goto(root + hash))
    expect(problems).toEqual([])
  },
})
const copied = (page) => page.evaluate(() => window.__copied.at(-1))
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)
const relatedQs = (s) => qs.questions.filter((q) => q.category === (s.relatedQuestions ?? t2.categories.find((c) => c.id === s.category).relatedQuestions))
const easyFirst = (v) => [...v.questions.filter((q) => q.easy), ...v.questions.filter((q) => !q.easy)]
const dir = (loc) => loc.evaluate((el) => getComputedStyle(el).direction)
const starts = (s) => new RegExp('^' + s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'))
/** Opens the Filter panel, picks the choice whose label starts with `name`, and closes the panel. */
async function filterBy(page, name, role = 'radio') {
  const button = page.getByRole('button', { name: /^Filter/ })
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click()
  await page.getByRole('group', { name: 'Filters' }).getByRole(role, { name: typeof name === 'string' ? starts(name) : name }).click()
  await page.keyboard.press('Escape')
}

test('navigation reaches all eight sections and the tab shows where you are', async ({ page, go }) => {
  await go()
  for (const [name, h1] of [['Oral T2 — Sujets', /35 sujets/], ['Oral T2 — Questions', /Questions pass-partout/], ['Oral T3 — Sujets', /Tâche 3 : 45 sujets/], ['Oral T3 — Outils', /outils/], ['Lecture — Compréhension écrite', /écrite/], ['Orale — Compréhension orale', /orale/], ['Préparation TCF', /test corrigé/], ['Écrit T3', /78 sujets/]]) {
    const tab = page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name, exact: true })
    await tab.click()
    await expect(page.locator('h1')).toHaveText(h1)
    await expect(tab).toHaveAttribute('aria-current', 'page')
  }
  await go('#/')
  await expect(page.locator('.section-card')).toHaveCount(8)
})

test('the welcome page explains the TCF Canada and links to every section', async ({ page, go }) => {
  await go('#/')
  await expect(page.locator('h1')).toHaveText('Préparez le TCF Canada')
  await expect(page).toHaveTitle(/Préparation complète/)
  await expect(page.locator('.tab[aria-current]')).toHaveCount(0)
  // The four tests, with the sections that prepare for each.
  // The grammar site: in the header of every page and on the welcome page, in a new tab.
  // French Practice Studio, at the top, opens in a new tab.
  const practice = page.getByRole('link', { name: 'French Practice Studio (opens a new tab)' })
  await expect(practice).toHaveAttribute('href', 'https://aelbehairy.github.io/tcfceco/')
  await expect(practice).toHaveAttribute('target', '_blank')
  for (const link of [page.getByRole('link', { name: 'TCF Grammar (opens a new tab)' }), page.locator('.welcome-cta').getByRole('link', { name: /TCF Grammar/ })]) {
    await expect(link).toHaveAttribute('href', 'https://francais-production.up.railway.app')
    await expect(link).toHaveAttribute('target', '_blank')
  }
  await expect(page.locator('.exam-parts li')).toHaveCount(4)
  await expect(page.locator('.exam-parts li').nth(3)).toContainText('Expression orale')
  // Every section card says what is inside, in English and Arabic, and opens its section.
  const cards = page.locator('.section-card')
  await expect(cards).toHaveCount(8)
  for (let i = 0; i < 8; i++) {
    await expect(cards.nth(i).locator('.section-en')).not.toBeEmpty()
    await expect(cards.nth(i).locator('.section-ar')).not.toBeEmpty()
  }
  await expect(cards.first()).toContainText('78 opinion topics')
  await page.getByRole('button', { name: 'See all sections' }).click()
  await expect(page).toHaveURL(/#\/$/)
  await cards.first().click()
  await expect(page).toHaveURL(/#\/ecrit$/)
  await expect(page.locator('h1')).toHaveText(/78 sujets/)
  await expect(page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Écrit T3', exact: true })).toHaveAttribute('aria-current', 'page')
  // The topic page goes back to the list; the brand goes home.
  await page.locator('a.card').first().click()
  await page.getByRole('link', { name: 'Tous les sujets' }).click()
  await expect(page).toHaveURL(/#\/ecrit$/)
  await page.locator('a.brand').click()
  await expect(page.locator('h1')).toHaveText('Préparez le TCF Canada')
  await page.locator('.plan').getByRole('link', { name: /Préparation/ }).click()
  await expect(page).toHaveURL(/#\/exam-prep$/)
})

test('every section reads its French aloud', async ({ page, go }) => {
  await page.addInitScript(() => {
    window.__spoken = []
    window.speechSynthesis.speak = (u) => { window.__spoken.push(u.text); window.__rate = u.rate }
    window.speechSynthesis.cancel = () => {}
  })
  const t3 = load('eo-tache3').subjects[0]
  const t2s = t2.subjects[0]
  const cases = [
    [`#/topic/${topics[0].id}`, 'Listen to argument 1', topics[0].pour[0].fr],
    [`#/topic/${topics[0].id}`, 'Listen to the summary', topics[0].summary.fr],
    [`#/eo-tache2/${t2s.id}`, 'Listen to the subject', t2s.scenario.fr],
    [`#/eo-tache2/${t2s.id}`, 'Listen to the introduction', t2s.introduction.fr],
    [`#/eo-tache3/${t3.id}`, 'Listen to advantage 1', t3.pour[0].fr],
    [`#/eo-tache3/${t3.id}`, 'Listen to the example', t3.example.fr],
    ['#/eo-questions', `Listen: ${qs.questions[0].fr}`, qs.questions[0].fr],
    ['#/eo-outils', `Listen: ${ot.sections[0].templates[0].fr}`, ot.sections[0].templates[0].fr],
  ]
  for (const [hash, name, text] of cases) {
    await go(hash)
    await page.evaluate(() => { window.__spoken = [] })
    await page.getByRole('button', { name, exact: true }).first().click()
    await expect.poll(() => page.evaluate(() => window.__spoken.join(' '))).toBe(text.replace(/\s*\n+\s*/g, ' '))
  }
  // The question banks: the question, the text, and the correct answer.
  await go('#/exam-lecture/qcm')
  const card = page.locator('.qcm-card').first()
  await page.evaluate(() => { window.__spoken = [] })
  await card.getByRole('button', { name: 'Listen to the question' }).click()
  const question = (await card.locator('.qcm-q').textContent()).trim()
  await expect.poll(() => page.evaluate(() => window.__spoken.join(' '))).toBe(question.replace(/\s+/g, ' '))
  await page.evaluate(() => { window.__spoken = [] })
  await card.getByRole('button', { name: 'Listen to the text' }).click()
  await expect.poll(() => page.evaluate(() => window.__spoken.length)).toBeGreaterThan(1)
  await expect(card.getByRole('button', { name: 'Listen to the correct answer' })).toBeVisible()
  // The reading speed is on the Settings page (linked in the header); it applies to every speaker and is remembered.
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.locator('h1')).toContainText('Settings')
  await expect(page.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.site-footer .speech-settings')).toHaveCount(0)
  const speed = page.getByRole('combobox', { name: 'Reading speed' })
  await expect(speed).toHaveValue('0.9')
  await speed.selectOption('0.6')
  await page.evaluate(() => { window.__spoken = [] })
  await page.getByRole('button', { name: 'Try the voice and speed' }).click()
  await expect.poll(() => page.evaluate(() => window.__spoken.join(' '))).toBe('Bonjour ! Voici la voix et la vitesse de lecture choisies.')
  expect(await page.evaluate(() => window.__rate)).toBeCloseTo(0.6)
  await page.reload()
  await expect(speed).toHaveValue('0.6')
  await go('#/eo-questions')
  await page.getByRole('button', { name: `Listen: ${qs.questions[0].fr}`, exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.__rate)).toBeCloseTo(0.6)
})

test('Préparation TCF: corrected test by part, highlighted answers, practice, progress and printing', async ({ page, go }) => {
  const prep = load('prep')
  const all = prep.parts.flatMap((p) => p.groups.flatMap((g) => g.questions))
  await page.addInitScript(() => {
    window.print = () => {}
    // A silent speech engine that records what it was asked to say.
    window.__spoken = []
    window.speechSynthesis.speak = (u) => { window.__spoken.push({ text: u.text, lang: u.lang }) }
    window.speechSynthesis.cancel = () => {}
  })
  await go('#/exam-prep')
  await expect(page.locator('.prep-card')).toHaveCount(all.length)
  await expect(page.locator('.prep-part')).toHaveCount(6)
  const first = page.locator('#prep-1-01')
  await expect(first.locator('.blank')).toHaveCount(1)
  await expect(first.locator('.prep-answer mark')).toHaveText('depuis')
  await expect(first.locator('.prep-expl')).toContainText(all[0].explanation)
  // Arabic translation of the answer, and of the instruction where there is one; it can be hidden.
  const ar = load('prep-ar')
  await expect(first.locator('.prep-tr')).toHaveText(ar['prep-1-01'].a)
  await expect(page.locator('#prep-3-01 .prep-tr').first()).toHaveText(ar['prep-3-01'].q)
  // The choices sit behind one Filter button; each active one shows as a removable chip.
  const filterBtn = page.getByRole('button', { name: /^Filter/ })
  const panel = page.getByRole('group', { name: 'Filters' })
  await filterBtn.click()
  await expect(filterBtn).toHaveAttribute('aria-expanded', 'true')
  await panel.getByRole('checkbox', { name: /الترجمة/ }).click()
  await expect(page.locator('.prep-tr')).toHaveCount(0)
  await expect(filterBtn).toContainText('1')
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await page.getByRole('button', { name: 'Remove filter: Translation hidden' }).click()
  await expect(page.locator('.prep-tr')).toHaveCount(all.length + 6)
  await first.getByRole('button', { name: /Copy the answer/ }).click()
  expect(await copied(page)).toBe(all[0].answer)
  // The speaker reads the correct French answer; a second tap stops it.
  const speak = first.getByRole('button', { name: 'Listen to the correct answer of question 1' })
  await speak.click()
  await expect.poll(() => page.evaluate(() => window.__spoken)).toEqual([{ text: all[0].answer, lang: 'fr-FR' }])
  await expect(first.getByRole('button', { name: 'Stop reading' })).toHaveAttribute('aria-pressed', 'true')
  await first.getByRole('button', { name: 'Stop reading' }).click()
  await expect(speak).toHaveAttribute('aria-pressed', 'false')
  // A long text is read sentence by sentence (Chrome cuts long ones off), and starting it resets the other button.
  await speak.click()
  await expect(first.getByRole('button', { name: 'Stop reading' })).toBeVisible()
  await page.evaluate(() => { window.__spoken = [] })
  const letter = all.at(-1)
  await page.locator(`#${letter.id}`).getByRole('button', { name: /^Listen to the correct answer/ }).click()
  await expect(speak).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => page.evaluate(() => window.__spoken.length)).toBeGreaterThan(3)
  const chunks = await page.evaluate(() => window.__spoken.map((s) => s.text))
  expect(chunks.every((c) => c.length <= 180)).toBe(true)
  expect(chunks.join(' ').replace(/\s+/g, ' ')).toBe(letter.answer.replace(/\s+/g, ' '))
  await page.locator(`#${letter.id}`).getByRole('button', { name: 'Stop reading' }).click()
  // Arabic explanations can be hidden.
  await filterBtn.click()
  await panel.getByRole('checkbox', { name: /الشرح بالعربي/ }).click()
  await expect(page.locator('.prep-expl')).toHaveCount(0)
  await panel.getByRole('checkbox', { name: /الشرح بالعربي/ }).click()
  // One part: it has its own address.
  await panel.getByRole('radio', { name: /Conjugaison/ }).click()
  await expect(page).toHaveURL(/exam-prep\/conjugaison$/)
  await expect(page.locator('.prep-card')).toHaveCount(10)
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('button', { name: /Remove filter: 2\. Conjugaison/ })).toBeVisible()
  // Practice: answers hidden until shown one by one.
  await page.getByRole('button', { name: /Hide all answers/ }).click()
  await expect(page.locator('.prep-answer')).toHaveCount(0)
  const q5 = page.locator('#prep-2-05')
  await q5.getByRole('button', { name: /Show the answer/ }).click()
  await expect(q5.locator('.prep-answer')).toContainText('je ne serais pas venu')
  await expect(page.locator('.qcm-score')).toHaveText('1 of 10 checked')
  // Progress is saved and counted on the home page.
  await q5.getByRole('button', { name: 'I got it right' }).click()
  await expect(q5.getByRole('button', { name: 'Answered right' })).toHaveAttribute('aria-pressed', 'true')
  expect((await saved(page)).prepKnown).toEqual(['prep-2-05'])
  await filterBtn.click()
  await panel.getByRole('radio', { name: 'To review (45)' }).click()
  await expect(page.locator('.prep-card')).toHaveCount(9)
  await panel.getByRole('radio', { name: 'Answered right (1)' }).click()
  await expect(page.locator('.prep-card')).toHaveCount(1)
  await page.locator('h1').click() // a click outside closes the panel
  await expect(panel).toHaveCount(0)
  await page.getByRole('button', { name: 'Clear all' }).click()
  await expect(page).toHaveURL(/exam-prep$/)
  await expect(page.locator('.prep-card')).toHaveCount(all.length)
  await page.getByRole('searchbox').fill('zzzz')
  await expect(page.locator('.empty')).toBeVisible()
  await go('#/')
  await expect(page.locator('.sec-exam-prep')).toContainText('1 / 46 answered right')
  // Printing: with answers, or the blank test.
  await go('#/exam-prep/ecrit')
  await page.getByRole('button', { name: 'Print with answers' }).click()
  await expect(page.locator('.print-sheet')).toContainText('Salut Karim')
  await page.getByRole('button', { name: 'Print the test only' }).click()
  await expect(page.locator('.print-sheet')).not.toContainText('Salut Karim')
  await expect(page.locator('.print-sheet .ps-lines.tall')).toHaveCount(1)
})

test('Oral T3 subjects: list, search, page with advantages, disadvantages and example, progress', async ({ page, go }) => {
  const t3 = load('eo-tache3')
  await go('#/eo-tache3')
  await expect(page.locator('.card')).toHaveCount(t3.subjects.length)
  await page.getByRole('searchbox').fill('tourisme')
  await expect(page.locator('.card').first()).toContainText(t3.subjects[2].title.fr)
  await page.getByRole('searchbox').fill('السياحة')
  await expect(page.locator('.card').first()).toContainText(t3.subjects[2].title.fr)
  await page.locator('.card').first().click()

  const s = t3.subjects[2]
  await expect(page.locator('h1')).toHaveText(s.title.fr)
  await expect(page.locator('.group-pour .arg-fr')).toHaveText(s.pour.map((a) => a.fr))
  await expect(page.locator('.group-contre .arg-fr')).toHaveText(s.contre.map((a) => a.fr))
  await expect(page.locator('.t3-example .arg-fr')).toHaveText(s.example.fr)
  // Arabic is on by default and can be hidden; the choice is remembered.
  await expect(page.locator('main [lang=ar]', { hasText: s.pour[0].ar })).toBeVisible()
  await page.locator('.controls').getByRole('button', { name: 'العربية' }).click()
  await expect(page.locator('main [lang=ar]', { hasText: s.pour[0].ar })).toHaveCount(0)
  await page.locator('.controls').getByRole('button', { name: 'العربية' }).click()
  await expect(page.locator('.timer')).toContainText('4:30')

  await page.getByRole('button', { name: 'Mark studied' }).click()
  await page.getByRole('button', { name: 'Bookmark' }).click()
  await expect.poll(async () => (await saved(page)).eo3Studied).toEqual([s.id])
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('h1')).toHaveText(t3.subjects[3].title.fr)
  await page.goto(page.url().split('#')[0] + '#/eo-tache3/999')
  await expect(page.locator('h1')).toHaveText('Subject not found')
  await go('#/')
  await expect(page.locator('.sec-eo-tache3')).toContainText(`1 / ${t3.subjects.length} subjects studied`)
})

test('print: all, filtered or one, with the chosen languages', async ({ page, go }) => {
  await page.addInitScript(() => { window.__prints = 0; window.print = () => { window.__prints++ } })
  const items = page.locator('.print-sheet .ps-item')
  for (const [hash, all, some, list, one] of [
    ['#/ecrit', 'Print all 78 topics', /^Print these topics/, topics, '#/topic/71'],
    ['#/eo-tache2', 'Print all 35 subjects', /^Print these subjects/, t2.subjects, '#/eo-tache2/8'],
  ]) {
    await go(hash)
    await page.evaluate(() => { window.__prints = 0 })
    const ar = page.getByRole('button', { name: 'العربية' })
    if ((await ar.getAttribute('aria-pressed')) === 'false') await ar.click()
    await page.getByRole('button', { name: all }).click()
    await expect(items).toHaveCount(list.length)
    expect(await page.evaluate(() => window.__prints)).toBe(1)
    // A speaking subject prints its script questions and all its related pass-partout questions.
    const printed = list.flatMap((s) => s.pour ? [...s.pour, ...s.contre] : [...[s, ...s.variants].flatMap((v) => v.questions), ...relatedQs(s)]).length
    await expect(page.locator('.print-sheet li')).toHaveCount(printed)
    expect(await dir(page.locator('.print-sheet [lang=ar]').first())).toBe('rtl')
    await expect(page.locator('.print-sheet')).toBeHidden()
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('.print-sheet')).toBeVisible()
    await expect(page.locator('#root')).toBeHidden()
    await page.emulateMedia({ media: null })
    // Any action removes the sheet; without Arabic nothing Arabic is printed.
    await ar.click()
    await expect(items).toHaveCount(0)
    await filterBy(page, 'Priority')
    await page.getByRole('button', { name: some }).click()
    await expect(items).toHaveCount(list.filter((s) => s.priority).length)
    await expect(page.locator('.print-sheet [lang=ar]')).toHaveCount(0)
    await page.goto(page.url().split('#')[0] + one)
    await page.getByRole('button', { name: 'Print', exact: true }).click()
    await expect(items).toHaveCount(1)
    if (hash === '#/eo-tache2') {
      const s8 = t2.subjects.find((s) => s.number === 8)
      await expect(items).toContainText('Questions pass-partout')
      for (const q of relatedQs(s8)) await expect(items).toContainText(q.fr)
    }
  }
})

test('selected questions: ticked per subject, printed with the related ones', async ({ page, go }) => {
  await page.addInitScript(() => { window.print = () => {} })
  const [s1, s32] = ['eo2-01-entretien-entreprise-canadienne', 'eo2-32-benevolat-personnes-agees'].map((id) => t2.subjects.find((s) => s.id === id))
  const rel = qs.questions.filter((q) => q.category === 'vie-professionnelle')
  const open = (s) => page.goto(page.url().split('#')[0] + `#/eo-tache2/${s.id}`)
  const box = (name) => page.getByRole('checkbox', { name })
  const printSel = page.getByRole('button', { name: /^Print selected/ })
  const sheet = page.locator('.print-sheet')

  await go(`#/eo-tache2/${s1.id}`)
  await expect(printSel).toBeDisabled()
  await expect(page.locator('.related-qs .arg-fr')).toHaveText(rel.map((q) => q.fr))
  await box('Select question 1 for printing').check()
  await box('Select question 2 for printing').check()
  await box(`Select related question ${rel.length} for printing`).check()
  await expect(printSel).toHaveText('Print selected (3)')
  await expect(page.getByRole('group', { name: 'Script questions' })).toContainText('2 of 10 selected')

  // Only the ticked questions, from the script and the related list, keeping their numbers.
  const only = page.getByRole('button', { name: /^Show only selected/ })
  await expect(only).toHaveText('Show only selected (3)')
  await only.click()
  await expect(page.locator('.script .arg')).toHaveCount(2)
  await expect(page.locator('.related-qs .arg')).toHaveCount(1)
  await expect(box(`Select related question ${rel.length} for printing`)).toBeChecked()
  // Unticked while filtering: the question leaves the list.
  await box('Select question 2 for printing').click()
  await expect(page.locator('.script .arg')).toHaveCount(1)
  await page.getByRole('button', { name: 'Show all questions' }).click()
  await expect(page.locator('.script .arg')).toHaveCount(10)
  await expect(page.locator('.related-qs .arg')).toHaveCount(rel.length)
  await box('Select question 2 for printing').check()

  // Ticks survive a reload and belong to this subject only, though subject 32 shares the related list.
  await page.reload()
  await expect(box('Select question 1 for printing')).toBeChecked()
  await open(s32)
  await expect(page.locator('.pick:checked')).toHaveCount(0)
  await page.getByRole('group', { name: 'Related questions' }).getByRole('button', { name: 'Select all' }).click()
  await expect(printSel).toHaveText(`Print selected (${rel.length})`)
  // Only related questions ticked: the introduction and conclusion are still printed.
  await printSel.click()
  await expect(sheet.locator('li')).toHaveCount(rel.length)
  await expect(sheet).toContainText(s32.introduction.fr)

  await open(s1)
  await printSel.click()
  await expect(sheet.locator('li')).toHaveText([easyFirst(s1)[0].fr, easyFirst(s1)[1].fr, rel.at(-1).fr].map((t) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))))
  for (const t of [s1.introduction.fr, s1.conclusion.fr, 'Questions pass-partout']) await expect(sheet).toContainText(t)

  await page.goto(page.url().split('#')[0] + '#/eo-tache2')
  await expect(page.locator('.card-picks')).toHaveCount(2)
  await expect(page.getByLabel('3 questions selected for printing', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Print selected questions (2 subjects)' }).click()
  await expect(sheet.locator('.ps-item')).toHaveCount(2)
  await expect(sheet.locator('li')).toHaveCount(3 + rel.length)
})

test('ticked questions are saved online and reach another device', async ({ page, go, cloud }) => {
  const id = 'eo2-01-entretien-entreprise-canadienne'
  const s1 = t2.subjects.find((s) => s.id === id)
  const [q1, q2] = easyFirst(s1)
  const box = (n) => page.getByRole('checkbox', { name: `Select question ${n} for printing` })
  await go(`#/eo-tache2/${id}`)
  await box(1).check()
  await box(2).check()
  await expect.poll(() => cloud.picks[`${id}~${q2.id}`]?.[0]).toBe(1)
  await expect(page.locator('.pick-sync')).toHaveText('Saved online')

  // Another device: nothing saved in the browser, the ticks come from the database.
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(box(1)).toBeChecked()
  await expect(box(2)).toBeChecked()

  // Cleared on the other device: cleared here at the next sync.
  cloud.picks[`${id}~${q1.id}`] = [0, Date.now() + 1000]
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(box(1)).not.toBeChecked()
  await expect(box(2)).toBeChecked()
})

test('ticks saved by the older version are kept and sent online', async ({ page, go, cloud }) => {
  const id = 'eo2-01-entretien-entreprise-canadienne'
  const q = easyFirst(t2.subjects.find((s) => s.id === id))[0]
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem('tcf-eo2-picks:v1')) localStorage.setItem(k, v) }, [KEY, JSON.stringify({ version: 2, eo2Selected: { [id]: [q.id] } })])
  await go(`#/eo-tache2/${id}`)
  await expect(page.getByRole('checkbox', { name: 'Select question 1 for printing' })).toBeChecked()
  await expect.poll(() => cloud.picks[`${id}~${q.id}`]?.[0]).toBe(1)
})

test('direct links work, including unknown ids', async ({ page, go }) => {
  await go('#/eo-tache2/eo2-13-velo-ottawa')
  await expect(page.locator('h1')).toHaveText('Se déplacer à vélo à Ottawa')
  await go('#/eo-tache2/nope')
  await expect(page.locator('h1')).toHaveText('Subject not found')
  await go('#/eo-questions/consommation-services')
  await expect(page.locator('#cat-consommation-services h2')).toBeInViewport()
  await go('#/eo-outils/t71-sieste-au-travail')
  await expect(page.locator('#builder select').first()).toHaveValue('t71-sieste-au-travail')
  await go('#/topic/71')
  await expect(page.locator('h1')).toContainText(topics[70].title.fr)
  await go('#/nonsense')
  await expect(page.locator('h1')).toHaveText('Topic not found')
})

test('every subject opens with its 10 questions', async ({ page, go }) => {
  await go('#/eo-tache2')
  for (const s of t2.subjects) {
    await page.evaluate((id) => { location.hash = `#/eo-tache2/${id}` }, s.id)
    await expect(page.locator('h1')).toHaveText(s.title.fr)
    await expect(page.locator('.script .args .arg')).toHaveCount(10)
    // Easy questions come first and are the only ones highlighted.
    await expect(page.locator('.script .args .arg-fr')).toHaveText(easyFirst(s).map((q) => q.fr))
    expect(await page.locator('.script .args .arg').evaluateAll((els) => els.map((e) => e.classList.contains('is-easy')))).toEqual(easyFirst(s).map((q) => !!q.easy))
    await expect(page.locator('.summary')).toContainText(s.scenario.fr)
    const related = t2.categories.find((c) => c.id === (s.relatedQuestions ?? t2.categories.find((x) => x.id === s.category).relatedQuestions))
    await expect(page.locator('.related a')).toHaveText(`Open: ${related.fr}`)
    await expect(page.locator('.related a')).toHaveAttribute('href', `#/eo-questions/${related.id}`)
  }
})

test('subjects: category filter, priority filter and search in three languages', async ({ page, go }) => {
  await go('#/eo-tache2')
  const cards = page.locator('.card')
  await expect(cards).toHaveCount(35)
  // Priority subjects come first.
  const badges = await cards.evaluateAll((els) => els.map((e) => (e.querySelector('.badge-reported') ? 0 : e.querySelector('.badge-recommended') ? 1 : 2)))
  expect(badges).toEqual([...badges].sort())
  for (const c of t2.categories) {
    await filterBy(page, c.fr)
    await expect(cards).toHaveCount(t2.subjects.filter((s) => s.category === c.id || s.alsoIn.includes(c.id)).length)
  }
  await page.getByRole('button', { name: 'Reset' }).click()
  await filterBy(page, 'Priority subjects')
  await expect(cards).toHaveCount(t2.subjects.filter((s) => s.priority).length)
  await expect(page.getByRole('button', { name: 'Remove filter: Priority subjects' })).toBeVisible()
  await filterBy(page, 'Frequently reported')
  await expect(cards).toHaveCount(22)
  await page.getByRole('button', { name: 'Reset' }).click()
  for (const q of ['vélo électrique', 'دراجة كهربائية', 'used electric bike']) {
    await page.getByRole('searchbox').fill(q)
    await expect(cards.first()).toContainText('Acheter un vélo électrique')
  }
  await page.getByRole('searchbox').fill('zzzz')
  await expect(page.locator('.empty')).toBeVisible()
})

test('subject: toggles, text direction, copy and whole script', async ({ page, go }) => {
  const s = t2.subjects[0]
  await go(`#/eo-tache2/${s.id}`)
  // Arabic is on by default, including the introduction and the conclusion.
  await expect(page.locator('.speech .expl [lang=ar]')).toHaveText([s.introduction.ar, s.conclusion.ar])
  const toggles = page.getByRole('group', { name: 'Show translations' })
  await toggles.getByRole('button', { name: 'العربية' }).click()
  await expect(page.locator('.expl')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.locator('.expl')).toHaveCount(0)
  await toggles.getByRole('button', { name: 'العربية' }).click()
  await toggles.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('.script .arg .expl [lang=ar]')).toHaveCount(10)
  await expect(page.locator('.script .arg .expl [lang=en]')).toHaveCount(10)
  await expect(page.getByText('Translations added by this site')).toBeVisible()
  expect(await dir(page.locator('.arg [lang=ar]').first())).toBe('rtl')
  expect(await dir(page.locator('.arg [lang=en]').first())).toBe('ltr')
  expect(await dir(page.locator('.arg-fr').first())).toBe('ltr')
  expect(await dir(page.locator('.summary [lang=ar]'))).toBe('rtl')
  await page.getByRole('button', { name: 'Copy question 3 in French' }).click()
  expect(await copied(page)).toBe(easyFirst(s)[2].fr)
  await page.getByRole('button', { name: 'Copy whole script' }).click()
  const all = await copied(page)
  for (const part of [s.introduction.fr, s.questions[9].fr, s.conclusion.fr]) expect(all).toContain(part)
  await page.locator('.related a').click()
  await expect(page.locator('#cat-vie-professionnelle h2')).toBeInViewport()
})

test('every speaking question shows its CEFR level', async ({ page, go }) => {
  const s = t2.subjects[0]
  await go(`#/eo-tache2/${s.id}`)
  await expect(page.locator('.script .args .arg .level')).toHaveText(easyFirst(s).map((q) => `Level ${q.level}`))
  await expect(page.locator('.level-note')).toContainText('estimated by this site')
  await go('#/eo-questions')
  await expect(page.locator('.arg .level')).toHaveText(qs.categories.flatMap((c) => qs.questions.filter((q) => q.category === c.id)).map((q) => `Level ${q.level}`))
})

test('subject: practice mode reveals one question at a time', async ({ page, go }) => {
  await go('#/eo-tache2/eo2-10-logement-toronto')
  await page.getByRole('button', { name: 'Practice mode' }).click()
  await expect(page.locator('.hidden-q')).toHaveCount(10)
  await page.getByRole('button', { name: 'Reveal question 1' }).click()
  await page.getByRole('button', { name: 'Reveal question 2' }).click()
  await expect(page.locator('.hidden-q')).toHaveCount(8)
  await page.getByRole('button', { name: 'Reveal all' }).click()
  await expect(page.locator('.hidden-q')).toHaveCount(0)
})

test('merged subjects keep both scripts', async ({ page, go }) => {
  const s = t2.subjects.find((x) => x.alsoIn.includes('famille-enfants'))
  await go(`#/eo-tache2/${s.id}`)
  await expect(page.locator('.alsoin')).toContainText('Famille / Enfants / Visites')
  await expect(page.locator('.arg-fr').nth(1)).toHaveText(easyFirst(s)[0].fr)
  await page.getByRole('button', { name: /Script 2/ }).click()
  await expect(page.locator('.arg-fr').nth(1)).toHaveText(easyFirst(s.variants[0])[0].fr)
})

test('priority panel shows evidence and the disclaimer', async ({ page, go }) => {
  await go('#/eo-tache2/eo2-01-entretien-entreprise-canadienne')
  await page.locator('details.priority summary').click()
  await expect(page.locator('.priority-body')).toContainText('do not show how often')
  await expect(page.locator('.priority-body .evidence li')).toHaveCount(2)
  await expect(page.locator('.priority-body')).toContainText(t2.meta.evidenceCheckedOn)
})

test('timers run, pause, reset and remember their duration', async ({ page, go }) => {
  for (const [hash, start] of [['#/eo-tache2/1', '3:30'], ['#/eo-outils', '4:30']]) {
    await go(hash)
    const clock = page.getByRole('timer')
    await expect(clock).toHaveText(start)
    await page.getByRole('button', { name: 'Start' }).click()
    await expect(clock).not.toHaveText(start, { timeout: 4000 })
    await page.getByRole('button', { name: 'Pause' }).click()
    const t = await clock.textContent()
    await page.waitForTimeout(1300)
    await expect(clock).toHaveText(t)
    await page.locator('.timer').getByRole('button', { name: 'Reset' }).click()
    await expect(clock).toHaveText(start)
    await page.getByLabel('Duration').selectOption('60')
    await expect(clock).toHaveText('1:00')
    await page.reload()
    await expect(clock).toHaveText('1:00')
    await expect(page.locator('.timer')).toContainText('Approximate')
  }
})

test('timer announces the end', async ({ page, go }) => {
  await page.clock.install()
  await go('#/eo-tache2/1')
  await page.getByLabel('Duration').selectOption('60')
  await page.getByRole('button', { name: 'Start' }).click()
  await page.clock.runFor(61_000)
  await expect(page.getByRole('timer')).toHaveText('0:00')
  await expect(page.locator('.timer [role=status]')).toHaveText('Time is up')
})

test('questions: defaults, toggles, direction, search, copy and star', async ({ page, go }) => {
  await go('#/eo-questions')
  await expect(page.locator('.arg')).toHaveCount(93)
  await expect(page.locator('.arg .expl [lang=ar]')).toHaveCount(93)
  await expect(page.locator('.arg .expl [lang=en]')).toHaveCount(0)
  // The Arabic on screen is exactly the data, right to left.
  expect(await page.locator('.arg .expl [lang=ar]').allTextContents()).toEqual(qs.questions.map((q) => q.ar))
  expect(await dir(page.locator('.arg .expl [lang=ar]').first())).toBe('rtl')
  expect(await dir(page.locator('.arg-fr').first())).toBe('ltr')
  const toggles = page.getByRole('group', { name: 'Show Arabic and English' })
  await toggles.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('.arg .expl [lang=en]')).toHaveCount(93)
  expect(await dir(page.locator('.arg .expl [lang=en]').first())).toBe('ltr')
  await toggles.getByRole('button', { name: 'العربية' }).click()
  await expect(page.locator('.arg .expl [lang=ar]')).toHaveCount(0)
  for (const q of ['loyer total', 'إجمالي الإيجار', 'total rent']) {
    await page.getByRole('searchbox').fill(q)
    await expect(page.locator('.arg')).toHaveCount(1)
    await expect(page.locator('.arg-fr')).toHaveText('Quel est le loyer total (charges incluses) ?')
  }
  await page.getByRole('button', { name: /^Copy:/ }).click()
  expect(await copied(page)).toBe('Quel est le loyer total (charges incluses) ?')
  await page.getByRole('button', { name: /^Star:/ }).click()
  await page.reload()
  await filterBy(page, 'My list')
  await expect(page.locator('.arg')).toHaveCount(1)
})

test('a subject opens only its matching question category, highlighted', async ({ page, go }) => {
  const count = (id) => qs.questions.filter((q) => q.category === id).length
  await go('#/eo-tache2/eo2-10-logement-toronto')
  await page.locator('.related a').click()
  await expect(page).toHaveURL(/#\/eo-questions\/logement$/)
  await expect(page.locator('.q-cat')).toHaveCount(1)
  await expect(page.locator('#cat-logement')).toHaveClass(/is-focus/)
  await expect(page.locator('#cat-logement h2')).toBeInViewport()
  await expect(page.locator('.arg')).toHaveCount(count('logement'))
  await expect(page.getByRole('button', { name: 'Remove filter: Logement' })).toBeVisible()
  await page.getByRole('button', { name: /^Filter/ }).click()
  await expect(page.getByRole('radio', { name: /^Logement/ })).toBeChecked()
  await filterBy(page, 'Éducation / Formation')
  await expect(page.locator('.arg')).toHaveCount(count('education-formation'))
  await page.getByRole('link', { name: 'Show all 93 questions' }).click()
  await expect(page.locator('.arg')).toHaveCount(93)
  await expect(page.locator('.is-focus')).toHaveCount(0)
})

test('questions: category jump and flashcards', async ({ page, go }) => {
  await go('#/eo-questions')
  await filterBy(page, 'Éducation / Formation')
  await expect(page).toHaveURL(/eo-questions\/education-formation$/)
  await expect(page.locator('#cat-education-formation h2')).toBeInViewport()
  await page.getByRole('button', { name: 'Practice' }).click()
  await page.getByLabel('Practice category').selectOption('logement')
  const card = page.locator('.flash-card')
  for (let i = 0; i < 5; i++) {
    await page.getByRole('button', { name: 'Random question' }).click()
    const fr = await card.locator('[lang=fr]').textContent()
    const q = qs.questions.find((x) => x.fr === fr)
    expect(q.category).toBe('logement')
    await expect(card.locator('[lang=ar]')).toHaveCount(0)
    await card.click()
    await expect(card.locator('[lang=ar]')).toHaveText(q.ar)
    expect(await dir(card.locator('[lang=ar]'))).toBe('rtl')
  }
})

test('outils: every template, notes, toggles and copy', async ({ page, go }) => {
  await go('#/eo-outils')
  await expect(page.locator('.q-cat .arg')).toHaveCount(69)
  expect(await page.locator('.q-cat .arg-fr').allTextContents()).toEqual(ot.sections.flatMap((s) => s.templates.map((t) => t.fr)))
  await expect(page.locator('#sec-opinion')).toContainText('lists only 9')
  await expect(page.locator('#sec-premier-argument .arg')).toHaveCount(10)
  const toggles = page.getByRole('group', { name: 'Show translations and explanations' })
  await toggles.getByRole('button', { name: 'English' }).click()
  // Arabic is on by default: a translation, then a note on when to use the template.
  const templates = ot.sections.flatMap((s) => s.templates)
  expect(await page.locator('.arg .expl [lang=ar]:not(.note)').allTextContents()).toEqual(templates.map((t) => t.translation.ar))
  await expect(page.locator('.arg .expl .note')).toHaveCount(69)
  expect(await dir(page.locator('.arg .expl [lang=ar]').first())).toBe('rtl')
  expect(await dir(page.locator('.arg .expl [lang=en]').first())).toBe('ltr')
  await page.locator('#eot-conclusion-10').getByRole('button', { name: /^Copy:/ }).click()
  expect(await copied(page)).toBe('En conclusion, une approche responsable reste la meilleure solution.')
})

test('outils: build an answer from a written topic', async ({ page, go }) => {
  const topic = topics[70]
  await go(`#/topic/${topic.id}`)
  await page.getByRole('link', { name: 'Practise this topic orally' }).click()
  const b = page.locator('#builder')
  await expect(b.locator('.builder-args li')).toHaveCount(topic.pour.length + topic.contre.length)
  const picks = []
  for (const [i, s] of ot.sections.entries()) {
    await b.locator('.builder-step select').nth(i).selectOption(s.templates[1].id)
    picks.push(s.templates[1].fr)
  }
  await b.locator('.builder-args li').first().getByRole('button', { name: '1er argument' }).click()
  await b.getByRole('button', { name: 'Copy my answer' }).click()
  const out = await copied(page)
  for (const p of [topic.title.fr, topic.pour[0].fr, ...picks]) expect(out).toContain(p)
  // In speech order, with the argument under the first-argument step.
  expect(out.indexOf(topic.pour[0].fr)).toBeGreaterThan(out.indexOf('PREMIER ARGUMENT'))
  expect(out.indexOf(topic.pour[0].fr)).toBeLessThan(out.indexOf('DEUXIÈME ARGUMENT'))
  await go('#/eo-outils')
  await expect(b.locator('.outline')).toContainText(topic.pour[0].fr)
  // Another topic keeps the templates and drops the old arguments.
  await b.locator('select').first().selectOption(topics[0].id)
  await expect(b.locator('.outline')).not.toContainText(topic.pour[0].fr)
  await expect(b.locator('.outline')).toContainText(picks[0])
  await b.getByRole('button', { name: 'Clear' }).click()
  await expect(b.locator('.outline')).toContainText('will appear here')
})

test('old saved data survives the migration and new marks survive a reload', async ({ page, go }) => {
  const old = { showAr: true, showEn: false, studyMode: true, bookmarks: [topics[0].id, topics[5].id], studied: [topics[1].id] }
  await go()
  await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, old])
  await page.reload()
  expect(await saved(page)).toMatchObject({ ...old, eo2Bookmarks: [], eo2Studied: [], eoqStarred: [], eoqShowAr: true, eo2ShowAr: true, eotShowAr: true, eo2TimerSec: 210 })
  await expect(page.locator('.hero > .progress')).toContainText('1 / 78 studied')
  await go('#/eo-tache2/eo2-02-transports-voisin')
  await page.getByRole('button', { name: 'Bookmark', exact: true }).click()
  await page.getByRole('button', { name: 'Mark studied' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Bookmarked' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Studied', exact: true })).toBeVisible()
  expect(await saved(page)).toMatchObject({ ...old, eo2Bookmarks: ['eo2-02-transports-voisin'], eo2Studied: ['eo2-02-transports-voisin'] })
  await go('#/eo-tache2')
  await filterBy(page, 'Studied')
  await expect(page.locator('.card')).toHaveCount(1)
  await go('#/')
  await expect(page.locator('.section-card').nth(1)).toContainText('1 / 35')
})

test('damaged saved data does not break the app', async ({ page, go }) => {
  await go()
  for (const v of ['not json', '[]', '{"eo2Studied":"x","eoBuilder":{"picks":[1],"args":{"nuancer":[5]}},"eo2TimerSec":-4,"bookmarks":null}']) {
    await page.evaluate(([k, x]) => localStorage.setItem(k, x), [KEY, v])
    await page.reload()
    await go('#/eo-outils')
    await expect(page.locator('#builder')).toBeVisible()
  }
})

test('writing section still works: search, study mode, copy', async ({ page, go }) => {
  await go()
  await expect(page.locator('.card')).toHaveCount(78)
  await page.getByRole('searchbox').fill('sieste')
  await expect(page.locator('.card').first()).toContainText(topics[70].title.fr)
  await page.locator('.card').first().click()
  await page.getByRole('button', { name: 'Copy argument 1 in French' }).first().click()
  expect(await copied(page)).toBe(topics[70].pour[0].fr)
  await page.getByRole('radio', { name: 'AR + EN' }).click()
  await page.getByRole('button', { name: 'Study mode' }).click()
  await page.getByRole('button', { name: 'Reveal explanation' }).first().click()
  await expect(page.locator('.expl')).toHaveCount(1)
})

test('sources page lists all sections and footers credit the right source', async ({ page, go }) => {
  await go('#/about')
  await expect(page.locator('.about')).toContainText('outil orale')
  await expect(page.locator('.about')).toContainText('Sara Toumi')
  for (const [hash, text] of [['#/ecrit', 'Sara Toumi'], ['#/eo-tache2', 'sujets tache 2 EO'], ['#/eo-questions', 'questions pass-partout'], ['#/eo-outils', 'outil orale'], ['#/eo-tache3', 'Sujets Expression Orale B1 FR AR']]) {
    await go(hash)
    await expect(page.locator('.site-footer')).toContainText(text)
  }
})

test('every reading and listening test shows exactly its data', async ({ page, go }) => {
  for (const [tab, list] of Object.entries(exams)) {
    await go(`#/exam-${tab}/1`)
    await expect(page.getByLabel('Choose a test').locator('option')).toHaveCount(list.length)
    for (const e of list) {
      await page.evaluate((h) => { location.hash = h }, `#/exam-${tab}/${e.id}`)
      await expect(page.locator('.exam h2')).toHaveText(e.opt ?? `Compréhension ${e.id}`)
      // Listening transcripts are closed at first: open them all.
      if (tab === 'ecoute') {
        await expect(page.locator('.exam-row')).toHaveCount(e.rows.length)
        await page.locator('.doc-toggle').evaluateAll((bs) => bs.forEach((b) => b.click()))
        await expect(page.locator('.doc-toggle[aria-expanded="false"]')).toHaveCount(0)
      }
      // The question asked, when known, is in its own card above the answer.
      // The text and its Arabic are shown paragraph by paragraph (and the choices A–D in it one by one):
      // joined back they are the whole text, word for word.
      const flat = (t) => t?.replace(/\s+/g, ' ').trim() ?? null
      expect(await page.locator('.exam-row').evaluateAll((els) => els.map((el) => {
        const joined = (s) => { const all = [...el.querySelectorAll(s)].map((t) => t.textContent); return all.length ? all.join(' ').replace(/\s+/g, ' ').trim() : null }
        return [...['.arg-n', 'li.is-correct .opt-letter', '.arg-fr', '.ar:not(.exam-q .ar)', '.exam-q-fr', '.exam-q-body .ar'].map((s) => el.querySelector(s)?.textContent ?? null), joined('.doc-pair .doc-fr'), joined('.doc-pair .doc-ar')]
      })))
        .toEqual(e.rows.map((r) => [String(r.no), r.letter, r.fr, r.ar, r.q ?? null, r.qar ?? null, flat(r.doc), flat(r.docar)]))
    }
  }
})

test('exams: every choice with the correct one marked, or the correct answer only', async ({ page, go }) => {
  const exam = exams.lecture.find((e) => e.id === 1)
  const r = exam.rows[0]
  expect(r.opts).toHaveLength(4)
  await go('#/exam-lecture/1')
  const choices = page.getByRole('list', { name: 'Choices of question 1', exact: true })
  // The Arabic translation is in the card of the correct answer, under the French.
  await expect(choices.getByRole('listitem')).toHaveText(r.opts.map((o, i) => `${'ABCD'[i]}${o}${'ABCD'[i] === r.letter ? r.ar : ''}`))
  // Its speaker is inside the correct card.
  await expect(choices.locator('li.is-correct').getByRole('button', { name: 'Listen to question 1', exact: true })).toBeVisible()
  await expect(choices.locator('.is-correct .opt-body .ar-line')).toHaveText(r.ar)
  await expect(page.locator('.exam-opts')).toHaveCount(exam.rows.filter((x) => x.opts).length)
  // The points of each question, by level: 699 in all.
  await expect(page.locator('.exam-row').first().locator('.exam-head .tag')).toHaveText(['CE · Test 1 · Q1', 'Level A1', '3 pts', 'Important'])
  const pts = await page.locator('.exam-head .tag-pts').allTextContents()
  expect(pts).toHaveLength(39)
  expect([pts[0], pts[4], pts[10], pts[19], pts[29], pts[38]]).toEqual(['3 pts', '9 pts', '15 pts', '21 pts', '26 pts', '33 pts'])
  expect(pts.reduce((s, p) => s + parseInt(p), 0)).toBe(699)
  await toggle(page, 'Correct answer only')
  await expect(page.getByRole('list', { name: /^Choices of/ })).toHaveCount(0)
  // The correct answer alone keeps its card: the letter, the French, the Arabic, and its speaker inside.
  const only = page.getByRole('list', { name: 'Correct answer of question 1', exact: true }).locator('li.is-correct')
  await expect(only).toHaveText(`${r.letter}${r.fr}${r.ar}`)
  await expect(only.getByRole('button', { name: 'Listen to question 1', exact: true })).toBeVisible()
  // Remembered after a reload; a test without choices says so.
  await page.reload()
  await expect(await option(page, 'Correct answer only')).toBeChecked()
  await page.keyboard.press('Escape')
  await toggle(page, 'Correct answer only')
  // Écoute has its choices too, except where the source has only pictures or audio.
  const co = exams.ecoute.find((e) => e.id === 1)
  const c = co.rows.find((x) => x.opts)
  await go('#/exam-ecoute/1')
  await expect(page.locator('.exam-row').first().locator('.tag-id')).toHaveText('CO · Test 1 · Q1')
  await expect(page.locator('.exam-opts')).toHaveCount(co.rows.filter((x) => x.opts).length)
  await expect(page.getByRole('list', { name: `Choices of question ${c.no}`, exact: true }).locator('.is-correct span[lang="fr"]')).toHaveText(c.fr)
  await expect(await option(page, 'Correct answer only')).toBeVisible()
  await page.keyboard.press('Escape')
  await go('#/exam-ecoute/42')
  await expect(page.getByText('The choices of this test are not available')).toBeVisible()
})

test('exams: Free tests 1 and 2 and the old test 41 are hidden', async ({ page, go }) => {
  for (const s of ['lecture', 'ecoute']) {
    await go(`#/exam-${s}/1`)
    await expect(page.getByLabel('Choose a test').locator('option')).toHaveCount(44)
    const names = await page.getByLabel('Choose a test').locator('option').allTextContents()
    expect(names.some((n) => /Free test|قديم/.test(n))).toBe(false)
    expect(names).toContain('Compréhension 41 (جديد)')
    await go(`#/exam-${s}/F1`)
    await expect(page.getByRole('alert')).toContainText('does not exist')
  }
  // The last test leads to no hidden test, and no question says it is also in one.
  await go('#/exam-lecture/44')
  await expect(page.getByRole('navigation', { name: 'Tests', exact: true }).getByRole('button', { name: /^Next test/ })).toBeDisabled()
  await expect(page.locator('.exam-dup', { hasText: /(^|, )(41|F1|F2)-/ })).toHaveCount(0)
})

test('exams: one question at a time, with next and previous', async ({ page, go }) => {
  await go('#/exam-lecture/2')
  const rows = page.locator('.exam-row')
  await expect(rows).toHaveCount(39)
  await toggle(page, 'One by one')
  await expect(rows).toHaveCount(1)
  await expect(rows.locator('.tag-id')).toHaveText('CE · Test 2 · Q1')
  const nav = page.getByRole('navigation', { name: 'Questions' })
  await nav.getByRole('button', { name: 'Next question' }).click()
  await expect(rows.locator('.tag-id')).toHaveText('CE · Test 2 · Q2')
  await page.keyboard.press('ArrowRight')
  await expect(rows.locator('.tag-id')).toHaveText('CE · Test 2 · Q3')
  await page.keyboard.press('ArrowLeft')
  await expect(rows.locator('.tag-id')).toHaveText('CE · Test 2 · Q2')
  // The question is chosen at the top; the buttons under it stay within the test.
  const picker = page.locator('.exam-qnav')
  await picker.getByLabel('Go to question').selectOption({ label: 'Question 39' })
  await expect(picker).toContainText('39 / 39')
  await expect(nav.getByRole('button', { name: 'Next question' })).toBeDisabled()
  await expect(nav.getByRole('button', { name: 'Previous question' })).toBeEnabled()
  // The arrow key goes on to the next test, and back to the last question of the test before.
  await page.locator('.exam h2').click()
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/exam-lecture\/3\/1$/)
  await expect(rows.locator('.tag-id')).toHaveText('CE · Test 3 · Q1')
  await expect(nav.getByRole('button', { name: 'Previous question' })).toBeDisabled()
  await page.keyboard.press('ArrowLeft')
  await expect(rows.locator('.tag-id')).toHaveText('CE · Test 2 · Q39')
  // Remembered after a reload; the filters work on the questions shown one at a time.
  await page.reload()
  await expect(rows.locator('.tag-id')).toHaveText('CE · Test 2 · Q39')
  await picker.getByLabel('Go to question').selectOption({ label: 'Question 1' })
  await page.getByLabel('Question 1 important').check()
  await nav.getByRole('button', { name: 'Next question' }).click()
  await page.getByLabel('Question 2 important').check()
  await toggle(page, /^Important only/)
  await expect(picker).toContainText('1 / 2')
  await expect(rows.locator('.tag-id')).toHaveText('CE · Test 2 · Q1')
  await toggle(page, /^Important only/)
  await toggle(page, 'All questions')
  await expect(rows).toHaveCount(39)
  await expect(nav).toHaveCount(0)
  await expect(picker).toHaveCount(0)
})

test('exams: the link names the question shown one at a time', async ({ page, go }) => {
  const rows = page.locator('.exam-row')
  // Opened from a link: straight to the question, one at a time.
  await go('#/exam-lecture/14/12')
  await expect(rows).toHaveCount(1)
  await expect(rows.locator('.tag-id')).toHaveText('CE · Test 14 · Q12')
  await expect(await option(page, 'One by one')).toBeChecked()
  await page.keyboard.press('Escape')
  // The link follows the question, without adding steps to the history.
  const steps = await page.evaluate(() => history.length)
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/#\/exam-lecture\/14\/13$/)
  await page.getByRole('navigation', { name: 'Questions' }).getByRole('button', { name: 'Previous question' }).click()
  await expect(page).toHaveURL(/#\/exam-lecture\/14\/12$/)
  expect(await page.evaluate(() => history.length)).toBe(steps)
  await page.reload()
  await expect(rows.locator('.tag-id')).toHaveText('CE · Test 14 · Q12')
  // Typed or pasted again: the page goes to that question.
  await go('#/exam-lecture/14/30')
  await expect(rows.locator('.tag-id')).toHaveText('CE · Test 14 · Q30')
  // Every question on the page: the link names only the test.
  await toggle(page, 'All questions')
  await expect(page).toHaveURL(/#\/exam-lecture\/14$/)
  await expect(rows).toHaveCount(39)
  // Écoute too, and on to the next test.
  await go('#/exam-ecoute/3/39')
  await expect(rows.locator('.tag-id')).toHaveText('CO · Test 3 · Q39')
  await page.getByRole('navigation', { name: 'Tests' }).getByRole('button', { name: /^Next test/ }).click()
  await expect(page).toHaveURL(/#\/exam-ecoute\/4\/1$/)
  await expect(rows.locator('.tag-id')).toHaveText('CO · Test 4 · Q1')
  // A question that does not exist opens the first one.
  await go('#/exam-ecoute/4/99')
  await expect(rows.locator('.tag-id')).toHaveText('CO · Test 4 · Q1')
})

test('exams: the headers above the questions can be hidden', async ({ page, go }) => {
  await go('#/exam-ecoute/1')
  await expect(page.locator('.exam-head')).toHaveCount(39)
  await toggle(page, 'Hide headers')
  await expect(page.getByRole('list', { name: 'Active filters' })).toContainText('Headers hidden')
  await expect(page.locator('.exam-head')).toHaveCount(0)
  await expect(page.locator('.exam-row')).toHaveCount(39)
  await page.reload()
  await expect(page.locator('.exam-head')).toHaveCount(0)
  await toggle(page, 'Hide headers')
  await expect(page.locator('.exam-head')).toHaveCount(39)
})

test('exams: the question asked is shown above the choices and can be hidden', async ({ page, go }) => {
  await go('#/exam-lecture/15/4')
  const card = page.locator('.exam-row .exam-q')
  await expect(card.locator('.exam-q-fr')).toHaveText('À qui est destinée cette annonce ?')
  await expect(card.locator('.exam-q-body .ar')).not.toBeEmpty()
  await expect(card.getByRole('button', { name: 'Edit the translation of the question of question 4' })).toBeVisible()
  // The text read comes under the question, each paragraph with its Arabic, and it can be listened to.
  const doc = card.getByRole('region', { name: 'Text of question 4' })
  await expect(doc.locator('.doc-fr')).toHaveText(['Prière de n’emporter ni les draps de bain, ni les objets appartenant au bar de la chambre.', 'Nous vous remercions de votre compréhension.', 'La direction de l’hôtel'])
  await expect(doc.locator('.doc-ar')).toHaveCount(3)
  for (const ar of await doc.locator('.doc-ar').all()) await expect(ar).not.toBeEmpty()
  await expect(doc.getByRole('button', { name: 'Listen to the text of question 4' })).toBeVisible()
  await expect(doc.getByRole('button', { name: 'Edit the translation of the text of question 4' })).toBeVisible()
  // In listening, the question is the one read at the end of the recording.
  await go('#/exam-ecoute/24/12')
  await expect(card.locator('.exam-q-kicker')).toHaveText('Question · in the recording')
  await expect(card.locator('.exam-q-fr')).toHaveText('Quel conseil cette étudiante donne-t-elle au jeune homme ?')
  // The transcript is under the question, closed until asked for; the recording replaces reading aloud.
  const transcript = card.getByRole('region', { name: 'Transcript of question 12' }).locator('.doc-fr')
  await expect(transcript).toHaveCount(0)
  await card.getByRole('button', { name: 'Show the transcript' }).click()
  await expect(transcript).toBeVisible()
  await expect(page.locator('.exam-row .q-media audio')).toHaveCount(1)
  await expect(card.getByRole('button', { name: /^Listen to the (transcript|question) of question 12$/ })).toHaveCount(0)
  await card.getByRole('button', { name: 'Hide the transcript' }).click()
  await expect(transcript).toHaveCount(0)
  await card.getByRole('button', { name: 'Show the transcript' }).click()
  await expect(transcript).toContainText('Je suis Tunisien et je viens d')
  await toggle(page, 'Hide questions')
  await expect(page.getByRole('list', { name: 'Active filters' })).toContainText('Questions hidden')
  await expect(card).toHaveCount(0)
  await expect(page.locator('.exam-row .exam-opts')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.exam-row')).toHaveCount(1)
  await expect(card).toHaveCount(0)
  await toggle(page, 'Hide questions')
  await expect(card).toHaveCount(1)
})

test('exams: choices that look alike carry a warning', async ({ page, go }) => {
  await go('#/exam-lecture/17/29')
  const note = page.locator('.exam-row').getByRole('note')
  await expect(note).toContainText('Similar choices: A and B (handicap, travail)')
  await expect(page.locator('.exam-opts li.is-similar')).toHaveCount(2)
  await expect(page.locator('.exam-opts li').nth(1)).toHaveClass(/is-similar/)
  // Not on choices that do not look alike, and not when only the correct answer is shown.
  await go('#/exam-lecture/1/1')
  await expect(page.locator('.exam-row .exam-similar')).toHaveCount(0)
  await go('#/exam-lecture/17/29')
  await toggle(page, 'Correct answer only')
  await expect(page.locator('.exam-row .exam-similar')).toHaveCount(0)
  await toggle(page, 'Correct answer only')
})

test('exams: the same answer under a different question carries a warning with links', async ({ page, go }) => {
  await go('#/exam-lecture/4/8')
  const note = page.locator('.exam-row').getByRole('note').filter({ hasText: 'Same answer, different question' })
  await expect(note).toContainText('Que propose le club « Images » ?')
  await expect(note.getByRole('list', { name: 'Questions with the same answer' }).getByRole('link')).toHaveText(['Test 18 · Q4', 'Test 36 · Q5', 'Test 39 · Q4'])
  // The link opens that question.
  await note.getByRole('list', { name: 'Questions with the same answer' }).getByRole('link', { name: 'Test 18 · Q4' }).click()
  await expect(page).toHaveURL(/#\/exam-lecture\/18\/4$/)
  await expect(page.locator('.exam-row .tag-id')).toHaveText('CE · Test 18 · Q4')
  await expect(page.locator('.exam-row .exam-same-answer')).toContainText('Que propose Jardimarché ?')
  // Écoute too; and not on the same question asked again in other words, nor on other questions.
  await go('#/exam-ecoute/1/9')
  await expect(page.locator('.exam-row .exam-same-answer')).toContainText('Que veut faire le client ?')
  // The icon beside the answer opens those questions with all their choices.
  await go('#/exam-lecture/4/8')
  const icon = page.getByRole('button', { name: 'Questions with the same answer as question 8' })
  await expect(page.locator('.exam-opts li.is-correct').first().locator('.opt-end').getByRole('button', { name: /^Questions with the same answer/ })).toBeVisible()
  await expect(icon).toHaveAttribute('aria-expanded', 'false')
  await icon.click()
  const panel = page.getByRole('region', { name: 'Questions with the same answer as question 8' })
  await expect(panel.locator('.same-q')).toHaveCount(3 + 6)
  const other = exams.lecture.find((e) => String(e.id) === '18').rows.find((r) => r.no === 4)
  const choices = panel.getByRole('list', { name: 'Choices of test 18 question 4' })
  await expect(choices.getByRole('listitem')).toHaveText(other.opts.map((o, i) => `${'ABCD'[i]}${o}`))
  await expect(choices.locator('li.is-correct .opt-letter')).toHaveText(other.letter)
  await icon.click()
  await expect(panel).toHaveCount(0)
  // Not beside an answer that has no such question.
  await go('#/exam-lecture/1/1')
  await expect(page.getByRole('button', { name: /^Questions with the same answer/ })).toHaveCount(0)
  await go('#/exam-lecture/8/7')
  await expect(page.locator('.exam-row .exam-same-answer')).toHaveCount(0)
  await go('#/exam-lecture/1/1')
  await expect(page.locator('.exam-row .exam-same-answer')).toHaveCount(0)
})

test('exams: a correct answer that is a wrong choice in another question is pointed out', async ({ page, go }) => {
  await go('#/exam-ecoute/6/11')
  const note = page.locator('.exam-row').getByRole('note').filter({ hasText: 'Correct here, wrong elsewhere' })
  const list = note.getByRole('list', { name: 'Questions where this answer is wrong' })
  // Folded: the questions are listed once it is opened.
  await expect(list).toBeHidden()
  await note.getByText('Correct here, wrong elsewhere').click()
  await expect(list).toBeVisible()
  await expect(list).toContainText('Test 18 · Q16 (choice B)')
  await expect(list).toContainText('Où sera Sophia à 19h ?')
  // The icon beside the answer shows that question, its own answer, and the same words marked wrong there.
  await page.getByRole('button', { name: 'Questions with the same answer as question 11' }).click()
  const choices = page.getByRole('region', { name: 'Questions with the same answer as question 11' }).getByRole('list', { name: 'Choices of test 18 question 16' })
  await expect(choices.locator('li.is-trap')).toContainText('BAu cinéma.')
  await expect(choices.locator('li.is-trap')).toContainText('wrong here')
  await expect(choices.locator('li.is-correct .opt-letter')).toHaveText('C')
})

test('exams: the filter shows only the questions whose choices look alike', async ({ page, go }) => {
  const expected = exams.lecture.find((e) => e.id === 17).rows.filter((r) => r.opts && similar(r.opts)).map((r) => String(r.no))
  expect(expected).toContain('29')
  await go('#/exam-lecture/17')
  await expect(await option(page, /^Similar choices only/)).toBeVisible()
  await page.keyboard.press('Escape')
  await toggle(page, /^Similar choices only/)
  await expect(page.getByRole('list', { name: 'Active filters' })).toContainText('Similar choices only')
  await expect(page.locator('.exam-row .arg-n')).toHaveText(expected)
  // Every question shown carries the warning; one by one goes through them only.
  await expect(page.locator('.exam-row .exam-similar')).toHaveCount(expected.length)
  await toggle(page, 'One by one')
  await expect(page.locator('.exam-qnav')).toContainText(`1 / ${expected.length}`)
  await toggle(page, 'All questions')
  await page.getByRole('list', { name: 'Active filters' }).getByRole('button', { name: /Similar choices only/ }).click()
  await expect(page.locator('.exam-row')).toHaveCount(39)
})

test('exams: key words of the question and of the answer are highlighted, and can be turned off', async ({ page, go }) => {
  await go('#/exam-lecture/4/8')
  const row = page.locator('.exam-row')
  // In the question asked and its text, in yellow; in the correct answer, in red.
  await expect(row.locator('.exam-q-fr mark.kw-content')).toHaveText(['Jardimarché'])
  const content = await row.locator('mark.kw-content').allTextContents()
  expect(new Set(content.map((w) => w.toLowerCase())).size).toBeGreaterThanOrEqual(3)
  await expect(row.locator('li.is-correct mark.kw-answer')).toHaveText(['participer', 'concours'])
  await expect(row.locator('li:not(.is-correct) mark')).toHaveCount(0)
  // The text reads the same: the marks only add colour.
  await expect(row.locator('li.is-correct .arg-fr')).toHaveText('De participer à un concours')
  await toggle(page, 'Highlight key words')
  await expect(page.getByRole('list', { name: 'Active filters' })).toContainText('Key words off')
  await expect(row.locator('mark')).toHaveCount(0)
  await page.reload()
  await expect(row.locator('.exam-q-fr')).toBeVisible()
  await expect(row.locator('mark')).toHaveCount(0)
  await toggle(page, 'Highlight key words')
  await expect(row.locator('li.is-correct mark.kw-answer')).toHaveCount(2)
})

test('exams: any word can be highlighted or un-highlighted by hand, saved and synced', async ({ page, go, cloud }) => {
  await go('#/exam-lecture/4/8')
  const row = page.locator('.exam-row')
  await expect(row.locator('.kw-pick')).toHaveCount(0)
  await toggle(page, 'Mark words')
  await expect(page.getByRole('status').filter({ hasText: 'Tap any word' })).toBeVisible()
  // A word of a wrong choice: highlighted.
  const b = row.locator('.exam-opts li').nth(1)
  await b.locator('.kw-pick', { hasText: 'courses' }).click()
  await expect(b.locator('mark')).toHaveText(['courses'])
  // A key word of the question: its highlight taken away there only, not in the text.
  await row.locator('.exam-q-fr mark', { hasText: 'Jardimarché' }).click()
  await expect(row.locator('.exam-q-fr mark')).toHaveCount(0)
  await expect(row.locator('.doc-pair mark', { hasText: /JARDIMARCHÉ/ })).toHaveCount(1)
  // Only the word tapped: the same word elsewhere in the text stays as it was.
  const doc = row.getByRole('region', { name: 'Text of question 8' })
  await doc.locator('.kw-pick', { hasText: 'jardin' }).first().click()
  await expect(doc.locator('mark', { hasText: /^jardin$/ })).toHaveCount(1)
  await expect.poll(() => Object.values(cloud.edits).map((v) => v[0])).toEqual([expect.stringMatching(/^\+o1:3 \+d:\d+ -q:2$/)])
  // Kept after a reload, and shown with the marking turned off.
  await page.reload()
  await expect(b.locator('mark')).toHaveText(['courses'])
  await expect(row.locator('.exam-q-fr mark')).toHaveCount(0)
  await expect(row.locator('.kw-pick')).toHaveCount(0)
  // Tapped again, both are back as they were.
  await toggle(page, 'Mark words')
  await b.locator('mark', { hasText: 'courses' }).click()
  await doc.locator('mark', { hasText: /^jardin$/ }).click()
  await row.locator('.exam-q-fr .kw-pick', { hasText: 'Jardimarché' }).click()
  await expect(doc.locator('mark', { hasText: /^jardin$/ })).toHaveCount(0)
  await expect(b.locator('mark')).toHaveCount(0)
  await expect(row.locator('.exam-q-fr mark')).toHaveText(['Jardimarché'])
})

test('exams: the translation can be hidden, and is remembered', async ({ page, go }) => {
  await go('#/exam-lecture/15/4')
  const row = page.locator('.exam-row')
  const arabic = row.locator('[lang="ar"]')
  await expect(arabic.first()).toBeVisible()
  await toggle(page, 'Hide translation')
  await expect(page.getByRole('list', { name: 'Active filters' })).toContainText('Translation hidden')
  for (const ar of await arabic.all()) await expect(ar).toBeHidden()
  // The French stays: the question, the text, the choices and the speakers.
  await expect(row.locator('.exam-q-fr')).toBeVisible()
  await expect(row.locator('.doc-fr').first()).toBeVisible()
  await expect(row.getByRole('button', { name: 'Listen to the text of question 4' })).toBeVisible()
  await expect(row.locator('li.is-correct .arg-fr')).toBeVisible()
  await page.reload()
  await expect(row.locator('.exam-q-fr')).toBeVisible()
  for (const ar of await arabic.all()) await expect(ar).toBeHidden()
  await toggle(page, 'Hide translation')
  await expect(arabic.first()).toBeVisible()
})

test('exams: in edit mode every French text can be corrected, and the Arabic of the text too', async ({ page, go, cloud }) => {
  const r = exams.lecture.find((e) => e.id === 1).rows[8]
  await go('#/exam-lecture/1/9')
  const card = page.locator('.exam-row')
  // No French pencil until edit mode is on.
  await expect(page.getByRole('button', { name: /^Edit the French/ })).toHaveCount(0)
  await toggle(page, 'Edit texts')
  await expect(page.getByRole('button', { name: /^Edit the French/ })).toHaveCount(6)
  // A choice.
  await page.getByRole('button', { name: 'Edit the French of choice B of question 9' }).click()
  const box = page.getByLabel('French text of choice B of question 9')
  await expect(box).toHaveValue(r.opts[1])
  await box.fill('Un  titre de transport valide')
  await page.keyboard.press('Enter')
  await expect(card.locator('.exam-opts li').nth(1)).toHaveText('BUn titre de transport valide')
  await expect.poll(() => Object.values(cloud.edits).map((v) => v[0])).toEqual(['Un titre de transport valide'])
  // The text keeps its lines: Enter is a new line, Ctrl + Enter saves.
  await page.getByRole('button', { name: 'Edit the French of the text of question 9' }).click()
  const text = page.getByLabel('French text of the text of question 9')
  await text.press('End')
  await text.press('Control+End')
  await text.press('Enter')
  await text.pressSequentially('P.S. Merci.')
  await text.press('Control+Enter')
  await expect(page.getByRole('region', { name: 'Text of question 9' }).locator('.doc-fr')).toHaveText(r.doc + '\nP.S. Merci.')
  // Kept after a reload, and the original is one click away.
  await page.reload()
  await expect(page.getByRole('region', { name: 'Text of question 9' }).locator('.doc-fr')).toHaveText(r.doc + '\nP.S. Merci.')
  await page.getByRole('button', { name: 'Edit the French of the text of question 9 (edited)' }).click()
  await page.getByRole('button', { name: 'النص الأصلي' }).click()
  await expect(page.getByRole('region', { name: 'Text of question 9' }).locator('.doc-fr')).toHaveText(r.doc)
  // The Arabic of the text has its own pencil.
  if (r.docar) {
    await page.getByRole('button', { name: 'Edit the translation of the text of question 9' }).click()
    await page.getByLabel('Arabic translation of the text of question 9').fill('سيدتي،\nنص جديد')
    await page.keyboard.press('Control+Enter')
    await expect(card.locator('.doc-ar-box .ar')).toHaveText('سيدتي،\nنص جديد')
    // Out of edit mode it is shown paragraph by paragraph next to the French.
    await toggle(page, 'Edit texts')
    await expect(card.locator('.doc-ar')).toHaveText(['سيدتي،\nنص جديد'])
    await toggle(page, 'Edit texts')
  }
  await toggle(page, 'Edit texts')
  await expect(page.getByRole('button', { name: /^Edit the French/ })).toHaveCount(0)
})

test('exams: important questions, their filter and their sync', async ({ page, go, cloud }) => {
  cloud.important['listening-1-5'] = [1, 1000]
  await go('#/exam-lecture/1')
  await page.getByLabel('Question 3 important').check()
  await page.getByLabel('Question 20 important').check()
  await page.getByLabel('Question 20 wrong').check()
  await expect(page.locator('.important-count')).toContainText('2 important')
  await expect(page.locator('.exam-row.is-important')).toHaveCount(2)
  await expect.poll(() => cloud.important['reading-1-3']?.[0]).toBe(1)
  expect(cloud.data['reading-1-3']).toBeUndefined() // the wrong-answer marks are not touched
  await expect(await option(page, /^Important only/)).toHaveAccessibleName('Important only 2')
  await toggle(page, /^Important only/)
  await expect(page.locator('.exam-row')).toHaveCount(2)
  await toggle(page, /^Wrong only/)
  await expect(page.locator('.exam-row')).toHaveCount(1)
  await toggle(page, /^Wrong only/)
  await page.getByLabel('Question 3 important').click() // leaves the filtered list at once
  await expect(page.locator('.exam-row')).toHaveCount(1)
  await expect.poll(() => cloud.important['reading-1-3']?.[0]).toBe(0)
  await page.reload()
  await expect(page.getByLabel('Question 20 important')).toBeChecked()
  await expect(page.getByLabel('Question 3 important')).not.toBeChecked()
  // A tick made on another device arrives.
  await go('#/exam-ecoute/1')
  await expect(page.getByLabel('Question 5 important')).toBeChecked()
  await expect(await option(page, /^Important only/)).toHaveAccessibleName('Important only 1')
  await toggle(page, /^Important only/)
  await expect(page.locator('.exam-row')).toHaveCount(1)
})

test('exams: next, arrow keys, chooser and last test', async ({ page, go }) => {
  await go('#/exam-lecture/1')
  await expect(page.locator('.exam h2')).toHaveText('Compréhension 1')
  await page.getByRole('navigation', { name: 'Tests', exact: true }).getByRole('button', { name: /^Next test/ }).click()
  await expect(page).toHaveURL(/exam-lecture\/2$/)
  await expect(page.locator('.exam h2')).toHaveText('Compréhension 2')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.exam h2')).toHaveText('Compréhension 3')
  await page.getByLabel('Choose a test').selectOption({ label: 'Compréhension 44' })
  await expect(page).toHaveURL(/exam-lecture\/44$/)
  // The first page of a section offers to continue with the last test opened there.
  await go('#/exam-ecoute')
  await expect(page.getByRole('link', { name: /^Continue/ })).toHaveText(/Compréhension 1/)
  await go('#/exam-lecture')
  await page.getByRole('link', { name: /^Continue/ }).click()
  await expect(page.locator('.exam h2')).toHaveText('Compréhension 44')
  await go('#/exam-lecture/999')
  await expect(page.getByRole('alert')).toContainText('does not exist')
})

test('exams: wrong marks, filter, sync both ways and only on these tabs', async ({ page, go, cloud }) => {
  cloud.data['listening-1-5'] = [1, 1000]
  await go('#/')
  await expect(page.locator('.section-card')).toHaveCount(8)
  expect(cloud.requests).toBe(0)
  await go('#/exam-lecture/1')
  await page.getByLabel('Question 7 wrong').check()
  await page.getByLabel('Question 39 wrong').check()
  await expect(page.locator('.wrong-count')).toContainText('2 wrong')
  await expect.poll(() => cloud.data['reading-1-39']?.[0]).toBe(1)
  await expect(await option(page, /^Wrong only/)).toHaveAccessibleName('Wrong only 2')
  await toggle(page, /^Wrong only/)
  // Each choice that is on shows under the bar as a chip that turns it off.
  await expect(page.getByRole('button', { name: 'Remove filter: Wrong only' })).toBeVisible()
  await expect(page.locator('.exam-bar').getByRole('button', { name: /^Filter/ })).toContainText('1')
  await expect(page.locator('.exam-bar').getByRole('button', { name: /^View/ })).not.toContainText('1')
  await expect(page.locator('.exam-row')).toHaveCount(2)
  await page.getByLabel('Question 39 wrong').click() // clearing it removes the row from this view
  await expect(page.locator('.exam-row')).toHaveCount(1)
  await expect.poll(() => cloud.data['reading-1-39']?.[0]).toBe(0)
  await page.reload()
  await expect(page.getByLabel('Question 7 wrong')).toBeChecked()
  await expect(page.getByLabel('Question 39 wrong')).not.toBeChecked()
  // A mark made on another device arrives; clearing one there clears it here.
  await go('#/exam-ecoute/1')
  await expect(page.getByLabel('Question 5 wrong')).toBeChecked()
  cloud.data['reading-1-7'] = [0, Date.now() + 1000]
  await go('#/exam-lecture/1')
  await page.reload()
  await expect(page.locator('.sync-status')).toContainText('متزامن')
  await expect(page.getByLabel('Question 7 wrong')).not.toBeChecked()
})

test('exams: marks of the older app and transfer code', async ({ page, go, cloud }) => {
  await go()
  await page.evaluate(() => localStorage.setItem('tcf_wrong_v1', '["reading-41b-3"]'))
  await page.reload()
  await go('#/exam-lecture/41b')
  await expect(page.getByLabel('Question 3 wrong')).toBeChecked()
  await page.locator('.sync-panel summary').click()
  const box = page.getByLabel('Transfer code')
  await page.getByRole('button', { name: 'نسخ الكود' }).click()
  await expect(box).toHaveValue('TCFW1:' + Buffer.from('["reading-41b-3"]').toString('base64'))
  await box.fill('nonsense')
  await page.getByRole('button', { name: 'دمج' }).click()
  await expect(page.locator('.sync-panel [role=status]')).toHaveText('الكود غير صحيح')
  const code = 'TCFW1:' + Buffer.from('["reading-41b-4"]').toString('base64')
  await box.fill(code)
  await page.getByRole('button', { name: 'دمج' }).click()
  await expect(page.getByLabel('Question 4 wrong')).toBeChecked()
  await expect(page.getByLabel('Question 3 wrong')).toBeChecked()
  page.once('dialog', (d) => d.dismiss())
  await page.getByRole('button', { name: 'استبدال' }).click()
  await expect(page.getByLabel('Question 3 wrong')).toBeChecked()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'استبدال' }).click()
  await expect(page.getByLabel('Question 3 wrong')).not.toBeChecked()
  await expect.poll(() => cloud.data['reading-41b-3']?.[0]).toBe(0)
})

test('translations: the pencil corrects the Arabic everywhere, syncs and can be undone', async ({ page, go, cloud }) => {
  const row = (no) => page.locator('.exam-row').nth(no - 1)
  const original = exams.lecture.find((e) => e.id === 7).rows[11]
  expect(original.ar).toBe('حارس أمن')
  await go('#/exam-lecture/7')
  const pencil = page.getByRole('button', { name: /^Edit the translation of question 12\b/ })
  const box = page.getByLabel('Arabic translation of question 12')
  // Escape and the cancel button change nothing; arrow keys in the box do not change the test.
  await pencil.click()
  await expect(box).toBeFocused()
  await expect(box).toHaveValue(original.ar)
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/exam-lecture\/7$/)
  await box.fill('')
  await expect(page.getByRole('button', { name: 'حفظ' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(row(12).locator('.ar:not(.exam-q .ar)')).toHaveText(original.ar)
  await expect(pencil).toBeFocused()
  await pencil.click()
  await box.fill('  رجل   أمن ')
  await page.getByRole('button', { name: 'حفظ' }).click()
  await expect(row(12).locator('.ar:not(.exam-q .ar)')).toHaveText('رجل أمن')
  await expect.poll(() => Object.values(cloud.edits).map((v) => v[0])).toEqual(['رجل أمن'])
  await page.reload()
  await expect(row(12).locator('.ar:not(.exam-q .ar)')).toHaveText('رجل أمن')
  // Another device changes it; the newest change wins.
  const [key] = Object.keys(cloud.edits)
  cloud.edits[key] = ['حارس', Date.now() + 60_000]
  await page.reload()
  await expect(row(12).locator('.ar:not(.exam-q .ar)')).toHaveText('حارس')
  // Back to the original, also when the other device's clock is ahead.
  await pencil.click()
  await page.getByRole('button', { name: 'الترجمة الأصلية' }).click()
  await expect(row(12).locator('.ar:not(.exam-q .ar)')).toHaveText(original.ar)
  await expect.poll(() => cloud.edits[key][0]).toBe('')
  // Broken entries in the database are ignored.
  cloud.edits[key] = [{ bad: 1 }, Date.now() + 120_000]
  await page.reload()
  await expect(row(12).locator('.ar:not(.exam-q .ar)')).toHaveText(original.ar)
})

test('translations: a correction shows on the question bank too, and is kept without a connection', async ({ page, go, cloud }) => {
  const text = (fr) => fr.toLowerCase().replaceAll('’', "'").replace(/[\s.]+$/, '')
  const q = load('qcm-reading').questions.find((x) => x.id === 'ce-001')
  const exam = exams.lecture.find((e) => e.rows.some((r) => text(r.fr) === text(q.options[q.answer])))
  const r = exam.rows.find((x) => text(x.fr) === text(q.options[q.answer]))
  cloud.refuse = true
  await go('#/exam-lecture/qcm')
  await page.getByRole('searchbox').fill(q.question)
  const card = page.locator('#ce-001')
  await card.getByRole('button', { name: /^Edit the translation/ }).click()
  await page.getByLabel('Arabic translation of the correct answer').fill('ترجمة جديدة')
  await page.keyboard.press('Enter')
  await expect(card.locator('.ar')).toHaveText('الإجابة: ترجمة جديدة')
  await expect(card.locator('.ar-local')).toBeVisible()
  await go(`#/exam-lecture/${exam.id}`)
  await expect(page.locator('.exam-row').nth(r.no - 1).locator('.ar:not(.exam-q .ar)')).toHaveText('ترجمة جديدة')
  // Sent as soon as the database answers again.
  cloud.refuse = false
  await page.reload()
  await expect.poll(() => Object.values(cloud.edits).map((v) => v[0])).toEqual(['ترجمة جديدة'])
  await expect(page.locator('.ar-local')).toHaveCount(0)
})

test('question banks: most repeated first, filters, answers shown or hidden for practice', async ({ page, go }) => {
  const LV = ['B2', 'C1', 'C2']
  for (const [path, file] of [['lecture', 'qcm-reading'], ['ecoute', 'qcm-listening']]) {
    const qs = file === 'qcm-reading' ? readingBank() : load(file).questions
    const sorted = [...qs].sort((a, b) => b.tests.length - a.tests.length || LV.indexOf(a.level) - LV.indexOf(b.level) || a.n - b.n)
    await go(`#/exam-${path}/1`)
    await page.getByRole('link', { name: 'Questions B2–C2' }).click()
    await expect(page).toHaveURL(new RegExp(`exam-${path}/qcm$`))
    const cards = page.locator('.qcm-card')
    await expect(cards).toHaveCount(20)
    expect(await cards.evaluateAll((els) => els.map((e) => e.id))).toEqual(sorted.slice(0, 20).map((q) => q.id))
    // Answers are shown: exactly one correct option per question, with key words highlighted.
    await expect(page.locator('.opt.is-correct')).toHaveCount(20)
    await expect(cards.first().locator('.opt.is-correct')).toContainText(sorted[0].options[sorted[0].answer])
    await expect(page.locator('.qcm-card .qcm-q .kw-q').first()).toBeVisible()
    await expect(page.locator('.qcm-card .qcm-text .kw-a').first()).toBeVisible()
    if (sorted[0].answerAr) await expect(cards.first().locator('.qcm-answer [lang=ar]')).toContainText(sorted[0].answerAr)
    await page.getByRole('button', { name: /^Show 20 more/ }).click()
    await expect(cards).toHaveCount(40)
    // Filters.
    await filterBy(page, 'C2')
    await expect(page.locator('.result-count')).toHaveText(`${qs.filter((q) => q.level === 'C2').length} questions`)
    await filterBy(page, 'Repeated 2+', 'checkbox')
    await expect(page.locator('.result-count')).toHaveText(`${qs.filter((q) => q.level === 'C2' && q.tests.length > 1).length} questions`)
    await page.getByRole('button', { name: 'Remove filter: Repeated 2+ times' }).click()
    await filterBy(page, 'All levels')
    await page.getByRole('searchbox').fill('zzzz')
    await expect(page.locator('.empty')).toBeVisible()
    await page.getByRole('searchbox').fill('')
    // Practice: every answer is hidden until you pick one.
    await page.getByRole('button', { name: /Hide all answers/ }).click()
    await expect(page.locator('.opt.is-correct')).toHaveCount(0)
    await expect(page.locator('.qcm-card .kw-a')).toHaveCount(0)
    const [q1, q2] = sorted
    await cards.nth(0).locator('button.opt').nth((q1.answer + 1) % 4).click()
    await expect(cards.nth(0).locator('.opt.is-wrong')).toHaveCount(1)
    await expect(cards.nth(0).locator('.opt.is-correct')).toContainText(q1.options[q1.answer])
    await expect(cards.nth(0).locator('.qcm-answer .bad')).toHaveText(`Not quite: the answer is ${'ABCD'[q1.answer]}.`)
    await cards.nth(1).locator('button.opt').nth(q2.answer).click()
    await expect(cards.nth(1).locator('.qcm-answer .ok')).toHaveText('Correct!')
    await expect(page.locator('.qcm-score')).toHaveText('1 correct of 2 answered')
    // Answers are kept after a reload; clearing them starts again.
    await page.reload()
    await page.getByRole('button', { name: /Hide all answers/ }).click()
    await expect(page.locator('.qcm-score')).toHaveText('1 correct of 2 answered')
    await expect(cards.nth(2).locator('button.opt')).toHaveCount(4)
    await page.getByRole('button', { name: 'Clear my answers' }).click()
    await expect(page.locator('.qcm-score')).toHaveText('0 correct of 0 answered')
    await expect(cards.nth(0).locator('button.opt')).toHaveCount(4)
    // The wrong answer stays recorded as a mistake, with its points, after the answers are cleared.
    const mk = page.getByRole('region', { name: 'My mistakes' })
    await expect(mk).toContainText('1 mistake to fix')
    await expect(mk).toContainText(`${{ B2: 21, C1: 26, C2: 33 }[q1.level]} points`)
    await mk.getByRole('button', { name: 'Try my mistakes again' }).click()
    await expect(page.locator('.result-count')).toHaveText('1 question')
    await expect(cards.nth(0).locator('.qcm-mk')).toContainText('My mistake ×1')
    await cards.nth(0).locator('button.opt').nth(q1.answer).click()
    await expect(cards.nth(0).locator('.qcm-mk')).toContainText('Corrected ×1')
    await expect(mk).toContainText('0 mistakes to fix')
    // Repeat only the mistakes selected, then clear them all.
    await expect(page.locator('.qcm-select input')).toHaveCount(1)
    await expect(mk.getByRole('button', { name: 'Repeat selected (0)' })).toBeDisabled()
    await page.locator('.qcm-select input').check()
    await mk.getByRole('button', { name: 'Repeat selected (1)' }).click()
    await expect(page.getByRole('list', { name: 'Active filters' })).toContainText('Repeating 1 selected')
    await expect(page.locator('.result-count')).toHaveText('1 question')
    await expect(cards.nth(0).locator('button.opt')).toHaveCount(4)
    page.once('dialog', (d) => d.accept())
    await mk.getByRole('button', { name: 'Clear all mistakes' }).click()
    await expect(mk).toHaveCount(0)
    await expect(page.locator('.result-count')).not.toHaveText('1 question')
    await page.getByRole('link', { name: 'Tests: answer keys' }).click()
    await expect(page.getByRole('list', { name: 'Tests' }).getByRole('link').first()).toBeVisible()
  }
})

test('reading bank: the questions of tests 41 to 44 once, one by one, and linked answers under each other', async ({ page, go }) => {
  const qs = readingBank()
  await go('#/exam-lecture/qcm')
  await expect(page.locator('.result-count')).toHaveText(`${qs.length} questions`)
  await expect(page.locator('.hero')).toContainText(`${qs.length} questions from 44 tests`)
  // A question of test 44, found by its words, once.
  const r = exams.lecture.find((e) => String(e.id) === '44').rows.find((x) => x.no === 39)
  await page.getByRole('searchbox').fill('adaptation climatique')
  await expect(page.locator('.qcm-card')).toHaveCount(1)
  await expect(page.locator('.qcm-card .qcm-q')).toHaveText(r.q)
  await expect(page.locator('.qcm-card .opt.is-correct')).toContainText(r.opts['ABCD'.indexOf(r.letter)])
  await expect(page.locator('.qcm-card .qcm-meta')).toContainText('T44 Q39')
  await page.getByRole('searchbox').fill('')
  // One by one, with the buttons and the arrow keys; remembered on this device.
  await filterBy(page, 'One by one')
  await expect(page.locator('.qcm-card')).toHaveCount(1)
  const nav = page.getByRole('navigation', { name: 'Questions' })
  await expect(nav).toContainText(`1 / ${qs.length}`)
  await nav.getByRole('button', { name: 'Next question' }).click()
  await expect(nav).toContainText(`2 / ${qs.length}`)
  await page.locator('h1').click()
  await page.keyboard.press('ArrowRight')
  await expect(nav).toContainText(`3 / ${qs.length}`)
  await page.keyboard.press('ArrowLeft')
  await expect(nav).toContainText(`2 / ${qs.length}`)
  await page.reload()
  await expect(page.locator('.qcm-card')).toHaveCount(1)
  await page.getByRole('button', { name: 'Remove filter: One by one' }).click()
  await expect(page.locator('.qcm-card')).toHaveCount(20)
  // Linked answers: the questions under each other, a group at a time, each saying where its answer is alike.
  await filterBy(page, 'Linked answers', 'checkbox')
  await expect(page.locator('.qcm-group-head').first()).toHaveText(/Linked answers · group 1/)
  const cards = page.locator('.qcm-card')
  expect(await cards.count()).toBeGreaterThanOrEqual(2)
  await expect(cards.locator('.qcm-links')).toHaveCount(await cards.count())
  // « Elle modifie le rapport au temps. » is right in one question and a wrong choice in another.
  await expect(page.locator('.qcm-link', { hasText: 'Elle modifie le rapport au temps' }).first()).toBeVisible()
  // Hidden in practice until answered: they would give the answer away.
  await page.getByRole('button', { name: /Hide all answers/ }).click()
  await expect(page.locator('.qcm-links')).toHaveCount(0)
})

for (const width of [320, 360, 390, 768, 1024, 1280]) {
  test(`no horizontal overflow and one-line tabs at ${width}px`, async ({ page, go }) => {
    await page.setViewportSize({ width, height: 800 })
    for (const hash of ['#/', '#/ecrit', '#/eo-tache2', '#/eo-tache2/3', '#/eo-tache3', '#/eo-tache3/eo3-32', '#/eo-questions', '#/eo-outils/t71-sieste-au-travail', '#/exam-lecture/27', '#/exam-ecoute/11', '#/exam-lecture/qcm', '#/exam-ecoute/qcm', '#/exam-prep', '#/exam-prep/ecrit', '#/topic/71', '#/about', '#/settings']) {
      await go(hash)
      await expect(page.locator('h1')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), hash).toBeLessThanOrEqual(0)
    }
    const tabs = await page.locator('.tab').evaluateAll((els) => els.map((e) => ({ top: e.getBoundingClientRect().top, clipped: e.scrollWidth > e.clientWidth + 1 })))
    expect(new Set(tabs.map((t) => Math.round(t.top))).size).toBe(1)
    expect(tabs.some((t) => t.clipped)).toBe(false)
  })
}

test('every Arabic text node is right to left and every French or English one left to right', async ({ page, go }) => {
  for (const hash of ['#/', '#/eo-tache2', '#/eo-tache2/8', '#/eo-tache3', '#/eo-tache3/eo3-09', '#/eo-questions', '#/eo-outils', '#/exam-lecture/1', '#/exam-ecoute/1', '#/exam-lecture/qcm', '#/exam-ecoute/qcm', '#/exam-prep', '#/about', '#/settings']) {
    await go(hash)
    await expect(page.locator('h1')).toBeVisible()
    for (const g of await page.getByRole('button', { name: 'English' }).all()) if ((await g.getAttribute('aria-pressed')) === 'false') await g.click()
    const ar = page.getByRole('button', { name: 'العربية' })
    if (await ar.count() && (await ar.getAttribute('aria-pressed')) === 'false') await ar.click()
    const bad = await page.evaluate(() => {
      const out = []
      const w = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT)
      while (w.nextNode()) {
        const t = w.currentNode.textContent.trim()
        const el = w.currentNode.parentElement
        if (!t || ['OPTION', 'SCRIPT', 'STYLE'].includes(el.tagName)) continue
        const arabic = /[؀-ۿ]/.test(t)
        if (arabic && (getComputedStyle(el).direction !== 'rtl' || el.closest('[lang]').lang !== 'ar')) out.push(t)
        if (!arabic && /[a-z]/i.test(t) && getComputedStyle(el).direction !== 'ltr') out.push(t)
      }
      return out
    })
    expect(bad, hash).toEqual([])
  }
})

test('each test says how many of its questions come in other tests and how many are new', async ({ page, go }) => {
  await go('#/exam-lecture/1')
  const sum = page.getByLabel('Questions repeated in other tests')
  await expect(sum).toContainText(/26 in other tests/i)
  await expect(sum).toContainText(/13 new/i)
  await expect(sum).toContainText('of 39 questions')
})

test('the first page of Lecture lists every test with its repeated, new, wrong and important questions', async ({ page, go }) => {
  const reading = exams.lecture
  await go('#/exam-lecture/1')
  await page.getByLabel('Question 7 wrong').check()
  await page.getByLabel('Question 3 important').check()
  await page.getByRole('link', { name: 'Tests: answer keys' }).click()
  await expect(page).toHaveURL(/#\/exam-lecture$/)
  const cards = page.getByRole('list', { name: 'Tests' }).getByRole('link')
  await expect(cards).toHaveCount(reading.length)
  const first = cards.filter({ hasText: /^Compréhension 1\b/ }).first()
  await expect(first).toContainText('26 in other tests')
  await expect(first).toContainText('13 new')
  await expect(first).toContainText('1 wrong')
  await expect(first).toContainText('1 important')
  const totals = page.getByRole('list', { name: 'All tests' })
  await expect(totals).toContainText(`${reading.length} tests`)
  // A question repeated in several tests counts once.
  await expect(totals).toContainText('1017 unique questions')
  await expect(totals).toContainText('1 wrong')
  await first.click()
  await expect(page.locator('.exam h2')).toHaveText(/^Compréhension 1/)
})

test('answer words: only in correct answers, never in a wrong choice, each linked to its questions', async ({ page, go }) => {
  const norm = (w) => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(?:l|d|j|m|n|s|t|c|qu|jusqu|lorsqu|puisqu)['’]/, '').replace(/-(?:t-)?(?:il|ils|elle|elles|on|je|tu|nous|vous)$/, '').replace(/['’-]+$/, '')
  // A word in all its forms: no feminine or plural ending.
  const stem = (w) => w.length <= 4 ? w : w.replace(/(?:es|s|x)$/, '').replace(/e?e$/, '')
  const stems = (t) => (t.match(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu) ?? []).map((x) => stem(norm(x)))
  const meanings = load('answer-words-ar')
  for (const [tab, file] of [['lecture', 'exam-reading'], ['ecoute', 'exam-listening']]) {
    const data = shown(file)
    await go(`#/exam-${tab}/words`)
    await expect(page.getByRole('link', { name: 'Answer words' })).toHaveAttribute('aria-current', 'page')
    const cards = page.getByRole('list', { name: 'Answer words' }).locator(':scope > li')
    await expect(cards.first()).toBeVisible()
    // Every word on the page, checked against the data.
    await page.evaluate(() => document.querySelectorAll('.word-card').forEach((d) => { d.open = true }))
    const words = await page.$$eval('.word-card', (cs) => cs.map((c) => ({
      forms: c.dataset.forms.split('|'),
      pair: c.classList.contains('is-pair'),
      count: Number(c.querySelector('.word-count').textContent.replace('×', '')),
      meaning: c.querySelector('.word-mean')?.textContent ?? '',
      uses: [...c.querySelectorAll('.word-uses > li')].map((li) => ({ ref: li.querySelector('a').textContent.match(/Test (\S+) · Q(\d+)/i).slice(1), answer: li.querySelector('span[lang=fr]').textContent })),
    })))
    expect(words.filter((w) => !w.pair).length).toBeGreaterThan(30)
    expect(words.filter((w) => w.pair).length).toBeGreaterThan(30)
    const wrongChoices = data.flatMap((e) => e.rows.flatMap((r) => (r.opts ?? []).filter((o, j) => j !== 'ABCD'.indexOf(r.letter))))
    const wrong = new Set(wrongChoices.flatMap(stems))
    // Two words side by side, by stem.
    const pairsOf = (t) => { const x = stems(t); return x.slice(1).map((b, i) => `${x[i]} ${b}`) }
    const wrongPairs = new Set(wrongChoices.flatMap(pairsOf))
    const row = (t, q) => data.find((e) => String(e.id) === t).rows.find((r) => r.no === Number(q))
    for (const w of words) {
      const s = w.forms[0].split(' ').map(stem).join(' ')
      expect(w.forms.every((x) => x.split(' ').map(stem).join(' ') === s), `${w.forms} are forms of one word`).toBe(true)
      // In no wrong choice, in any of its forms; a pair, never side by side in a wrong choice.
      expect((w.pair ? wrongPairs : wrong).has(s), `${w.forms} in a wrong choice`).toBe(false)
      // In two correct answers or more, each the correct answer of its question.
      expect(w.count).toBeGreaterThanOrEqual(2)
      expect(w.uses).toHaveLength(w.count)
      for (const u of w.uses) {
        const r = row(...u.ref)
        expect(u.answer, `${u.ref} correct answer`).toBe(r.opts['ABCD'.indexOf(r.letter)])
        expect(w.pair ? pairsOf(u.answer) : stems(u.answer)).toContain(s)
      }
      // With its meaning in Arabic.
      expect(w.meaning, `meaning of ${w.forms}`).not.toBe('')
      expect(w.forms.map((x) => meanings[x]).concat(meanings[s])).toContain(w.meaning)
    }
    // "stéréotypée" (one question) and "stéréotypes" (another) are one word, in two correct answers.
    if (tab === 'lecture') expect(words.find((w) => w.forms.includes('stereotypee'))?.count).toBe(2)
  }
  // A search narrows the list; a question link opens that question.
  await page.getByLabel('Find a word').fill('zzzz')
  await expect(page.getByRole('status')).toHaveText(/^0 of/)
  await page.getByLabel('Find a word').fill('')
  const first = page.getByRole('list', { name: 'Answer words' }).locator(':scope > li').first()
  await first.locator('summary').click()
  const link = first.locator('.word-uses a').first()
  const [, t, q] = (await link.innerText()).match(/Test (\S+) · Q(\d+)/i)
  await link.click()
  await expect(page).toHaveURL(new RegExp(`exam-ecoute/${t}/${q}$`))
})

test('answer words: print the words shown, with their answers and translations', async ({ page, go }) => {
  await go('#/exam-lecture/words')
  await page.evaluate(() => { window.print = () => { window.__printed = true } })
  const cards = page.getByRole('list', { name: 'Answer words' }).locator(':scope > li')
  await expect(cards.first()).toBeVisible()
  const n = await cards.count()
  await page.getByRole('button', { name: 'Print' }).click()
  expect(await page.evaluate(() => window.__printed)).toBe(true)
  await expect(page.locator('.print-sheet .ps-word')).toHaveCount(n)
  await expect(page.locator('.print-sheet .ps-word').first().locator('p[dir="rtl"]').first()).not.toBeEmpty()
  // Only the words found are printed.
  await page.getByLabel('Find a word').fill('stéréotyp')
  await page.getByRole('button', { name: 'Print' }).click()
  await expect(page.locator('.print-sheet .ps-word')).toHaveCount(await cards.count())
})

test('word search: per word, how many questions, correct answers and wrong choices', async ({ page, go }) => {
  const data = load('exam-reading')
  const norm = (w) => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(?:l|d|j|m|n|s|t|c|qu)['’]/, '')
  // A word in all its forms: no feminine or plural ending.
  const stem = (w) => w.length <= 4 ? w : w.replace(/(?:es|s|x)$/, '').replace(/e?e$/, '')
  const has = (t, word) => (t.match(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu) ?? []).some((x) => norm(x) === word || stem(norm(x)) === stem(word))
  // The same question in several tests counts once.
  const parent = new Map(), find = (k) => { while (parent.has(k) && parent.get(k) !== k) k = parent.get(k); return k }
  for (const e of data) for (const r of e.rows) for (const d of r.dup ? r.dup.split(',') : []) { const a = find(d.split('>')[0]), b = find(`${e.id}-${r.no}`); if (a !== b) parent.set(a, b) }
  const count = (word) => {
    const right = new Set(), wrong = new Set()
    for (const e of data) for (const r of e.rows) {
      const g = find(`${e.id}-${r.no}`), at = 'ABCD'.indexOf(r.letter)
      ;(r.opts ?? [r.fr]).forEach((o, i) => { if (has(o, word)) ((r.opts ? i === at : true) ? right : wrong).add(g) })
    }
    return [right.size, wrong.size]
  }
  await go('#/exam-lecture/search')
  await expect(page.getByRole('link', { name: 'Word search' })).toHaveAttribute('aria-current', 'page')
  const box = page.getByLabel('Words to search for')
  await box.fill('message')
  const row = page.getByRole('row', { name: /^message/ })
  const [right, wrong] = count('message')
  await expect(row.getByRole('cell').nth(1)).toHaveText(String(right))
  await expect(row.getByRole('cell').nth(2)).toHaveText(String(wrong))
  await expect(row).toContainText(wrong ? 'In both' : 'Only in correct answers')
  // Two words: a row each, and one for both together.
  await box.fill('message, nature')
  await expect(page.getByRole('row')).toHaveCount(4)
  const [r2, w2] = count('nature')
  const nature = page.getByRole('row', { name: /^nature/ })
  await expect(nature.getByRole('cell').nth(1)).toHaveText(String(r2))
  await expect(nature.getByRole('cell').nth(2)).toHaveText(String(w2))
  // Where the word is: the correct answers first; a filter for the wrong choices; a link to the question.
  await nature.getByRole('button', { name: 'nature' }).click()
  const hits = page.getByRole('region', { name: 'Where nature is' }).locator('.ws-list > li')
  await expect(hits.first()).toHaveClass(/is-right/)
  await page.getByRole('button', { name: /^Wrong choice/ }).click()
  await expect(hits).toHaveCount(await page.locator('.ws-list > li.is-wrong').count())
  await expect(hits.first().locator('mark')).toHaveText(/nature/i)
  const [, t, q] = (await hits.first().locator('a').innerText()).match(/Test (\S+) · Q(\d+)/i)
  await hits.first().locator('a').click()
  await expect(page).toHaveURL(new RegExp(`exam-lecture/${t}/${q}$`))
})

test('answer words: unique questions, Arabic meanings, and saving as PDF', async ({ page, go }) => {
  const meanings = load('answer-words-ar')
  await go('#/exam-lecture/words')
  const cards = page.getByRole('list', { name: 'Answer words' }).locator(':scope > li')
  await expect(cards.first()).toBeVisible()
  await expect(page.getByRole('status')).toHaveText(/^\d+ of \d+ words · in \d+ unique questions$/)
  // Each word with its meaning in Arabic; a search in Arabic finds it.
  const first = cards.first()
  const mean = await first.locator('.word-mean').innerText()
  expect(Object.values(meanings)).toContain(mean)
  await page.getByLabel('Find a word').fill(mean)
  await expect(cards.first().locator('.word-mean')).toHaveText(mean)
  // One word: the unique questions are its answers (stéréotypée and stéréotypes).
  await page.getByLabel('Find a word').fill('stéréotyp')
  await expect(page.getByRole('status')).toHaveText(/^1 of \d+ words · in 2 unique questions$/)
  // Two PDF files, downloaded at once with no print window: the table of words, and the words with their answers.
  await page.evaluate(() => { window.print = () => { window.__printed = true } })
  for (const [name, file] of [['PDF: words table', 'answer-words-lecture-table.pdf'], ['PDF: with answers', 'answer-words-lecture-answers.pdf']]) {
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByRole('button', { name }).click()])
    expect(download.suggestedFilename()).toBe(file)
    expect(readFileSync(await download.path()).subarray(0, 5).toString()).toBe('%PDF-')
    await expect(page.getByRole('button', { name })).toBeEnabled()
  }
  expect(await page.evaluate(() => window.__printed)).toBeUndefined()
})

test('word search: a word in all its forms, and close words when it is in no choice', async ({ page, go }) => {
  await go('#/exam-lecture/search')
  const box = page.getByLabel('Words to search for')
  // "stéréotypé" finds "stéréotypée" and "stéréotypes".
  await box.fill('stéréotypé')
  const row = page.getByRole('row', { name: /^stéréotypé/ })
  await expect(row.getByRole('cell').nth(0)).toHaveText('2')
  await row.getByRole('button').click()
  const marks = page.locator('.ws-list mark')
  await expect(marks).toHaveCount(2)
  expect((await marks.allInnerTexts()).map((t) => t.toLowerCase()).sort()).toEqual(['stéréotypes', 'stéréotypée'])
  // Spelt wrong: close words are offered, and one of them replaces it.
  await box.fill('steriotype')
  const note = page.getByRole('note')
  await expect(note).toContainText('steriotype is in no choice')
  await note.getByRole('button', { name: /^stéréotypée/ }).click()
  await expect(box).toHaveValue('stéréotypée')
  await expect(page.getByRole('row', { name: /^stéréotypée/ }).getByRole('cell').nth(0)).toHaveText('2')
})

test('answer words in the choices: red, bold, underlined, with a note to select that answer', async ({ page, go }) => {
  await go('#/exam-lecture/4/27')
  const choices = page.getByRole('list', { name: 'Choices of question 27' }).locator(':scope > li')
  const right = choices.filter({ has: page.getByLabel('correct answer') })
  await expect(right.locator('.aw')).toHaveText('stéréotypes')
  const style = await right.locator('.aw').evaluate((e) => { const s = getComputedStyle(e); return [Number(s.fontWeight), s.textDecorationLine] })
  expect(style[0]).toBeGreaterThanOrEqual(700)
  expect(style[1]).toContain('underline')
  const note = right.getByRole('link', { name: /select this answer/ })
  await expect(note).toBeVisible()
  // Only the correct answer: no answer word, nor note, in the wrong choices.
  await expect(page.locator('.exam-opts .aw')).toHaveCount(1)
  await expect(page.locator('.aw-note')).toHaveCount(1)
  // The note leads to the list of answer words.
  await note.click()
  await expect(page).toHaveURL(/#\/exam-lecture\/words$/)
  // Another form of the same word, in another question: "stéréotypée".
  await go('#/exam-lecture/7/26')
  await expect(page.locator('.exam-opts').first()).toBeVisible()
  await expect(page.locator('.exam-opts li.is-correct .aw')).toHaveText('stéréotypée')
  expect(await page.locator('.exam-opts li:not(.is-correct) .aw').count()).toBe(0)
  expect(await page.locator('.exam-opts li.is-correct .aw').count()).toBeGreaterThan(0)
})

test('exams: filter the new questions only, or only those repeated in other tests', async ({ page, go }) => {
  const test1 = load('exam-reading')[0]
  const repeated = test1.rows.filter((r) => r.dup).length
  await go('#/exam-lecture/1')
  const rows = page.locator('.exam-row')
  await expect(rows).toHaveCount(test1.rows.length)
  await expect(await option(page, /^New only/)).toHaveAccessibleName(`New only ${test1.rows.length - repeated}`)
  await expect(await option(page, /^Repeated only/)).toHaveAccessibleName(`Repeated only ${repeated}`)
  await page.keyboard.press('Escape')
  // New only: no question that also comes in another test.
  await toggle(page, /^New only/)
  await expect(rows).toHaveCount(test1.rows.length - repeated)
  await expect(page.locator('.exam-row .exam-dup')).toHaveCount(0)
  // Repeated only turns New only off: every question shown is also in another test.
  await toggle(page, /^Repeated only/)
  await expect(rows).toHaveCount(repeated)
  await expect(page.locator('.exam-row .exam-dup')).toHaveCount(repeated)
  await expect(await option(page, /^New only/)).not.toBeChecked()
  await page.keyboard.press('Escape')
  // Its chip turns it off.
  await page.getByRole('button', { name: /Repeated only/ }).first().click()
  await expect(rows).toHaveCount(test1.rows.length)
})

test('exams: filter the questions that come again in a later test', async ({ page, go }) => {
  const reading = load('exam-reading')
  const at = reading.findIndex((e) => String(e.id) === '21')
  const place = new Map(reading.map((e, i) => [String(e.id), i]))
  const rowsOf = reading[at].rows
  const later = rowsOf.filter((r) => r.dup && r.dup.split(',').some((d) => place.get(d.split('-')[0]) > at))
  const repeated = rowsOf.filter((r) => r.dup)
  // Some repeated questions came only in earlier tests: they are left out.
  expect(later.length).toBeLessThan(repeated.length)
  await go('#/exam-lecture/21')
  await toggle(page, /^New only/)
  await toggle(page, /^Repeated in later tests/)
  await expect(page.locator('.exam-row')).toHaveCount(later.length)
  await expect(page.locator('.exam-row .arg-n')).toHaveText(later.map((r) => String(r.no)))
  await expect(await option(page, /^New only/)).not.toBeChecked()
  await expect(await option(page, /^Repeated in later tests/)).toHaveAccessibleName(`Repeated in later tests ${later.length}`)
})

test('exams: exam mode shows the question and its choices only; a wrong choice shows the answer and ticks it wrong', async ({ page, go }) => {
  await go('#/exam-lecture/4/27')
  await toggle(page, 'Exam mode')
  // Exam mode starts at question 1; a link still opens any question.
  await expect(page).toHaveURL(/exam-lecture\/4\/1$/)
  await page.getByLabel('Go to question').selectOption({ label: 'Question 27' })
  const row = page.locator('.exam-row')
  // Nothing gives the answer away: no translation, no highlight, no answer word, no note.
  await expect(row.locator('[lang="ar"]:visible')).toHaveCount(0)
  await expect(row.locator('mark, .aw, .aw-note, .exam-dup, .exam-similar, .exam-same-answer')).toHaveCount(0)
  await expect(row.getByLabel('correct answer')).toHaveCount(0)
  const choices = page.getByRole('list', { name: 'Choices of question 27' })
  await expect(choices.locator('.practice-opt')).toHaveCount(4)
  // A wrong choice: in red, the correct one in green with its translation, and the question ticked wrong.
  await choices.getByRole('button', { name: /^A/ }).click()
  await expect(choices.locator('li.is-picked-wrong')).toContainText('La réalisation')
  await expect(choices.getByLabel('your choice, wrong')).toBeVisible()
  await expect(choices.locator('li.is-correct')).toContainText('stéréotypes')
  await expect(choices.locator('li.is-correct [lang="ar"]').first()).toBeVisible()
  await expect(choices.locator('.practice-opt')).toHaveCount(0)
  await expect(page.getByLabel('Question 27 wrong')).toBeChecked()
  await expect(page.getByRole('status').filter({ hasText: 'answered' })).toHaveText('0 correct of 1 answered')
  // The right choice: green, and not ticked wrong.
  await page.getByRole('button', { name: 'Next question' }).click()
  const next = page.getByRole('list', { name: 'Choices of question 28' })
  const letter = load('exam-reading').find((e) => String(e.id) === '4').rows.find((r) => r.no === 28).letter
  await next.getByRole('button', { name: new RegExp(`^${letter}`) }).click()
  await expect(next.getByLabel('correct answer, your choice')).toBeVisible()
  await expect(page.getByLabel('Question 28 wrong')).not.toBeChecked()
  await expect(page.getByRole('status').filter({ hasText: 'answered' })).toHaveText('1 correct of 2 answered')
  // Start again: the choices come back; the wrong tick stays.
  await page.getByRole('button', { name: 'Start again' }).click()
  await expect(next.locator('.practice-opt')).toHaveCount(4)
  await expect(page.getByRole('status').filter({ hasText: 'answered' })).toHaveText('0 correct of 0 answered')
  // Remembered on this device.
  await page.reload()
  await expect(page.locator('.practice-bar')).toBeVisible()
})

test('exams: the choices made in exam mode are kept after a reload, until Start again', async ({ page, go }) => {
  await go('#/exam-lecture/4/1')
  await toggle(page, 'Exam mode')
  const exam = load('exam-reading').find((e) => String(e.id) === '4')
  const status = page.getByRole('status').filter({ hasText: 'answered' })
  for (const r of exam.rows.slice(0, 2)) {
    await page.getByRole('list', { name: `Choices of question ${r.no}`, exact: true }).getByRole('button', { name: new RegExp(`^${r.letter}`) }).click()
    await page.getByRole('navigation', { name: 'Questions' }).getByRole('button', { name: 'Next question' }).click()
  }
  await expect(status).toHaveText('2 correct of 2 answered')
  // The tablet reloads the page: the test goes on where it was.
  await page.reload()
  await expect(status).toHaveText('2 correct of 2 answered')
  await page.getByLabel('Go to question').selectOption({ label: 'Question 1' })
  await expect(page.getByRole('list', { name: 'Choices of question 1', exact: true }).getByLabel('correct answer, your choice')).toBeVisible()
  await page.getByRole('button', { name: 'Start again' }).first().click()
  await expect(status).toHaveText('0 correct of 0 answered')
  await page.reload()
  await expect(status).toHaveText('0 correct of 0 answered')
})

test('exams: in exam mode, a wrong choice shows the translation even when it is hidden', async ({ page, go }) => {
  await go('#/exam-lecture/4/27')
  await toggle(page, 'Hide translation')
  await toggle(page, 'Exam mode')
  await expect(page).toHaveURL(/exam-lecture\/4\/1$/)
  await page.getByLabel('Go to question').selectOption({ label: 'Question 27' })
  const row = page.locator('.exam-row')
  await page.getByRole('list', { name: 'Choices of question 27' }).getByRole('button', { name: /^A/ }).click()
  // The text, the question and the correct answer, in Arabic.
  await expect(row.locator('.doc-ar:visible').first()).toBeVisible()
  await expect(row.locator('.exam-ask [lang="ar"]:visible').first()).toBeVisible()
  await expect(row.locator('li.is-correct [lang="ar"]:visible').first()).toBeVisible()
  // A right choice keeps it hidden.
  await page.getByRole('button', { name: 'Next question' }).click()
  const letter = load('exam-reading').find((e) => String(e.id) === '4').rows.find((r) => r.no === 28).letter
  await page.getByRole('list', { name: 'Choices of question 28' }).getByRole('button', { name: new RegExp(`^${letter}`) }).click()
  await expect(row.locator('[lang="ar"]:visible')).toHaveCount(0)
})

test('exams: exam mode shows every question, without filters, and the arrow keys do not move', async ({ page, go }) => {
  await go('#/exam-lecture/21')
  await toggle(page, /^New only/)
  const exam = load('exam-reading').find((e) => String(e.id) === '21')
  await expect(page.locator('.exam-row')).toHaveCount(exam.rows.filter((r) => !r.dup).length)
  await toggle(page, 'Exam mode')
  await expect(page.locator('.exam-row')).toHaveCount(exam.rows.length)
  await expect(page.getByRole('button', { name: /^Filter/ })).toHaveCount(0)
  await expect(page.locator('.active-filters')).not.toContainText('New only')
  const at = page.url()
  await page.locator('h1').click()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowLeft')
  await page.waitForTimeout(200)
  expect(page.url()).toBe(at)
})

test('exams: on the last question, Show result is active once a choice is made', async ({ page, go }) => {
  await go('#/exam-lecture/4/1')
  await expect(page.locator('.exam-row')).toHaveCount(1)
  await toggle(page, 'Exam mode')
  const show = page.getByRole('button', { name: /^Show result/ })
  // Not on the first question; on the last one, before it is answered.
  await expect(show).toHaveCount(0)
  await page.getByLabel('Go to question').selectOption({ label: 'Question 39' })
  await expect(page.locator('.exam-row .tag-id')).toHaveText('CE · Test 4 · Q39')
  // In place of Next question, not as another button.
  const nav = page.getByRole('navigation', { name: 'Questions' })
  await expect(nav.getByRole('button', { name: /^Next question/ })).toHaveCount(0)
  await expect(show).toBeDisabled()
  // A choice on the last question: the button is active, and the result waits for it.
  const exam = load('exam-reading').find((e) => String(e.id) === '4')
  const letter = exam.rows.find((r) => r.no === 39).letter
  await page.getByRole('list', { name: 'Choices of question 39', exact: true }).getByRole('button', { name: new RegExp(`^${letter}`) }).click()
  const result = page.getByRole('region', { name: 'Test result' })
  await expect(result).toHaveCount(0)
  await expect(show).toBeEnabled()
  await show.click()
  await expect(result).toBeVisible()
  await expect(result).toContainText('1 / 39')
  await expect(result.locator('.result-missed', { hasText: 'Not answered' }).locator('a')).toHaveCount(38)
  await expect(show).toHaveCount(0)
  await result.getByRole('button', { name: 'Start again' }).click()
  await expect(result).toHaveCount(0)
})

test('results: every test question by question, linked to its questions, and mistakes only', async ({ page, go }) => {
  const exam = load('exam-reading').find((e) => String(e.id) === '4')
  // Test 4 in exam mode: questions 1 and 2 right, question 3 wrong; question 7 of test 10 ticked wrong.
  await go('#/exam-lecture/4/1')
  await toggle(page, 'Exam mode')
  for (const no of [1, 2, 3]) {
    const r = exam.rows.find((x) => x.no === no)
    const pick = no === 3 ? 'ABCD'.split('').find((l) => l !== r.letter) : r.letter
    await page.getByLabel('Go to question').selectOption({ label: `Question ${no}` })
    await page.getByRole('list', { name: `Choices of question ${no}`, exact: true }).getByRole('button', { name: new RegExp(`^${pick}`) }).click()
  }
  await toggle(page, 'Exam mode')
  await go('#/exam-lecture/10/7')
  await page.getByLabel('Question 7 wrong').check()
  await page.getByRole('link', { name: 'Results' }).click()
  await expect(page).toHaveURL(/#\/exam-lecture\/results$/)
  const table = page.getByRole('table', { name: 'Results by test and question' })
  await expect(table.locator('tbody tr')).toHaveCount(exams.lecture.length)
  const t4 = table.getByRole('row', { name: 'Compréhension 4', exact: true })
  await expect(t4.getByRole('link', { name: 'Compréhension 4 · Q1: correct', exact: true })).toBeVisible()
  await expect(t4.getByRole('link', { name: 'Compréhension 4 · Q3: wrong, ticked wrong', exact: true })).toBeVisible()
  await expect(t4.getByRole('link', { name: 'Compréhension 4 · Q4: not answered', exact: true })).toBeVisible()
  await expect(t4).toContainText('2 / 3')
  await expect(t4).toContainText('1 mistakes')
  // Mistakes only: the two tests with a mistake, and only their mistakes filled in.
  await page.getByRole('button', { name: /^Mistakes only/ }).click()
  await expect(table.locator('tbody tr')).toHaveCount(2)
  await expect(table.locator('.rc.is-right')).toHaveCount(0)
  await expect(table.getByRole('row', { name: 'Compréhension 10', exact: true }).locator('.rc.has-mark')).toHaveCount(1)
  // Each cell opens its question.
  await t4.getByRole('link', { name: /Q3: wrong/ }).click()
  await expect(page).toHaveURL(/#\/exam-lecture\/4\/3$/)
  await expect(page.locator('.exam-row .tag-id')).toHaveText('CE · Test 4 · Q3')
})

test('results: opened first, it shows the ticks synced from other devices', async ({ page, go, cloud }) => {
  cloud.data['reading-12-5'] = [1, 1000]
  await go('#/exam-lecture/results')
  const table = page.getByRole('table', { name: 'Results by test and question' })
  await expect(table.getByRole('row', { name: 'Compréhension 12', exact: true }).locator('.rc.has-mark')).toHaveCount(1)
  await expect(page.getByLabel('All tests')).toContainText('1mistakes')
})

test('mistakes: tried again as in the exam, from the results, without changing the mistakes', async ({ page, go, cloud }) => {
  const t12 = exams.lecture.find((e) => String(e.id) === '12')
  const [a, b] = [t12.rows.find((r) => r.no === 5), t12.rows.find((r) => r.no === 30)]
  cloud.data['reading-12-5'] = [1, 1000]
  cloud.data['reading-12-30'] = [1, 1000]
  await go('#/exam-lecture/results')
  // Ticks only: the points are worked out from them, every question not ticked counting as correct.
  const row = page.getByRole('table', { name: 'Results by test and question' }).getByRole('row', { name: 'Compréhension 12', exact: true })
  await expect(row).toContainText('≈ 37 / 39')
  await expect(row).toContainText(String(699 - 9 - 26))
  await page.getByRole('button', { name: /^Mistakes only/ }).click()
  await page.getByRole('link', { name: /^Try these mistakes again/ }).click()
  await expect(page).toHaveURL(/#\/exam-lecture\/mistakes$/)
  const score = page.locator('.mistakes-score')
  await expect(score).toHaveText('0 corrected of 2 · 0 still wrong · 2 to do')
  // A wrong choice, then the right one on the next mistake.
  const wrongLetter = 'ABCD'.split('').find((l) => l !== a.letter)
  await page.getByRole('list', { name: 'Choices of question 5' }).getByRole('button', { name: new RegExp(`^${wrongLetter}`) }).click()
  await expect(page.getByText(`Not quite: the answer is ${a.letter}.`)).toBeVisible()
  await page.getByRole('navigation', { name: 'Mistakes' }).getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('list', { name: 'Choices of question 30' }).getByRole('button', { name: new RegExp(`^${b.letter}`) }).click()
  await expect(page.getByText('Correct!')).toBeVisible()
  await expect(score).toHaveText('1 corrected of 2 · 1 still wrong · 0 to do')
  // Only those not yet right, to try again; kept after a reload.
  await page.getByRole('button', { name: /^Not yet right \(1\)/ }).click()
  await expect(page.locator('.mistake-card')).toHaveCount(1)
  await page.reload()
  await expect(score).toHaveText('1 corrected of 2 · 1 still wrong · 0 to do')
  // The mistakes themselves are kept: still ticked, still on the results.
  expect(cloud.data['reading-12-30'][0]).toBe(1)
  await go('#/exam-lecture/mistakes/12')
  await expect(page.locator('h1')).toHaveText('Compréhension 12 : mistakes')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(score).toHaveText('0 corrected of 2 · 0 still wrong · 2 to do')
})

test('correct answers PDF: one test, and every test of a section', async ({ page, go }) => {
  await go('#/exam-lecture/43')
  const [one] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'PDF: correct answers' }).click()])
  expect(one.suggestedFilename()).toBe('correct-answers-lecture-43.pdf')
  // Hidden in exam mode, where the answers are hidden too.
  await toggle(page, 'Exam mode')
  await expect(page.getByRole('button', { name: 'PDF: correct answers' })).toHaveCount(0)
  await toggle(page, 'Exam mode')
  // Every test: offered on the first page of each section (made only when asked: 45 pages).
  for (const s of ['lecture', 'ecoute']) {
    await go(`#/exam-${s}`)
    await expect(page.getByRole('button', { name: 'PDF: all correct answers' })).toBeEnabled()
  }
})

test('exams: starting exam mode goes to the first question', async ({ page, go }) => {
  await go('#/exam-lecture/4/12')
  await expect(page.locator('.exam-row')).toHaveCount(1)
  await expect(page.locator('.exam-row .tag-id')).toHaveText('CE · Test 4 · Q12')
  await toggle(page, 'Exam mode')
  await expect(page.locator('.exam-row .tag-id')).toHaveText('CE · Test 4 · Q1')
  await expect(page).toHaveURL(/exam-lecture\/4\/1$/)
})

test('listening: each question has its recording, and its picture in the first ones', async ({ page, go }) => {
  await go('#/exam-ecoute/1')
  await expect(page.getByRole('region', { name: 'Level A1' }).locator('.exam-row')).toHaveCount(4)
  await expect(page.locator('.q-media audio')).toHaveCount(39)
  await expect(page.getByRole('img', { name: 'Picture of question 1' })).toHaveAttribute('src', /^https:\/\/.+\.webp$/)
  await expect(page.locator('.q-media audio').first()).toHaveAttribute('src', /^https:\/\/.+\.mp3$/)
  // The choices A–D of a transcript, each on its row beside its Arabic.
  const q5 = page.locator('.exam-row').filter({ has: page.locator('.tag-id', { hasText: /^CO · Test 1 · Q5$/ }) })
  await q5.getByRole('button', { name: 'Show the transcript' }).click()
  await expect(q5.locator('.doc-row')).toHaveCount(5)
  await expect(q5.locator('.doc-row').nth(2).locator('.doc-fr')).toHaveText(/^B\. /)
  // In exam mode, as in the exam: the instruction, the picture and the recording; the transcript once answered.
  await toggle(page, 'Exam mode')
  const q1 = page.locator('.exam-row').first()
  await expect(q1.locator('.q-media-say')).toHaveText('Écoutez les 4 propositions. Choisissez celle qui correspond à l’image.')
  await expect(q1.locator('.doc-toggle')).toHaveCount(0)
  await q1.locator('.practice-opt').first().click()
  await q1.getByRole('button', { name: 'Show the transcript' }).click()
  await expect(q1.locator('.doc-pair')).toHaveCount(1)
  await toggle(page, 'Exam mode')
  // In the B2–C2 bank too; never in reading.
  await page.getByRole('link', { name: 'Questions B2–C2' }).click()
  await expect(page.locator('.qcm-card').first().locator('.q-media audio')).toHaveCount(1)
  await go('#/exam-lecture/1')
  await expect(page.locator('.exam-row').first()).toBeVisible()
  await expect(page.locator('.q-media')).toHaveCount(0)
})

test('exams: after the last question in exam mode, the result of the whole test', async ({ page, go }) => {
  await go('#/exam-lecture/4')
  await toggle(page, 'Exam mode')
  const exam = load('exam-reading').find((e) => String(e.id) === '4')
  const pts = (no) => [3, 9, 15, 21, 26, 33][[4, 10, 19, 29, 35, 39].findIndex((to) => no <= to)]
  let good = 0, points = 0
  for (const r of exam.rows) {
    // The correct choice in the even questions, a wrong one in the odd.
    const pick = r.no % 2 ? 'ABCD'.split('').find((l) => l !== r.letter) : r.letter
    if (pick === r.letter) { good++; points += pts(r.no) }
    await expect(page.locator('.exam-result')).toHaveCount(0)
    await page.getByRole('list', { name: `Choices of question ${r.no}`, exact: true }).getByRole('button', { name: new RegExp(`^${pick}`) }).click()
  }
  // The result opens with the button, active once the last question is answered.
  const result = page.getByRole('region', { name: 'Test result' })
  await expect(result).toHaveCount(0)
  await page.getByRole('button', { name: /^Show result/ }).click()
  await expect(result).toBeVisible()
  await expect(result).toContainText(`${good} / ${exam.rows.length}`)
  await expect(result).toContainText(`${points} / 699`)
  await expect(result.locator('.result-missed a')).toHaveCount(exam.rows.length - good)
  await result.getByRole('button', { name: 'Start again' }).click()
  await expect(result).toHaveCount(0)
  // Questions left out: the result still comes after the last one, and lists them as not answered.
  const lastRow = exam.rows[exam.rows.length - 1]
  await expect(page.getByRole('button', { name: /^Show result/ })).toBeDisabled()
  await page.getByRole('list', { name: `Choices of question ${lastRow.no}`, exact: true }).getByRole('button', { name: new RegExp(`^${lastRow.letter}`) }).click()
  await page.getByRole('button', { name: /^Show result/ }).click()
  await expect(result).toBeVisible()
  await expect(result).toContainText(`1 / ${exam.rows.length}`)
  await expect(result.locator('.result-missed', { hasText: 'Not answered' }).locator('a')).toHaveCount(exam.rows.length - 1)
})

test('word search: a word exactly as written, only in correct answers, can be added to Answer words', async ({ page, go }) => {
  await go('#/exam-lecture/search')
  const box = page.getByLabel('Words to search for')
  // Already in the list: said so, nothing to add.
  await box.fill('stéréotypes')
  await expect(page.locator('.ws-exact')).toContainText('Already in Answer words')
  await expect(page.getByRole('button', { name: 'Add to Answer words' })).toHaveCount(0)
  await box.fill('innovations')
  await expect(page.locator('.ws-exact')).toContainText('Not in Answer words')
  await expect(page.locator('.ws-exact')).toContainText('Cannot be added')
  // Where the wrong choice is, as a link, in every copy of a repeated question.
  await expect(page.locator('.ws-wrong-at a').first()).toContainText('innovations')
  // "soi-même": the typo "Le soi-même" (for "Le soir-même") in a repeated question is fixed, so it can be added.
  await box.fill('soi-même')
  await expect(page.locator('.ws-exact')).toContainText('in 1 correct answer and 0 wrong choices')
  await expect(page.getByRole('button', { name: 'Add to Answer words' })).toBeVisible()
  await box.fill('L’innovation')
  await expect(page.locator('.ws-exact')).toContainText('in 2 correct answers and 0 wrong choices')
  await page.getByRole('button', { name: 'Add to Answer words' }).click()
  await expect(page.locator('.ws-exact')).toContainText('Already in Answer words (added)')
  await go('#/exam-lecture/words')
  const card = page.locator('.word-card.is-added')
  await expect(card).toHaveCount(1)
  await expect(card.locator('summary')).toContainText('L’innovation')
  await expect(card.locator('summary')).toContainText('×2')
  // Marked in red in the choices of the tests, and not "d’innovation".
  await card.locator('summary').click()
  const use = card.locator('.word-uses a').first()
  await use.click()
  await expect(page.locator('.exam-row .aw', { hasText: /^L’innovation$/i }).first()).toBeVisible()
  // Removed again.
  await go('#/exam-lecture/words')
  await page.getByRole('button', { name: 'Remove L’innovation from Answer words' }).click()
  await expect(page.locator('.word-card.is-added')).toHaveCount(0)
})

test('exams: selecting a word says whether it is only in correct answers, and opens it in the word search', async ({ page, go }) => {
  await go('#/exam-lecture/21/29')
  const choice = page.locator('.exam-row li', { hasText: 'soi-même' }).first()
  await choice.scrollIntoViewIfNeeded()
  await page.evaluate(() => {
    const walk = document.createTreeWalker(document.querySelector('.exam-row'), NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const i = n.data.indexOf('soi-même')
      if (i < 0) continue
      const r = document.createRange()
      r.setStart(n, i)
      r.setEnd(n, i + 'soi-même'.length)
      getSelection().removeAllRanges()
      getSelection().addRange(r)
      return
    }
  })
  const card = page.getByRole('dialog', { name: 'soi-même in the choices' })
  await expect(card).toBeVisible()
  await expect(card).toContainText('Only in correct answers')
  await expect(card).toContainText('Not in Answer words')
  await expect(card.getByRole('button', { name: 'Add to Answer words' })).toBeVisible()
  // Added, then taken off again from the same card.
  await card.getByRole('button', { name: 'Add to Answer words' }).click()
  await expect(card).toContainText('Already in Answer words')
  await card.getByRole('button', { name: 'Remove from Answer words' }).click()
  await expect(card).toContainText('Not in Answer words')
  await card.getByRole('link', { name: 'Word search' }).click()
  await expect(page.getByLabel('Words to search for')).toHaveValue('soi-même')
  await expect(page.locator('.ws-table')).toContainText('soi-même')
})

test('exams: a found answer word can be removed from the selection card, and put back on the Answer words page', async ({ page, go }) => {
  await go('#/exam-lecture/4/27')
  const word = 'stéréotypes'
  await expect(page.locator('.exam-row')).toHaveCount(1)
  await expect(page.locator('.exam-row')).toContainText(word)
  await page.evaluate((w) => {
    const walk = document.createTreeWalker(document.querySelector('.exam-row'), NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const i = n.data.indexOf(w)
      if (i < 0) continue
      const r = document.createRange()
      r.setStart(n, i)
      r.setEnd(n, i + w.length)
      getSelection().removeAllRanges()
      getSelection().addRange(r)
      return
    }
  }, word)
  const card = page.getByRole('dialog', { name: `${word} in the choices` })
  await expect(card).toContainText('Already in Answer words')
  // Marked as an answer word in the choices.
  const red = page.locator('.exam-row .aw', { hasText: word })
  await expect(red.first()).toBeVisible()
  await card.getByRole('button', { name: 'Remove from Answer words' }).click()
  await expect(card).toContainText('Not in Answer words')
  // No longer red in the choices, and listed as removed, from where it is put back.
  await expect(red).toHaveCount(0)
  await go('#/exam-lecture/words')
  await expect(page.locator('.word-card').filter({ hasText: /^stéréotyp/ })).toHaveCount(0)
  await page.getByRole('button', { name: /^Removed \(1\)/ }).click()
  await page.getByRole('button', { name: /^Put .* back in Answer words$/ }).click()
  await page.getByRole('button', { name: /^All/ }).click()
  await expect(page.locator('.word-card summary', { hasText: 'stéréotyp' }).first()).toBeVisible()
})
