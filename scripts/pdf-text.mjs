// Small PDF text extractor for the source PDFs: Flate/ASCII85 streams, object streams and
// ToUnicode CMaps. It returns the text lines of each page, in drawing order. No dependencies.
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

function ascii85(b) {
  const s = b.toString('latin1').replace(/\s/g, '').replace(/^<~/, '').replace(/~>.*$/, '')
  const out = []
  let group = []
  const flush = (n) => {
    while (group.length < 5) group.push(84)
    let v = 0
    for (const c of group) v = v * 85 + c
    out.push(...[(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].slice(0, n - 1))
    group = []
  }
  for (const ch of s) {
    if (ch === 'z' && group.length === 0) { out.push(0, 0, 0, 0); continue }
    group.push(ch.charCodeAt(0) - 33)
    if (group.length === 5) flush(5)
  }
  if (group.length) flush(group.length)
  return Buffer.from(out)
}

/** Value of /key in a dictionary string; nested << >> are balanced. */
function get(dict, key) {
  const r = new RegExp('/' + key + '(?![\\w])\\s*').exec(dict)
  if (!r) return null
  const i = r.index + r[0].length
  if (dict.startsWith('<<', i)) {
    let depth = 0
    for (let j = i; j < dict.length - 1; j++) {
      if (dict.startsWith('<<', j)) { depth++; j++ } else if (dict.startsWith('>>', j)) { depth--; j++; if (!depth) return dict.slice(i, j + 1) }
    }
    return dict.slice(i)
  }
  const v = dict.slice(i).match(/^(\d+\s+0\s+R|\[[^\]]*\]|\/[^\s/[\]<>()]+|[\d.]+)/)
  return v ? v[1] : null
}

const utf16 = (h) => {
  let s = ''
  for (let i = 0; i + 4 <= h.length; i += 4) s += String.fromCharCode(parseInt(h.slice(i, i + 4), 16))
  return h.length === 2 ? String.fromCharCode(parseInt(h, 16)) : s
}

function parseCMap(txt) {
  const map = new Map()
  const cs = txt.match(/begincodespacerange\s*<([0-9a-fA-F]+)>/)
  const bytes = cs ? cs[1].length / 2 : 1
  for (const blk of txt.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const e of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) map.set(parseInt(e[1], 16), utf16(e[2]))
  for (const blk of txt.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const e of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]*)\])/g)) {
      const lo = parseInt(e[1], 16)
      const hi = parseInt(e[2], 16)
      if (e[3]) {
        const base = parseInt(e[3], 16)
        for (let c = lo; c <= hi; c++) map.set(c, String.fromCharCode(base + c - lo))
      } else {
        const list = [...e[4].matchAll(/<([0-9a-fA-F]+)>/g)].map((x) => utf16(x[1]))
        for (let c = lo; c <= hi; c++) map.set(c, list[c - lo] ?? '')
      }
    }
  }
  return { map, bytes }
}

function unescapeLiteral(lit) {
  let s = ''
  for (let i = 0; i < lit.length; i++) {
    const c = lit[i]
    if (c !== '\\') { s += c; continue }
    const n = lit[++i]
    if (/[0-7]/.test(n)) {
      let o = n
      while (o.length < 3 && /[0-7]/.test(lit[i + 1])) o += lit[++i]
      s += String.fromCharCode(parseInt(o, 8))
    } else s += ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' })[n] ?? n
  }
  return s
}
const hexBytes = (h) => {
  h = h.replace(/\s/g, '')
  if (h.length % 2) h += '0'
  let s = ''
  for (let i = 0; i < h.length; i += 2) s += String.fromCharCode(parseInt(h.slice(i, i + 2), 16))
  return s
}

