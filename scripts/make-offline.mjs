// Builds one self-contained HTML file that works from file://, with every section included.
// Run: npm run offline   →   dist-offline/tcf-canada.html
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { build } from 'vite'

const result = await build({
  logLevel: 'warn',
  build: {
    write: false,
    // Lazy sections must end up in the same file: a page opened from file:// cannot fetch chunks.
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const output = (Array.isArray(result) ? result[0] : result).output
const scripts = output.filter((o) => o.type === 'chunk')
const styles = output.filter((o) => o.type === 'asset' && o.fileName.endsWith('.css'))
if (scripts.length !== 1) throw new Error(`expected 1 script, got ${scripts.map((s) => s.fileName).join(', ')}`)

const js = scripts[0].code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')
const css = styles.map((s) => String(s.source)).join('\n').replace(/<\/style/gi, '<\\/style')
const icon = 'data:image/svg+xml;base64,' + readFileSync(new URL('../public/favicon.svg', import.meta.url)).toString('base64')

// Replacement functions, so that "$" sequences in the bundle are not treated as patterns.
let html = String(output.find((o) => o.fileName === 'index.html').source)
  .replace(/<link rel="stylesheet"[^>]*>/g, '')
  .replace(/<script type="module"[^>]*><\/script>/g, '')
  .replace('./favicon.svg', () => icon)
  .replace('</head>', () => `<style>${css}</style>\n</head>`)
  .replace('</body>', () => `<script type="module">${js}</script>\n</body>`)

const dir = new URL('../dist-offline/', import.meta.url)
mkdirSync(dir, { recursive: true })
writeFileSync(new URL('tcf-canada.html', dir), html)
console.log(`✓ dist-offline/tcf-canada.html — ${(Buffer.byteLength(html) / 1024).toFixed(0)} kB`)
