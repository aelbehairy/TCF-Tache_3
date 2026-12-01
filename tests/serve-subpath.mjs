// Serves dist/ under /tcf-canada-tache3/ only, like GitHub Pages: anything outside is a 404.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = '/tcf-canada-tache3/'
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }

createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname
  try {
    if (!path.startsWith(BASE)) throw new Error('outside base')
    const file = normalize(join(dist, path.slice(BASE.length) || 'index.html'))
    if (!file.startsWith(dist)) throw new Error('outside dist')
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body)
  } catch {
    res.writeHead(404).end('not found')
  }
}).listen(4199)
