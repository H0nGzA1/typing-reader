// Turns a Project Gutenberg plain-text book into { title, author, chapters, paras }: the same
// shape tools/build_library.py writes for the built-in books, and the same rules (drop the
// Gutenberg header and footer, find chapter headings, merge short paragraphs into pages).
// Plain regexes only (no lookbehind, no inline flags) so older WebKit builds run it too.

const MIN_CHUNK = 280, MAX_PARA = 900

const cleanBlock = t => t.replace(/\s+/g, ' ').trim().replace(/_/g, '')

const isHeading = b =>
  /^(chapter|book|part|adventure)\b.{0,80}$/i.test(b) ||
  /^[IVXLC]+\.?(\s+[A-Z0-9][A-Z0-9 ,.'’\-]+)?$/.test(b) ||
  /^THE [A-Z ,.'’\-]{3,60}$/.test(b)
const isBare = b => /^(chapter|book|part)\s+\S+?\.?$/i.test(b) || /^[IVXLC]+\.?$/.test(b)
const isUpper = t => /[A-Za-z]/.test(t) && t === t.toUpperCase()

/** "CHAPTER IV. THE RED-HEADED LEAGUE" -> "Chapter IV. The Red-headed League" */
function titled(t) {
  if (!isUpper(t)) return t
  return t.split(/\s+/).map(w => (/^[ivxlc]+\.?$/i.test(w) ? w.toUpperCase() : w[0] + w.slice(1).toLowerCase())).join(' ')
}

/** Split a very long paragraph at sentence ends into pieces of about MAX_PARA characters. */
function splitLong(para) {
  if (para.length <= MAX_PARA) return [para]
  const out = []
  let cur = ''
  for (const s of para.replace(/([.!?"])\s+(?=[A-Z"'])/g, '$1\u0000').split('\u0000')) {
    if (cur && cur.length + s.length > MAX_PARA) { out.push(cur); cur = s } else cur = `${cur} ${s}`.trim()
  }
  return cur ? [...out, cur] : out
}

/** Merge short paragraphs (joined by a typed line break) so each page has some length. */
function chunkSections(sections) {
  const paras = [], chapters = []
  for (const [title, ps] of sections) {
    const pieces = ps.filter(Boolean).flatMap(splitLong)
    if (!pieces.length) continue
    chapters.push([title, paras.length])
    let cur = ''
    for (const p of pieces) {
      cur = cur ? `${cur}\n${p}` : p
      if (cur.length >= MIN_CHUNK) { paras.push(cur); cur = '' }
    }
    if (cur) paras.push(cur)
  }
  return { paras, chapters }
}

function parseGutenberg(raw) {
  raw = raw.replace(/\r/g, '')
  const meta = k => raw.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1].trim() ?? ''
  const title = meta('Title') || 'Untitled'
  const author = meta('Author')
  const start = raw.indexOf('*** START OF')
  let body = start >= 0 ? raw.slice(raw.indexOf('\n', start) + 1) : raw
  const end = body.indexOf('*** END OF')
  if (end >= 0) body = body.slice(0, end)

  const blocks = body.split(/\n\s*\n/).map(cleanBlock)
    .filter(b => b && !/^\[(Illustration|Transcriber)/i.test(b))
  const head = blocks.map(b => b.length < 90 && isHeading(b))
  const sections = []
  let story = '' // last full title, so bare part numbers read "Story · II"
  for (let k = 0; k < blocks.length; k++) {
    if (!head[k]) { sections.at(-1)?.[1].push(blocks[k]); continue }
    let t = blocks[k]
    // consecutive headings: "Chapter 2." + "The Curse..." merge; "II" after "I" is a contents list
    while (k + 1 < blocks.length && head[k + 1] && !isBare(blocks[k + 1])) {
      k++
      if (isBare(t)) t = `${t} ${blocks[k]}`
    }
    // an unmatched bracket is a leftover of an [Illustration: ...] note ("Chapter I.]"); a matched pair is part of the title
    if ((t.match(/\[/g) ?? []).length !== (t.match(/\]/g) ?? []).length) t = t.replace(/[[\]]/g, '').trim()
    t = titled(t)
    if (isBare(t) && /^[IVXLC]+\.?$/.test(t) && story) t = `${story} · ${t.replace(/\.$/, '')}`
    else if (!isBare(t) && !/^[IVXLC. ]+$/.test(t)) story = t
    sections.push([t, []])
  }
  // contents pages leave empty sections; the book-title section holds front matter
  let kept = sections.filter(([t, ps]) => ps.join('').length > 400 && t.toLowerCase() !== title.toLowerCase())
  if (!kept.length) kept = [[title, blocks]] // no chapter headings found: the whole book is one chapter
  return { title, author, ...chunkSections(kept) }
}

if (typeof module !== 'undefined') module.exports = { parseGutenberg } // for the parity check in tools/
