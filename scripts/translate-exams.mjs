// Replaces the Arabic of every reading and listening answer with a DeepL translation of its French.
// Needs a DeepL API key (the free plan is enough) in .env.local: DEEPL_AUTH_KEY=...
//   node scripts/translate-exams.mjs --dry                        counts only, sends nothing
//   node scripts/translate-exams.mjs --fixed                      applies only the corrections below, sends nothing
//   node --env-file=.env.local scripts/translate-exams.mjs        translates and writes the data files
import { readFileSync, writeFileSync } from 'node:fs'

// Checked by hand: these win over DeepL. Case, the apostrophe and the final full stop do not matter.
const FIXED = {
  'Agent de sécurité': 'حارس أمن',
  'À 19 heures': 'في الساعة السابعة مساءً',
  '« À midi et demi. » (audio)': '« في الساعة الثانية عشرة والنصف ظهرًا. » (صوتي)',
  '« Un euro 20. » (audio)': '« يورو واحد وعشرون سنتًا. » (صوتي)',
  "« C'est de la part de qui » (audio)": '« من المتحدث؟ » (صوتي)',
  'Amicales': 'ودية',
  'Des cours': 'دروس',
  'Un jour': 'يوم واحد',
  "D'une naissance": 'عن ولادة',
  'Le jeu des interprètes': 'أداء الممثلين',
  "L'adaptation de l'offre culinaire à la mode actuelle": 'تكييف عروض الطعام مع الموضة الحالية',
  "L'adaptation de l'offre culinaire à lamode actuelle": 'تكييف عروض الطعام مع الموضة الحالية',
  'Les traditions culinaires du littoral': 'تقاليد الطهي في المناطق الساحلية',
  'la passion de la societe': 'ضغط المجتمع',
  'Obtenir des articles variés': 'الحصول على سلع متنوعة',
  'Son ambiance créative': 'أجواؤه الإبداعية',
  'Pour sortir de la crise que son économie subissait': 'للخروج من الأزمة التي كان يعاني منها اقتصادها',
  'Elle informé une cliente': 'تُبلغ إحدى العميلات',
  'Réaliser une plantation': 'القيام بعملية زراعة',
  'Pour suivre son compagnon': 'لمرافقة شريكها',
  'Sa qualification': 'مؤهلاته',
  "Demande à une cliente de payerl'intégralité de sa commande": 'يطلب من إحدى العميلات دفع المبلغ الكامل لطلبها',
  // DeepL turns these infinitives into orders.
  'Écrire un message': 'كتابة رسالة',
  'Ecrire un message': 'كتابة رسالة',
  'Sélectionner un souvenir': 'اختيار تذكار',
  'Choisir un sport': 'اختيار رياضة',
  'Téléphoner au médecin': 'الاتصال بالطبيب',
  'Appuyer sur le bouton indiqué': 'الضغط على الزر المشار إليه',
  'Indiquer un itinéraire': 'تحديد مسار',
  'Revenir plus tard dans la journée': 'العودة في وقت لاحق من اليوم',
  'Laisser la pâte fermenter longtemps': 'ترك العجينة تتخمر لفترة طويلة',
  'Entrer dans le monde virtuel de la faune du futur': 'الدخول إلى العالم الافتراضي لحيوانات المستقبل',
  'Conserver certaines feuilles pour protéger le sol et la petite faune': 'الاحتفاظ ببعض الأوراق لحماية التربة والحيوانات الصغيرة',
}
const same = (fr) => fr.normalize('NFC').toLowerCase().replaceAll('’', "'").replace(/[\s.]+$/, '')
const fixed = new Map(Object.entries(FIXED).map(([fr, ar]) => [same(fr), ar]))
const BATCH = 50 // the most texts DeepL takes in one request
const PARALLEL = 4 // requests at the same time

const files = ['exam-reading', 'exam-listening'].map((name) => {
  const url = new URL(`../src/data/${name}.json`, import.meta.url)
  const text = readFileSync(url, 'utf8')
  return { name, url, text, exams: JSON.parse(text) }
})
const serialize = (f) => JSON.stringify(f.exams, null, 1) + (f.text.endsWith('\n') ? '\n' : '')
const rows = files.flatMap((f) => f.exams.flatMap((e) => e.rows))
const texts = [...new Set(rows.map((r) => r.fr))].filter((fr) => !fixed.has(same(fr)))
console.log(`${rows.length} answers, ${texts.length} different texts, ${texts.join('').length} characters to translate`)

if (process.argv.includes('--dry')) {
  for (const f of files) console.log(`${f.name}: file format ${serialize(f) === f.text ? 'is kept' : 'WOULD CHANGE'}`)
  process.exit(0)
}

const onlyFixed = process.argv.includes('--fixed')
const key = process.env.DEEPL_AUTH_KEY ?? ''
if (!key && !onlyFixed) {
  console.error('✗ DEEPL_AUTH_KEY is not set. See the top of this file.')
  process.exit(1)
}
const host = key.endsWith(':fx') ? 'api-free.deepl.com' : 'api.deepl.com'

async function translate(batch, attempt = 1) {
  const res = await fetch(`https://${host}/v2/translate`, {
    method: 'POST',
    headers: { Authorization: `DeepL-Auth-Key ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: batch, source_lang: 'FR', target_lang: 'AR' }),
  })
  if ((res.status === 429 || res.status >= 500) && attempt < 6) {
    await new Promise((done) => setTimeout(done, 1000 * 2 ** attempt))
    return translate(batch, attempt + 1)
  }
  if (!res.ok) throw new Error(`DeepL answered ${res.status}: ${await res.text()}`)
  const { translations } = await res.json()
  if (translations.length !== batch.length || translations.some((t) => !t.text.trim())) throw new Error('DeepL left a text untranslated')
  return translations.map((t) => t.text.trim())
}

const arabic = new Map()
const batches = onlyFixed ? [] : Array.from({ length: Math.ceil(texts.length / BATCH) }, (_, i) => texts.slice(i * BATCH, (i + 1) * BATCH))
await Promise.all(Array.from({ length: PARALLEL }, async () => {
  for (let batch = batches.shift(); batch; batch = batches.shift()) {
    const done = await translate(batch)
    batch.forEach((fr, j) => arabic.set(fr, done[j]))
  }
}))

// Nothing is written unless every text was translated.
let changed = 0
for (const r of rows) {
  let ar = fixed.get(same(r.fr)) ?? arabic.get(r.fr) ?? r.ar
  // DeepL words the "(audio)" note in several ways.
  if (/\(audio\)$/.test(r.fr)) ar = ar.replace(/\([^()]*\)$/, '(صوتي)')
  if (ar !== r.ar) changed++
  r.ar = ar
}
for (const f of files) writeFileSync(f.url, serialize(f))
console.log(`✓ ${changed} Arabic translations changed`)
