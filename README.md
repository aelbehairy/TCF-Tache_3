# TCF Canada — Tâche 3

A static study site for TCF Canada, with eight sections:

| Section | Address | Data file in `src/data/` |
| --- | --- | --- |
| Écrit T3: 78 writing topics | `#/`, `#/topic/<id>` | `topics.json` |
| Oral T2 — Sujets: 35 role-play subjects | `#/eo-tache2`, `#/eo-tache2/<id or number>` | `eo-tache2.json` |
| Oral T2 — Questions: 93 all-purpose questions | `#/eo-questions`, `#/eo-questions/<category>` | `eo-questions.json` |
| Oral T3 — Sujets: 45 opinion subjects with advantages, disadvantages and an example | `#/eo-tache3`, `#/eo-tache3/<id or number>` | `eo-tache3.json` |
| Oral T3 — Outils: 69 sentence templates and an answer builder | `#/eo-outils`, `#/eo-outils/<topic id>` | `eo-outils.json` |
| Lecture: reading answers, 47 tests | `#/exam-lecture`, `#/exam-lecture/<test id>` | `exam-reading.json` |
| Écoute: listening answers, 47 tests | `#/exam-ecoute`, `#/exam-ecoute/<test id>` | `exam-listening.json` |
| Lecture: 420 B2–C2 reading questions | `#/exam-lecture/qcm` | `qcm-reading.json` |
| Écoute: 456 B2–C2 listening questions | `#/exam-ecoute/qcm` | `qcm-listening.json` |
| Préparation TCF: a corrected test, 46 questions in 6 parts, with explanations in Arabic | `#/exam-prep`, `#/exam-prep/<part id>` | `prep.json` |

The speaking, reading and listening sections load on demand, each with its own data.

## Writing Tâche 3

It has 78 debate topics, each with **POUR** and **CONTRE** arguments written in French. Each argument also has an Arabic and an English explanation that you can show or hide.

Topics, categories and argument ideas come from **Sara Toumi**, *Idées et structure tâche 3 expression écrite TCF Canada* (2025, @SARATOUMITCF). The French wording on the site is paraphrased, and the Arabic and English explanations were written for this site.

**Stack:** Vite, React and TypeScript. There is no backend, login, or API key. Routing uses the URL hash (`#/topic/<id>`), so direct links work on GitHub Pages.

## Run locally

Requires Node 20 or later.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # checks the data, type-checks, and outputs dist/
npm run preview    # serves dist/ locally
npm run offline    # writes dist-offline/tcf-canada.html, one file that works without a server
node --env-file=.env.local scripts/translate-exams.mjs   # Arabic of the exam answers, from DeepL; add --qcm for the question banks
npm run test:e2e   # browser tests; needs @playwright/test and Google Chrome (see below)
```

## Deploy to GitHub Pages

1. Push this folder to a GitHub repository, using the `main` branch.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Each push to `main` runs `.github/workflows/deploy.yml`, which builds the site and publishes it to `https://<user>.github.io/<repository-name>/`.

No configuration is needed for the repository name. `vite.config.ts` uses `base: './'`, so all asset paths are relative.

Topic links take one of these forms:

- `…/#/topic/t71-sieste-au-travail` (full topic ID)
- `…/#/topic/71` (topic number)

## Update the writing topics

The writing content lives in **`src/data/topics.json`**. Edit that file, then run `npm run validate`. The build runs the same check and stops if it finds a problem.

```jsonc
{
  "id": "t71-sieste-au-travail",      // stable ID used in URLs and saved progress. Don't rename it.
  "number": 71,                        // order in the guide (1–78)
  "category": "monde-professionnel",   // must match an id in "categories"
  "sourcePage": 99,                    // page printed in the guide's table of contents
  "bodyPage": 102, "pdfPage": 107,     // printed page where the topic starts / page index in the PDF
  "title":   { "fr": "…", "ar": "…", "en": "…" },
  "summary": { "fr": "…", "ar": "…", "en": "…" },
  "groupLabels": { … },                // optional: custom headings in place of POUR / CONTRE
  "pour":   [ { "id": "t71-…-p1", "fr": "…", "ar": "…", "en": "…" } ],
  "contre": [ { "id": "t71-…-c1", "fr": "…", "ar": "…", "en": "…" } ],
  "priority": {                        // optional
    "type": "reported",                // or "recommended" (needs "reason": {fr, ar, en})
    "coverage": "what the evidence covers",
    "evidence": [ { "source": "<evidenceSources id>", "reportedAs": "title as listed" } ]
  },
  "review": ["notes about unclear or unusual source passages"],
  "notes":  ["editorial notes"]
}
```

