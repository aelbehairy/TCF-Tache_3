import { test as base, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const load = (n) => JSON.parse(readFileSync(new URL(`../src/data/${n}.json`, import.meta.url), 'utf8'))
const t2 = load('eo-tache2')
const qs = load('eo-questions')
const ot = load('eo-outils')
const topics = load('topics').topics
const KEY = 'tcf-tache3:v1'

// `go` opens a hash route; every test fails on console errors, page errors or failed requests.
const test = base.extend({
  go: async ({ page, context }, provide, info) => {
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
    await provide((hash = '#/') => page.goto(root + hash))
    expect(problems).toEqual([])
  },
})
const copied = (page) => page.evaluate(() => window.__copied.at(-1))
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)
const dir = (loc) => loc.evaluate((el) => getComputedStyle(el).direction)

test('navigation reaches all four sections and the tab shows where you are', async ({ page, go }) => {
  await go()
  for (const [name, h1] of [['Oral T2 — Sujets', /35 sujets/], ['Oral T2 — Questions', /Questions pass-partout/], ['Oral T3 — Outils', /outils/], ['Écrit T3', /78 sujets/]]) {
    const tab = page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name, exact: true })
    await tab.click()
    await expect(page.locator('h1')).toHaveText(h1)
    await expect(tab).toHaveAttribute('aria-current', 'page')
  }
  await expect(page.locator('.section-card')).toHaveCount(4)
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
    await expect(page.locator('.args .arg')).toHaveCount(10)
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
    await page.locator('.chip-row.cats').getByRole('button', { name: c.fr, exact: true }).click()
    await expect(cards).toHaveCount(t2.subjects.filter((s) => s.category === c.id || s.alsoIn.includes(c.id)).length)
  }
  await page.getByRole('button', { name: 'Reset' }).click()
  await page.getByRole('button', { name: 'Priority subjects' }).click()
  await expect(cards).toHaveCount(t2.subjects.filter((s) => s.priority).length)
  await page.getByRole('button', { name: 'Frequently reported' }).click()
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
  await expect(page.locator('.arg .expl [lang=ar]')).toHaveCount(10)
  await expect(page.locator('.arg .expl [lang=en]')).toHaveCount(10)
  await expect(page.getByText('Translations added by this site')).toBeVisible()
  expect(await dir(page.locator('.arg [lang=ar]').first())).toBe('rtl')
  expect(await dir(page.locator('.arg [lang=en]').first())).toBe('ltr')
  expect(await dir(page.locator('.arg-fr').first())).toBe('ltr')
  expect(await dir(page.locator('.summary [lang=ar]'))).toBe('rtl')
  await page.getByRole('button', { name: 'Copy question 3 in French' }).click()
  expect(await copied(page)).toBe(s.questions[2].fr)
  await page.getByRole('button', { name: 'Copy whole script' }).click()
  const all = await copied(page)
  for (const part of [s.introduction.fr, s.questions[9].fr, s.conclusion.fr]) expect(all).toContain(part)
  await page.locator('.related a').click()
  await expect(page.locator('#cat-vie-professionnelle h2')).toBeInViewport()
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
  await expect(page.locator('.arg-fr').nth(1)).toHaveText(s.questions[0].fr)
  await page.getByRole('button', { name: /Script 2/ }).click()
  await expect(page.locator('.arg-fr').nth(1)).toHaveText(s.variants[0].questions[0].fr)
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
  await expect(page.locator('.arg')).toHaveCount(90)
  await expect(page.locator('.arg .expl [lang=ar]')).toHaveCount(90)
  await expect(page.locator('.arg .expl [lang=en]')).toHaveCount(0)
  // The Arabic on screen is exactly the data, right to left.
  expect(await page.locator('.arg .expl [lang=ar]').allTextContents()).toEqual(qs.questions.map((q) => q.ar))
  expect(await dir(page.locator('.arg .expl [lang=ar]').first())).toBe('rtl')
  expect(await dir(page.locator('.arg-fr').first())).toBe('ltr')
  const toggles = page.getByRole('group', { name: 'Show Arabic and English' })
  await toggles.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('.arg .expl [lang=en]')).toHaveCount(90)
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
  await page.getByRole('button', { name: 'My list (1)' }).click()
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
  const nav = page.getByRole('navigation', { name: 'Jump to a category' })
  await expect(nav.locator('[aria-current=page]')).toHaveText('Logement')
  await nav.getByRole('link', { name: 'Éducation / Formation' }).click()
  await expect(page.locator('.arg')).toHaveCount(count('education-formation'))
  await page.getByRole('link', { name: 'Show all 90 questions' }).click()
  await expect(page.locator('.arg')).toHaveCount(90)
  await expect(page.locator('.is-focus')).toHaveCount(0)
})

test('questions: category jump and flashcards', async ({ page, go }) => {
  await go('#/eo-questions')
  await page.getByRole('navigation', { name: 'Jump to a category' }).getByRole('button', { name: 'Éducation / Formation' }).click()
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
  await page.getByRole('button', { name: 'Studied (1)' }).click()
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
  for (const [hash, text] of [['#/', 'Sara Toumi'], ['#/eo-tache2', 'sujets tache 2 EO'], ['#/eo-questions', 'questions pass-partout'], ['#/eo-outils', 'outil orale']]) {
    await go(hash)
    await expect(page.locator('.site-footer')).toContainText(text)
  }
})

for (const width of [320, 360, 390, 768, 1024, 1280]) {
  test(`no horizontal overflow and one-line tabs at ${width}px`, async ({ page, go }) => {
    await page.setViewportSize({ width, height: 800 })
    for (const hash of ['#/', '#/eo-tache2', '#/eo-tache2/3', '#/eo-questions', '#/eo-outils/t71-sieste-au-travail', '#/topic/71', '#/about']) {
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
  for (const hash of ['#/eo-tache2', '#/eo-tache2/8', '#/eo-questions', '#/eo-outils', '#/about']) {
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
