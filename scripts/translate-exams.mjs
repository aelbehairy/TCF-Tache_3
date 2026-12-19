// Replaces the Arabic of every reading and listening answer with a DeepL translation of its French.
// With --qcm, does the same for the correct answers of the B2–C2 question banks, one request per question,
// so that DeepL sees the question and its text as context.
// Needs a DeepL API key (the free plan is enough) in .env.local: DEEPL_AUTH_KEY=...
//   node scripts/translate-exams.mjs --dry                        counts only, sends nothing
//   node scripts/translate-exams.mjs --fixed                      applies only the corrections below, sends nothing
//   node --env-file=.env.local scripts/translate-exams.mjs        translates and writes the data files
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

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
  "L'impartialité doit être l'une des qualités principales d'un maitre": "يجب أن يكون الحياد إحدى الصفات الرئيسية للمعلم",
  "L'image attachée à sa profession est stéréotypée et peu valorisante": "الصورة المرتبطة بمهنته نمطية ولا تعطيها قيمتها.",
  "Ils présentent un partage sexiste des tâches dans le couple": "تُظهر تقسيمًا متحيزًا جنسيًا للمهام بين الزوجين.",
  "Elle reflète une vision sexiste de la société": "تعكس رؤية متحيزة جنسيًا للمجتمع.",
  "Lutter contre elles peut nuire à certaines libertés": "قد تؤدي مكافحتها إلى المساس ببعض الحريات.",
  "Elle facilite le repérage dans l'espace": "تسهّل تحديد الاتجاهات في المكان",
  "Se donner bonne conscience": "إراحة الضمير.",
  "Ils éprouvent le sentiment d'être incompris": "يشعرون بأن لا أحد يفهمهم.",
  "À vérifier l'empathie ressentie envers les robots": "التحقق من التعاطف الذي نشعر به تجاه الروبوتات.",
  "Leur esprit belliqueux": "روحهم القتالية.",
  "À financer les travaux du château par un don": "المساهمة في تمويل أعمال القصر من خلال التبرع.",
  "Son succès auprès des étudiants se dégrade": "نجاحه بين الطلاب يتراجع.",
  "Son charisme incroyable": "جاذبيته المذهلة.",
  "Une perte de spontanéité des matchs": "فقدان العفوية في المباريات.",
  "De solliciter davantage la raison": "الاعتماد بشكل أكبر على العقل.",
  "De la volanté d'émancipation": "إرادة التحرر.",
  "Pour pouvoir rembourser son emprunt": "حتى يتمكن من سداد قرضه.",
  "Avoir la liberté d'être son propre patron": "التمتع بحرية أن يكون المرء رئيس نفسه.",
  "Il avait du mal à accepter ses choix": "كان يجد صعوبة في تقبل خياراته.",
  "Lui présenter son travail": "أن يعرض عليه عمله.",
  "Il cherche à convaincre": "إنه يحاول إقناع الآخرين.",
  "D'avoir choisi d'y aller seul": "أنه اختار الذهاب إلى هناك بمفرده",
  "Pour être autonome face aux petits travaux de la maison": "للاستقلالية في القيام بالأعمال المنزلية الصغيرة.",
  "De se montrer prudent": "توخي الحذر.",
  "Assister de façon discrète le client": "مساعدة العميل بطريقة غير ملحوظة.",
  "De sensibiliser l'opinion": "توعية الرأي العام.",
  "De surprendre par son attitude": "أن يفاجئ الآخرين بسلوكه.",
  "Il est ironique": "إنه ساخر.",
  "Se montrer chaleureux": "إظهار الود.",
  "De la mise en vente libre de jouets sans contrôle sanitaire": "طرح الألعاب للبيع بحرية دون رقابة صحية.",
  "Qu'ils soient détournés de leur objectif": "أن تنحرف عن هدفها.",
  "De sa propre personnalité": "شخصيتها هي نفسها.",
  "Obtenir un statut professionnel officiel pour les biffins": "الحصول على وضع مهني رسمي لجامعي الخردة.",
  "Manger plus léger sans changer ses habitudes": "تناول وجبات أخف دون تغيير العادات.",
  "Les habitants sont indifférents à l'une des richesses du Québec": "السكان غير مهتمين بإحدى ثروات كيبيك.",
  "Elle est encadrée par des normes strictes": "إنها تخضع لمعايير صارمة.",
  "La mise en relief des formules figées de la langue": "إبراز العبارات الجامدة في اللغة.",
  "Ils répondent à des critères insuffisamment exigeants": "إنها تستوفي معايير غير صارمة بما يكفي.",
  "À la difficulté de se retrouver dans un même lieu": "صعوبة التجمع في مكان واحد.",
  "Elle révèlerait la part de l'acquis due au groupe": "إنها تكشف عن دور ما نكتسبه من المجموعة.",
  "Il privilégie des partenaires impliqués dans la vie de leur région": "إنه يفضل الشركاء المشاركين في حياة منطقتهم.",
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
/** With context, DeepL often starts an answer as if it continued the text ("وهو", "فقد", "كما أن"). */
function standalone(ar, fr) {
  const verb = /^[وف]قد (?=ي)/.test(ar) || /\b(peut|peuvent|pourrait|risque)\b/.test(fr) ? 'قد' : 'لقد'
  return ar
    .replace(/^[وف]قد /, `${verb} `)
    .replace(/^كما أن/, 'إن')
    .replace(/^كما (?=[يت])/, '')
    .replace(/^[وف](?=(هو|هي|هم|هن|هما|هذا|هذه|هناك|من|لا|ليس|إن|إنه|إنها|نظرًا) )/, '')
    .replace(/^[وف](?=(ال|كان |منطق |شركات |موقف |أجور|تمويل))/, '')
    .replace(/^(هو|هي|هم|هن|هما) /, (_, p) => `إن${{ هو: 'ه', هي: 'ها', هم: 'هم', هن: 'هن', هما: 'هما' }[p]} `)
    .replace(/^و(?=(سي|ست|ي|لإ|إ|تح[قسل]|تج|تق|تس|تت|تن|توع|تع|تش|تؤ|تر|تخ|تد))/, '')
}
const BATCH = 50 // the most texts DeepL takes in one request
const PARALLEL = 4 // requests at the same time
const GAP = 450 // ms between two requests: DeepL refuses faster series with status 429
// What an interrupted run already translated; the next run goes on from there. Ignored by git.
const PROGRESS = new URL('../deepl-progress.local', import.meta.url)

