// Turns captured terminal output (with ANSI colours) into an HTML page, so the CLI can be screenshotted.
// Usage: node ansi2html.mjs in.txt out.html
import { readFileSync, writeFileSync } from 'node:fs'

const src = readFileSync(process.argv[2], 'utf8')
  .replace(/\x1b\[\?25[hl]/g, '')
  .replace(/\x1b\[\d*A/g, '')
  .split('\n')
  .map((l) => l.split('\r').pop()) // keep what is left after the last carriage return (spinner frames)
  .join('\n')
  .replace(/\x1b\[2K/g, '')

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const st = { c: null, b: false, d: false, i: false }
const open = () => {
  const s = []
  if (st.c) s.push(`color:${st.c}`)
  if (st.b) s.push('font-weight:bold')
  if (st.d) s.push('opacity:.6')
  if (st.i) s.push('font-style:italic')
  return `<span style="${s.join(';')}">`
}
let html = open()
for (const part of src.split(/(\x1b\[[0-9;]*m)/)) {
  const m = part.match(/^\x1b\[([0-9;]*)m$/)
  if (!m) {
    html += esc(part)
    continue
  }
  const codes = m[1].split(';').map(Number)
  for (let i = 0; i < codes.length; i++) {
    const c = codes[i]
    if (c === 38 && codes[i + 1] === 2) {
      st.c = `rgb(${codes[i + 2]},${codes[i + 3]},${codes[i + 4]})`
      i += 4
    } else if (c === 39) st.c = null
    else if (c === 1) st.b = true
    else if (c === 2) st.d = true
    else if (c === 22) st.b = st.d = false
    else if (c === 3) st.i = true
    else if (c === 23) st.i = false
    else if (c === 0) Object.assign(st, { c: null, b: false, d: false, i: false })
  }
  html += '</span>' + open()
}
writeFileSync(
  process.argv[3],
  `<html><body style="margin:0;background:#0b0606;color:#ccc;font:14px/1.2 Menlo,monospace;padding:18px 22px"><pre style="margin:0">${html}</span></pre></body></html>`
)