The validator enforces these rules:

- There are exactly 78 topics, numbered in order.
- Topic and argument IDs are unique.
- Every title, summary and argument has `fr`, `ar` and `en` text.
- Categories and evidence sources point to entries that exist.
- A `"reported"` priority cites at least two different websites.

### Priority badges

- **★ Frequently reported in practice materials**: the topic appears in dated subject collections from at least two different websites. These are unofficial lists of subjects reported by candidates or written for practice. They do **not** show how often a subject appears in the official exam.
- **Recommended practice**: a broad, reusable topic, or one reported by only a single site. Each of these topics includes a short reason.

To add evidence, first add the source to `evidenceSources` with its URL, date and what it covers. Then reference it from the topic.

## Update the speaking data

Run `npm run validate` after editing. Text that this site wrote is marked `"addedBy": "site"` (or `{"ar": "site", "en": "site"}` per language). Text without a mark comes from the source PDF and must stay as printed; write every correction in `review`.

In each file, `meta.source.author` starts with `TODO` because the PDFs name no author. Replace it with the name and the pages will show it instead of "source PDF provided by the user".

**`eo-tache2.json`**

```jsonc
{
  "id": "eo2-13-velo-ottawa",          // stable, used in URLs and saved progress. Don't rename it.
  "number": 13,
  "category": "transports-mobilite",   // an id in "categories"
  "alsoIn": [],                        // other categories where the PDF repeats this subject
  "sourcePage": 10, "sourceRef": "(Partie 6 – Sujet 2)",
  "title":    { "fr": "…", "ar": "…", "en": "…", "addedBy": "site" },
  "scenario": { "fr": "…", "ar": "…", "en": "…", "addedBy": { "ar": "site", "en": "site" } },
  "introduction": { "fr": "…", "ar": "…", "addedBy": { "ar": "site" } },
  "questions": [ { "id": "eo2-13-velo-ottawa-q1", "fr": "…", "ar": "…", "en": "…", "addedBy": { … } } ],  // 10
  "conclusion": { "fr": "…", "ar": "…", "addedBy": { "ar": "site" } },
  "variants": [],                      // same scenario printed again with another script
  "priority": { … },                   // same format as topics.json
  "review": []
}
```

In each script, 3 to 5 questions have `"easy": true`: short questions this site suggests memorising first. They are highlighted and shown before the others; the file keeps the PDF order.

Every speaking question, in `eo-tache2.json` and `eo-questions.json`, has a `"level"` from `A1` to `C2`: this site's estimate of the CEFR level needed to ask the question and understand it. It shows as a badge beside the question.

Each category also has an `icon` (a lucide icon listed in `src/eo/Tache2.tsx`) and `relatedQuestions` (a category id in `eo-questions.json`). A subject can set its own `relatedQuestions` when its topic differs from its PDF category.

**`eo-questions.json`**: `categories` and `questions`, each with `id`, `category`, `sourcePage`, `fr`, `ar` (both from the PDF), `en` (added), and an optional `review`.

**`eo-outils.json`**: `sections` in speech order, each with `id`, `fr`, `hint`, `hintAr`, `ar`, `en`, `sourcePage`, `review` and `templates` (`id`, `sourcePage`, `fr`, its Arabic translation in `translation.ar`, plus `ar`/`en` explanations of when to use it).

**`prep.json`**: built by `node scripts/import-prep.mjs` from `sources/TCF_Canada_Test_Corrige.docx`. Each question is followed by a `Réponse` paragraph and a `الشرح` paragraph; parts are `Heading 1` lines such as `1. Grammaire fondamentale (20 points)` followed by their Arabic title, and `Heading 2` lines start a sub-group. The script stops if a question has no answer or explanation, if there are not 6 parts, or if the points do not add up to 100. It also stores `mark`, the words of the answer that fill the blank or correct the sentence, which the page highlights. "I got it right" ticks are saved in the browser (`prepKnown`).