/** @returns {string[][]} the text lines of every page */
export function pdfPages(file) {
  const buf = readFileSync(file)
  const bin = buf.toString('latin1')
  const objs = new Map()

  const objRe = /(\d+)\s+0\s+obj\b/g
  let m
  while ((m = objRe.exec(bin))) {
    const start = m.index + m[0].length
    const end = bin.indexOf('endobj', start)
    if (end < 0) continue
    let dict = bin.slice(start, end)
    let stream = null
    const si = dict.indexOf('stream')
    if (si >= 0 && /^\s*<</.test(dict)) {
      let ds = start + si + 6
      if (bin[ds] === '\r') ds++
      if (bin[ds] === '\n') ds++
      const head = dict.slice(0, si)
      const len = head.match(/\/Length\s+(\d+)(\s+0\s+R)?/)
      let raw = len && !len[2] ? buf.subarray(ds, ds + +len[1]) : buf.subarray(ds, start + dict.lastIndexOf('endstream'))
      if (/ASCII85Decode/.test(head)) raw = ascii85(raw)
      if (/FlateDecode/.test(head)) { try { raw = inflateSync(raw) } catch { raw = Buffer.alloc(0) } }
      stream = raw
      dict = head
    }
    objs.set(+m[1], { dict, stream })
    objRe.lastIndex = end
  }
  for (const o of [...objs.values()]) {
    if (!/\/Type\s*\/ObjStm/.test(o.dict) || !o.stream) continue
    const n = +get(o.dict, 'N')
    const first = +get(o.dict, 'First')
    const s = o.stream.toString('latin1')
    const head = s.slice(0, first).trim().split(/\s+/).map(Number)
    for (let i = 0; i < n; i++) {
      const end = i + 1 < n ? head[2 * i + 3] : s.length - first
      if (!objs.has(head[2 * i])) objs.set(head[2 * i], { dict: s.slice(first + head[2 * i + 1], first + end), stream: null })
    }
  }
  const deref = (v) => { const r = v && v.match(/^\s*(\d+)\s+0\s+R/); return r ? objs.get(+r[1]) : null }
  const dictOf = (v) => (v && /R\s*$/.test(v) ? deref(v)?.dict ?? '' : v ?? '')

  const fonts = new Map()
  const fontOf = (o) => {
    if (!fonts.has(o)) {
      const tu = deref(get(o.dict, 'ToUnicode'))
      fonts.set(o, tu?.stream ? parseCMap(tu.stream.toString('latin1')) : { map: null, bytes: /Type0/.test(o.dict) ? 2 : 1 })
    }
    return fonts.get(o)
  }

  const pages = []
  const walk = (o) => {
    if (!o) return
    if (/\/Type\s*\/Pages/.test(o.dict)) for (const k of get(o.dict, 'Kids').matchAll(/(\d+)\s+0\s+R/g)) walk(objs.get(+k[1]))
    else if (/\/Type\s*\/Page\b/.test(o.dict)) pages.push(o)
  }
  const root = [...objs.values()].find((o) => /\/Type\s*\/Catalog/.test(o.dict))
  walk(deref(get(root.dict, 'Pages')))

  return pages.map((page) => {
    const res = dictOf(get(page.dict, 'Resources'))
    const fontDict = dictOf(get(res, 'Font'))
    const pageFonts = {}
    for (const f of fontDict.matchAll(/\/([^\s/<>[\]()]+)\s+(\d+)\s+0\s+R/g)) pageFonts[f[1]] = fontOf(objs.get(+f[2]))
    const cont = get(page.dict, 'Contents')
    const refs = cont.startsWith('[') ? [...cont.matchAll(/(\d+)\s+0\s+R/g)].map((k) => objs.get(+k[1])) : [deref(cont)]
    const src = Buffer.concat(refs.map((o) => o?.stream).filter(Boolean)).toString('latin1')

    const decode = (raw, font) => {
      if (!font) return raw
      let s = ''
      for (let i = 0; i + font.bytes <= raw.length; i += font.bytes) {
        const code = font.bytes === 2 ? (raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1) : raw.charCodeAt(i)
        s += font.map ? font.map.get(code) ?? '' : String.fromCharCode(code)
      }
      return s.replace(/\0/g, '') // glyphs mapped to U+0000 carry no text
    }
    const lines = []
    let cur = ''
    let font = null
    let y = 0
    let lastY = null
    const flush = () => { if (cur.trim()) lines.push(cur.replace(/\s+$/, '')); cur = '' }
    const moveTo = (ny) => { if (lastY !== null && Math.abs(ny - lastY) > 1) flush(); lastY = ny }
    const tokens = /\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]*>|\[|\]|\/[^\s/[\]()<>]+|-?[\d.]+|[A-Za-z'"*]+/g
    const stack = []
    let arr = null
    let t
    while ((t = tokens.exec(src))) {
      const s = t[0]
      if (s === '[') { arr = []; continue }
      if (s === ']') { stack.push(arr ?? []); arr = null; continue }
      if (arr) { arr.push(s); continue }
      if (!/^[A-Za-z'"*]+$/.test(s)) { stack.push(s); continue }
      if (s === 'Tf') font = pageFonts[stack[stack.length - 2]?.slice(1)] ?? null
      else if (s === 'Td' || s === 'TD') { y += +stack[stack.length - 1]; moveTo(y) }
      else if (s === 'Tm') { y = +stack[stack.length - 1]; moveTo(y) }
      else if (s === 'T*') { y -= 1000; moveTo(y) }
      else if (s === 'BT') y = 0
      else if (s === 'Tj' || s === "'" || s === '"') {
        const a = stack[stack.length - 1] ?? ''
        cur += decode(a.startsWith('(') ? unescapeLiteral(a.slice(1, -1)) : hexBytes(a.slice(1, -1)), font)
      } else if (s === 'TJ') {
        for (const p of stack[stack.length - 1] ?? []) {
          if (p.startsWith('(')) cur += decode(unescapeLiteral(p.slice(1, -1)), font)
          else if (p.startsWith('<')) cur += decode(hexBytes(p.slice(1, -1)), font)
          else if (+p < -200) cur += ' '
        }
      }
      stack.length = 0
    }
    flush()
    return lines
  })
}
