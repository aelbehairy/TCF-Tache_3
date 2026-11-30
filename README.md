# TCF Canada — Tâche 3

A static study site for the TCF Canada writing **Tâche 3**. It has 78 debate topics, each with **POUR** and **CONTRE** arguments written in French. Each argument also has an Arabic and an English explanation that you can show or hide.

Topics, categories and argument ideas come from **Sara Toumi**, *Idées et structure tâche 3 expression écrite TCF Canada* (2025, @SARATOUMITCF). The French wording on the site is paraphrased, and the Arabic and English explanations were written for this site.

**Stack:** Vite, React and TypeScript. There is no backend, login, or API key. Routing uses the URL hash (`#/topic/<id>`), so direct links work on GitHub Pages.

## Run locally

Requires Node 20 or later.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # checks the data, type-checks, and outputs dist/
npm run preview    # serves dist/ locally
```

## Deploy to GitHub Pages

1. Push this folder to a GitHub repository, using the `main` branch.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Each push to `main` runs `.github/workflows/deploy.yml`, which builds the site and publishes it to `https://<user>.github.io/<repository-name>/`.

No configuration is needed for the repository name. `vite.config.ts` uses `base: './'`, so all asset paths are relative.

Topic links take one of these forms:

- `…/#/topic/t71-sieste-au-travail` (full topic ID)
- `…/#/topic/71` (topic number)

## Update the topic data

All content lives in **`src/data/topics.json`**. Edit that file, then run `npm run validate`. The build runs the same check and stops if it finds a problem.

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

## Saved data

Bookmarks, "Studied" progress, explanation languages and study mode are saved in the browser's `localStorage` under the key `tcf-tache3:v1`. Nothing is sent to a server. The **Sources** page has a button that resets them.