**`eo-tache3.json`**: built by `node scripts/import-eo3.mjs` from `sources/Sujets_Expression_Orale_B1_FR_AR.xlsx` (columns: N°, subject, 3 advantages, 3 disadvantages and an example, each in French then Arabic). The script reads the spreadsheet without any dependency and stops if a column is missing or a cell does not hold exactly three numbered items. Each subject has `id` (`eo3-01`…), `number`, `title`, `pour`, `contre` (three `{ id, fr, ar }` each) and `example`. The page shares the Arabic switch and the 4:30 timer with Outils T3. Run the script again after editing the spreadsheet.

**`eo-counts.json`**: totals for the home page. The validator tells you when to change them.

The validator also rejects duplicate IDs, empty text, unknown categories, leftover emoji or invisible characters, and broken lam-alef sequences such as `األ`.

### Speaking priority badges

The rules are the same as for writing. prepmontcfca.com and tcf-canada.ca print the same lists, so they count as one site. The full policy is in `meta.evidencePolicy`.

## Browser tests

```bash
npm install -D @playwright/test
npm run test:e2e
```

The tests run against `dist/` served under `/tcf-canada-tache3/`, and against the offline file opened with `file://`.

## Reading and listening answers

`node scripts/import-exams.mjs` copies the answers out of `sources/exam.html` into `src/data/`, unchanged. A letter `—` means the letter is missing in that file.

`node scripts/import-qcm.mjs` builds the B2–C2 question banks from the two PDFs in `sources/` (« Comprehension ecrite B2 C1 C2 avec traduction.pdf » and « TCF_CO_B2_C1_C2_sans_doublons.pdf »). It reads them with `scripts/pdf-text.mjs`, a small extractor with no dependencies, and turns the Arabic of the reading answers back into logical order. Each question keeps its level, the tests it appeared in, the passage or transcript, the four options, the correct one (`answer`, 0 = A) and, for reading, the Arabic translation of that answer. Some listening questions have an empty `question`: the PDF does not separate it from the transcript. `scripts/validate-qcm.mjs` checks both files on every build.

On the question pages, questions are sorted by how many tests they appeared in. Key words are found automatically (`src/exams/keywords.ts`): the content words of the question are highlighted in blue, and the words of the passage that echo the correct answer in yellow. "Hide all answers and practise" hides every answer until you pick one; picks are saved in the browser.

Wrong-answer marks (`src/exams/marks.ts`) are saved in `localStorage` (`tcf_wrong_v1`, `tcf_wrong_state_v1`) and, while one of these tabs is open, synced with a Firebase database. Its address is in the source, so the database rules decide who can read or change the marks. The browser tests replace the database with a fake one.

The pencil next to an Arabic answer corrects its translation (`src/exams/edits.ts`). Corrections are saved in `localStorage` (`tcf-ar-edits:v1`) and synced with their own document (`tcf_wrong/aredits-…`). They belong to the French sentence, so a correction shows everywhere that sentence is an answer, for every visitor.

Questions ticked for printing on the speaking subjects (`src/eo/picks.ts`) work the same way: saved in `localStorage` (`tcf-eo2-picks:v1`) and, while the subjects are open, synced with their own document next to the marks (`tcf_wrong/eo2picks-…`), so the marks are never touched. Each tick keeps the time of its last change and the newest change wins. Ticks saved by the previous version (`eo2Selected` in the settings) are taken over once.

## Printing

The writing topics and speaking Tâche 2 subjects have print buttons: the list prints every item it currently shows, and a topic or subject page prints that one. French is always printed; the Arabic and English buttons decide which translations are added. ★ marks frequently reported items and easy questions.

A speaking subject page also lists its related pass-partout questions. Every question there, from the script or the related list, has a checkbox. Ticks are saved for that subject only, because several subjects share one pass-partout category. "Print" prints the whole script with all the related pass-partout questions before the conclusion; "Print selected" prints the subject's introduction, only the ticked questions and the conclusion. "Show only selected" hides the unticked questions on the page. On the subjects list, "Print selected questions" does this for every subject that has ticks.

## Saved data

Bookmarks, "Studied" progress, explanation languages and study mode, plus speaking bookmarks, starred questions, timers and the answer draft (`eo2…`, `eoq…`, `eot…`, `eoBuilder`), are saved in the browser's `localStorage` under the key `tcf-tache3:v1`. Nothing is sent to a server. The **Sources** page has a button that resets them.