const qcm = process.argv.includes('--qcm')
const files = (qcm ? ['qcm-reading', 'qcm-listening'] : ['exam-reading', 'exam-listening']).map((name) => {
  const url = new URL(`../src/data/${name}.json`, import.meta.url)
  const text = readFileSync(url, 'utf8')
  return { name, url, text, data: JSON.parse(text) }
})
const serialize = (f) => JSON.stringify(f.data, null, 1) + (f.text.endsWith('\n') ? '\n' : '')
const rows = qcm
  ? files.flatMap((f) => f.data.questions.map((q) => ({ q, fr: q.options[q.answer], ar: q.answerAr ?? '' })))
  : files.flatMap((f) => f.data.flatMap((e) => e.rows))
const texts = [...new Set(rows.map((r) => r.fr))].filter((fr) => !fixed.has(same(fr)))
/** Requests to send: { texts, context, save(translations) }. */
const jobs = []
const arabic = new Map()
if (qcm) {
  for (const r of rows) {
    if (!fixed.has(same(r.fr))) jobs.push({ texts: [r.fr], context: `${r.q.question}\n${r.q.text}`, save: ([ar]) => { r.done = ar } })
  }
} else {
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH)
    jobs.push({ texts: batch, save: (done) => batch.forEach((fr, j) => arabic.set(fr, done[j])) })
  }
}
console.log(`${rows.length} answers, ${jobs.length} requests, ${jobs.flatMap((j) => j.texts).join('').length} characters to translate`)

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

let nextStart = 0
async function pace() {
  const start = Math.max(Date.now(), nextStart)
  nextStart = start + GAP
  await new Promise((done) => setTimeout(done, start - Date.now()))
}

async function translate(batch, context, attempt = 1) {
  await pace()
  const res = await fetch(`https://${host}/v2/translate`, {
    method: 'POST',
    headers: { Authorization: `DeepL-Auth-Key ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: batch, context, source_lang: 'FR', target_lang: 'AR' }),
  })
  if ((res.status === 429 || res.status >= 500) && attempt < 6) {
    await new Promise((done) => setTimeout(done, 1000 * 2 ** attempt))
    return translate(batch, context, attempt + 1)
  }
  if (!res.ok) throw new Error(`DeepL answered ${res.status}: ${await res.text()}`)
  const { translations } = await res.json()
  if (translations.length !== batch.length || translations.some((t) => !t.text.trim())) throw new Error('DeepL left a text untranslated')
  return translations.map((t) => t.text.trim())
}

if (!onlyFixed) {
  const progress = existsSync(PROGRESS) ? JSON.parse(readFileSync(PROGRESS, 'utf8')) : {}
  const id = (job) => JSON.stringify([job.texts, job.context])
  const total = jobs.length
  try {
    await Promise.all(Array.from({ length: PARALLEL }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        progress[id(job)] ??= await translate(job.texts, job.context)
        job.save(progress[id(job)])
        if (jobs.length % 100 === 0) console.log(`${total - jobs.length} / ${total}`)
      }
    }))
  } catch (e) {
    writeFileSync(PROGRESS, JSON.stringify(progress))
    throw e
  }
}

// Nothing is written unless every text was translated.
let changed = 0
for (const r of rows) {
  let ar = fixed.get(same(r.fr)) ?? r.done ?? arabic.get(r.fr) ?? r.ar
  // DeepL words the "(audio)" note in several ways.
  if (/\(audio\)$/.test(r.fr)) ar = ar.replace(/\([^()]*\)$/, '(صوتي)')
  if (qcm) ar = standalone(ar, r.fr)
  if (ar !== r.ar) changed++
  if (!qcm) r.ar = ar
  else if (ar) r.q.answerAr = ar
}
for (const f of files) writeFileSync(f.url, serialize(f))
if (!onlyFixed) rmSync(PROGRESS, { force: true })
console.log(`✓ ${changed} Arabic translations changed`)
