// Typing Reader: documents (practice, library books, your own texts) + the typing engine.
const $ = s => document.querySelector(s)

// ---------- text ----------

/** Make any text typeable on a US keyboard: accents, curly quotes, dashes. */
function normalize(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’‚‛′]/g, "'").replace(/[“”„‟″]/g, '"')
    .replace(/[\u2013\u2014\u2015\u2212]/g, '-').replace(/\u2026/g, '...').replace(/\u00a0/g, ' ')
    .replace(/æ/g, 'ae').replace(/Æ/g, 'Ae').replace(/œ/g, 'oe').replace(/Œ/g, 'Oe').replace(/½/g, '1/2')
}
const typeable = ch => ch === '\n' || (ch >= ' ' && ch <= '~') // anything else (中文, £, emoji) is skipped
const cleanPage = t => normalize(t).split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n')

/** Pasted / file text -> paragraphs; markdown marks and code blocks dropped. */
function toParagraphs(raw) {
  return raw.replace(/```[\s\S]*?```/g, '')
    .replace(/^[ \t]{0,3}(#{1,6}|[-*+]|>)[ \t]+/gm, '')
    .split(/\n\s*\n/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

/** Join short paragraphs (with a typed line break) so each page has some length. */
function mergeShort(paras, min = 280) {
  const out = []
  let cur = ''
  for (const p of paras) {
    cur = cur ? `${cur}\n${p}` : p
    if (cur.length >= min) { out.push(cur); cur = '' }
  }
  return cur ? [...out, cur] : out
}

// ---------- documents ----------

const CATEGORY_NOTES = {
  '专项练习': '针对你错题本里的中式英文模式写的短文',
  '现代小说': '句子短、口语化，练语感最好',
  '推理小说': '对话多、节奏快，不容易走神',
  '技术写作': '最接近你日常要写的英文',
  '协作沟通': '写 issue、提意见、做决策的英文',
  '我的文本': '粘贴或导入的内容',
}
let custom = store.get('tr.custom', store.get('tp.custom', []))
const progress = store.get('tr.progress', {}) // book -> page
const caretAt = store.get('tr.pos', {})        // book -> { page, pos }: where inside that page you stopped
let posTimer = 0
/** Remember the caret inside the page, half a second after the last key. */
function savePos() {
  clearTimeout(posTimer)
  posTimer = setTimeout(() => {
    if (!T.doc) return
    caretAt[T.doc.id] = { page: T.page, pos: T.done ? 0 : T.pos }
    store.set('tr.pos', caretAt)
  }, 500)
}
const docCache = new Map()

function practiceDoc() {
  const pages = [], chapters = []
  for (const p of window.PASSAGES ?? []) {
    chapters.push([`[${p.focus}] ${p.title}`, pages.length, p.note])
    pages.push(...toParagraphs(p.text))
  }
  return { id: 'practice', title: '专项练习：中式英文', author: '为你写的', pages, chapters }
}

function customDoc(c) {
  return { id: c.id, title: c.title, author: '我的文本', pages: mergeShort(toParagraphs(c.text)), chapters: [] }
}

let bookArrived = null
window.registerBook = data => bookArrived?.(data)
function loadBook(meta) {
  return new Promise((resolve, reject) => {
    bookArrived = data => resolve({ id: meta.id, title: meta.title, author: meta.author, pages: data.paras, chapters: data.chapters })
    const s = document.createElement('script')
    s.src = `library/${meta.id}.js`
    s.onerror = () => reject(new Error('missing ' + s.src))
    document.head.append(s)
  })
}

async function getDoc(id) {
  if (docCache.has(id)) return docCache.get(id)
  let doc
  if (id === 'practice') doc = practiceDoc()
  else if (id === 'words') doc = wordsDoc()
  else if (custom.some(c => c.id === id)) doc = customDoc(custom.find(c => c.id === id))
  else {
    const meta = (window.LIBRARY ?? []).find(b => b.id === id)
    if (!meta) return getDoc('practice')
    doc = await loadBook(meta)
  }
  docCache.set(id, doc)
  return doc
}

// ---------- typing engine ----------

const T = { doc: null, page: 0, chars: [], spans: [], marks: [], sentenceOf: [], pos: 0, startedAt: 0, keys: 0, good: 0, done: false,
  win: [-1, -1], blocks: new Map() } // the pages on screen: page index -> its paragraph element
const scrollMode = () => settings.readMode === 'scroll'

async function openDoc(id, page) {
  const doc = await getDoc(id)
  T.doc = doc
  store.set('tr.last', doc.id)
  const sel = $('#chapter')
  sel.replaceChildren(...doc.chapters.map(([title, start]) => new Option(title, start)))
  sel.hidden = doc.chapters.length === 0
  $('#bookTitle').textContent = doc.title
  T.win = [-1, -1]
  loadPage(page ?? progress[doc.id] ?? 0)
  if (page == null) resumeCaret()
}

/** Put the caret back where you stopped in this page; the text before it shows as typed. */
function resumeCaret() {
  const at = caretAt[T.doc.id]
  if (!at || at.page !== T.page || at.pos <= T.pos) return
  const end = Math.min(at.pos, T.chars.length - 1)
  for (let k = 0; k < end; k++) T.marks[k] = mustType(k) ? 'ok' : 'skip'
  T.pos = end
  skipUntypeable()
  render()
}

function chapterAt(page) {
  let found = null
  for (const ch of T.doc.chapters) if (ch[1] <= page) found = ch
  return found
}

/**
 * Which pages are on screen. Scroll mode shows the whole chapter (in fixed slices of 40 pages
 * for very long ones, so turning a page never rebuilds the screen); page mode shows one page.
 */
function windowFor(page) {
  if (!scrollMode()) return [page, page]
  let start = 0, end = T.doc.pages.length
  for (const [, s] of T.doc.chapters) { if (s <= page) start = s; else { end = s; break } }
  if (end - start <= 80) return [start, end - 1]
  const a = Math.max(start, start + Math.floor((page - start) / 40) * 40 - 5)
  return [a, Math.min(end - 1, a + 50)]
}

function buildWindow([a, b]) {
  const doc = T.doc
  const nodes = []
  const ch = doc.chapters.find(c => c[1] === a)
  if (scrollMode() && ch) nodes.push(el('div', { className: 'chap' }, ch[0]))
  T.blocks = new Map()
  for (let k = a; k <= b; k++) {
    const block = el('div', { className: 'pg' }, cleanPage(doc.pages[k]))
    block.dataset.page = k
    T.blocks.set(k, block)
    nodes.push(block)
  }
  $('#text').replaceChildren(...nodes)
  T.win = [a, b]
}

function loadPage(i) {
  const doc = T.doc
  const prev = T.page
  T.page = Math.max(0, Math.min(i, doc.pages.length - 1))
  const win = windowFor(T.page)
  const rebuilt = win[0] !== T.win[0] || win[1] !== T.win[1]
  if (rebuilt) buildWindow(win)
  else if (prev !== T.page) T.blocks.get(prev)?.replaceChildren(cleanPage(doc.pages[prev])) // typed page back to plain text
  T.chars = [...cleanPage(doc.pages[T.page])]
  T.marks = T.chars.map(() => null)
  let s = 0
  T.sentenceOf = T.chars.map((ch, k) => {
    const here = s
    if (ch === '\n' || (/[.!?]/.test(ch) && /[ \n]/.test(T.chars[k + 1] ?? ''))) s++
    return here
  })
  T.spans = T.chars.map(ch => {
    const span = document.createElement('span')
    span.textContent = ch
    return span
  })
  T.blocks.get(T.page).replaceChildren(...T.spans)
  T.blocks.forEach((block, k) => { block.className = 'pg' + (k === T.page ? ' cur' : k < T.page ? ' read' : '') })
  Object.assign(T, { pos: 0, startedAt: 0, keys: 0, good: 0, done: false })
  skipUntypeable()

  progress[doc.id] = T.page
  store.set('tr.progress', progress)
  const ch = chapterAt(T.page)
  if (ch) $('#chapter').value = ch[1]
  $('#note').textContent = ch?.[2] ?? ''
  $('#stPage').innerHTML = `<span class="dot"></span>${esc(ch?.[0] ?? doc.title)} · 第 <b>${T.page + 1}</b> / ${doc.pages.length} 页 · <b>${Math.floor((T.page / doc.pages.length) * 100)}%</b>`
  showToday()
  $('#bar').style.width = `${((T.page + 1) / doc.pages.length) * 100}%`
  $('#result').replaceChildren()
  const text = $('#text')
  if (rebuilt) text.style.transition = 'none' // a new screen appears in place; turning a page scrolls smoothly
  render()
  if (rebuilt) { void text.offsetHeight; text.style.transition = '' }
}

/** Does the character at k need typing? Letters-only mode shows punctuation and digits but skips them. */
function mustType(k) {
  const ch = T.chars[k]
  if (!typeable(ch)) return false
  if (settings.punctuation !== 'skip' || /[A-Za-z\n]/.test(ch)) return true
  if (ch !== ' ') return false
  // "word - word": once the dash is skipped, the second space would be a double space; skip it too
  let j = k - 1
  while (j >= 0 && T.marks[j] === 'skip') j--
  return j >= 0 && !/[ \n]/.test(T.chars[j])
}

function skipUntypeable() {
  while (T.pos < T.chars.length && !mustType(T.pos)) { T.marks[T.pos] = 'skip'; T.pos++ }
}

function stats() {
  const mins = T.startedAt ? (Date.now() - T.startedAt) / 60000 : 0
  return {
    wpm: mins > 0.03 ? Math.round(T.good / 5 / mins) : 0,
    acc: T.keys ? Math.floor((T.good / T.keys) * 100) : 100, // floor: any error shows below 100
    secs: Math.round(mins * 60),
  }
}

function render() {
  const blind = settings.errorMode === 'blind' && !T.done
  const cur = T.sentenceOf[Math.min(T.pos, T.chars.length - 1)]
  T.spans.forEach((el, k) => {
    const ch = T.chars[k]
    let m = T.marks[k]
    if (blind && m === 'bad') m = 'ok'
    el.className = 'c' + (ch === '\n' ? ' nl' : ch === ' ' ? ' space' : '') + (m ? ' ' + m : '') + (T.sentenceOf[k] !== cur ? ' far' : '')
  })
  layout()
  showLive()
}

function layout() {
  const text = $('#text'), vp = $('#viewport'), caret = $('#caret')
  const lineH = parseFloat(getComputedStyle(text).lineHeight) || 40
  const target = T.spans[T.pos] ?? T.spans[T.spans.length - 1]
  if (!target) return
  const atEnd = T.pos >= T.spans.length
  const top = target.offsetTop, h = target.offsetHeight
  const left = target.offsetLeft + (atEnd ? target.offsetWidth : 0)
  const width = atEnd ? h * 0.5 : target.offsetWidth || h * 0.5

  let shift = 0
  if (scrollMode()) { // keep the typing line about 40% down the window, like reading a book
    vp.style.height = ''
    shift = top - vp.clientHeight * 0.38
  } else if (settings.lines > 0) {
    const row = Math.floor((top + 1) / lineH)
    const rows = Math.round(text.scrollHeight / lineH)
    const keep = settings.lines >= 5 ? 2 : 1
    shift = Math.max(0, Math.min(row - keep, rows - settings.lines)) * lineH
    vp.style.height = settings.lines * lineH + 'px'
  } else {
    vp.style.height = ''
  }
  text.style.transform = `translateY(${-shift}px)`

  const style = settings.caretStyle
  Object.assign(caret.style, {
    left: left + 'px',
    top: (style === 'underline' ? top + h - 2 : top) - shift + 'px',
    height: h + 'px',
    width: style === 'line' ? '' : width + 'px',
  })
  if (!scrollMode() && settings.lines === 0) target.scrollIntoView({ block: 'nearest' })
}

function showLive() {
  const live = $('#live')
  if (settings.liveStats === 'off' || !T.startedAt || T.done) { live.textContent = ''; return }
  const { wpm, acc } = stats()
  live.innerHTML = settings.liveStats === 'wpm' ? `${wpm}` : `${wpm}<small>wpm</small> &nbsp;${acc}<small>%</small>`
}
setInterval(() => { if (T.startedAt && !T.done) showLive() }, 1000)

let idleTimer = 0
function typed() {
  savePos()
  document.body.classList.remove('idle')
  if (settings.hideUi) document.body.classList.add('typing')
  clearTimeout(idleTimer)
  idleTimer = setTimeout(() => document.body.classList.add('idle'), 1000)
}
document.addEventListener('mousemove', () => document.body.classList.remove('typing'))

function type(key) {
  if (T.done) return
  if (!T.startedAt) T.startedAt = Date.now()
  const want = T.chars[T.pos]
  const ok = want === '\n' ? key === ' ' || key === '\n'
    : settings.ignoreCase ? key.toLowerCase() === want.toLowerCase() : key === want
  T.keys++
  typed()
  if (!ok && settings.errorMode === 'stop') {
    sfx('error')
    const el = T.spans[T.pos]
    el.classList.add('bad', 'shake')
    setTimeout(() => el.classList.remove('bad', 'shake'), 220)
    showLive()
    return
  }
  if (ok) T.good++
  T.marks[T.pos] = ok ? 'ok' : 'bad'
  sfx(ok ? 'key' : 'error')
  T.pos++
  skipUntypeable()
  if (T.pos >= T.chars.length) finish(); else render()
}

function back() {
  if (T.done || T.pos === 0) return
  let p = T.pos - 1
  while (p > 0 && T.marks[p] === 'skip') p--
  if (T.marks[p] === 'skip') return // only untypeable text before the caret
  T.pos = p
  T.marks[p] = null
}
function backWord() {
  back()
  while (T.pos > 0 && !/[ \n]/.test(T.chars[T.pos - 1]) && T.marks[T.pos - 1] !== 'skip') back()
}

function missedWords() {
  const words = new Set()
  let start = 0
  for (let k = 0; k <= T.chars.length; k++) {
    if (k === T.chars.length || /[ \n]/.test(T.chars[k])) {
      if (T.marks.slice(start, k).includes('bad')) words.add(T.chars.slice(start, k).join('').replace(/[^\w'-]/g, ''))
      start = k + 1
    }
  }
  return [...words].filter(Boolean)
}

function finish() {
  T.done = true
  const { wpm, acc, secs } = stats()
  const history = store.get('tr.history', [])
  store.set('tr.history', [...history, { at: Date.now(), doc: T.doc.id, page: T.page, wpm, acc, secs }].slice(-1000))
  showToday()
  const last = T.page === T.doc.pages.length - 1
  if (scrollMode() && !last) { nextPage(); return } // reading flows on; stats go to 今日 in the status bar
  if (settings.autoNext && !last) {
    nextPage()
    $('#result').innerHTML = `<span class="next">上一页 ${wpm} wpm · ${acc}%</span>`
    return
  }
  render()
  const missed = missedWords()
  const stat = (v, label) => `<div class="stat"><b>${v}</b><span>${label}</span></div>`
  $('#result').innerHTML = stat(wpm, 'wpm') + stat(acc + '%', '准确率') + stat(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, '用时') +
    (missed.length ? `<div class="missed">打错的词：<b>${missed.join(', ')}</b></div>` : '') +
    `<div class="next">${last ? '全书完成 🎉 <kbd>Enter</kbd> 从头再来' : '<kbd>Enter</kbd> 下一页'}</div>`
  document.body.classList.remove('typing')
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** Today's practice from the history: pages, minutes, average speed and accuracy. */
function showToday() {
  const midnight = new Date().setHours(0, 0, 0, 0)
  const today = store.get('tr.history', []).filter(h => h.at >= midnight)
  if (!today.length) { $('#stToday').textContent = '今天还没开始'; return }
  const avg = k => Math.round(today.reduce((s, h) => s + h[k], 0) / today.length)
  const mins = Math.round(today.reduce((s, h) => s + (h.secs ?? 0), 0) / 60)
  $('#stToday').innerHTML = `今日 <b>${today.length}</b> 页 · <b>${mins}</b> 分钟 · <b>${avg('wpm')}</b> wpm · <b>${avg('acc')}%</b>`
}

const nextPage = () => loadPage(T.page + 1 < T.doc.pages.length ? T.page + 1 : 0)

// ---------- sound (synthesized, no files) ----------

let audio = null
function sfx(kind) {
  const isError = kind === 'error'
  if (isError ? !settings.errorSound : settings.sound === 'off') return
  audio ??= new AudioContext()
  const t = audio.currentTime, out = audio.createGain()
  out.connect(audio.destination)
  if (isError) {
    const o = audio.createOscillator()
    o.type = 'triangle'; o.frequency.value = 170
    out.gain.setValueAtTime(0.25 * settings.volume, t)
    out.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
    o.connect(out); o.start(t); o.stop(t + 0.12)
    return
  }
  const len = { soft: 0.025, click: 0.012, typewriter: 0.04 }[settings.sound]
  const buf = audio.createBuffer(1, Math.ceil(audio.sampleRate * len), audio.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3
  const src = audio.createBufferSource(), f = audio.createBiquadFilter()
  src.buffer = buf
  f.type = settings.sound === 'soft' ? 'lowpass' : 'bandpass'
  f.frequency.value = { soft: 1200, click: 4200, typewriter: 1800 }[settings.sound] * (0.9 + Math.random() * 0.2)
  out.gain.value = { soft: 0.5, click: 0.35, typewriter: 0.8 }[settings.sound] * settings.volume
  src.connect(f).connect(out)
  src.start(t)
}

// ---------- keyboard ----------

const openOverlay = () => document.querySelector('.overlay.open')
function show(id) {
  document.querySelectorAll('.overlay').forEach(o => o.classList.toggle('open', o.id === id))
  if (id === 'settings') drawSettings()
  if (id === 'library') drawLibrary()
}
const closeOverlays = () => { document.querySelectorAll('.overlay').forEach(o => o.classList.remove('open')); render() }

// What a key press means as ASCII, even when a Chinese input method or a dead key gets in the way.
const FULLWIDTH = {
  '，': ',', '。': '.', '？': '?', '！': '!', '：': ':', '；': ';', '“': '"', '”': '"', '‘': "'", '’': "'",
  '（': '(', '）': ')', '【': '[', '】': ']', '「': '[', '」': ']', '《': '<', '》': '>', '、': '/', '·': '`',
  '～': '~', '￥': '$', '¥': '$', '…': '.', '—': '-', '－': '-', '＿': '_', '＝': '=', '＋': '+', '｜': '|',
  '＠': '@', '＃': '#', '％': '%', '＆': '&', '＊': '*', '｛': '{', '｝': '}',
}
const US_KEYS = {
  Minus: '-_', Equal: '=+', BracketLeft: '[{', BracketRight: ']}', Backslash: '\\|', Semicolon: ';:', Quote: `'"`,
  Backquote: '`~', Comma: ',<', Period: '.>', Slash: '/?', Space: '  ', Digit1: '1!', Digit2: '2@', Digit3: '3#',
  Digit4: '4$', Digit5: '5%', Digit6: '6^', Digit7: '7&', Digit8: '8*', Digit9: '9(', Digit0: '0)',
}
function keyChar(e) {
  if (e.key.length === 1 && e.key >= ' ' && e.key <= '~') return e.key
  if (FULLWIDTH[e.key]) return FULLWIDTH[e.key]
  const letter = /^Key([A-Z])$/.exec(e.code)
  if (letter) return e.shiftKey !== e.getModifierState('CapsLock') ? letter[1] : letter[1].toLowerCase()
  return US_KEYS[e.code]?.[e.shiftKey ? 1 : 0] ?? null
}
// Named keys by physical position too: an input method may report Enter as "Process".
const keyName = e => (/^(Process|Unidentified|Dead)$/.test(e.key) && /^(Enter|Backspace|Tab|Escape)$/.test(e.code) ? e.code : e.key)

document.addEventListener('keydown', e => {
  const key = keyName(e)
  // AltGr (Windows/Linux, European layouts) arrives as Ctrl+Alt: it types symbols, it's not a shortcut
  const altGr = e.getModifierState?.('AltGraph') ?? false
  const ctrl = e.ctrlKey && !altGr
  if (ctrl && key === 'l') { e.preventDefault(); show('library'); return }
  if (ctrl && key === ',') { e.preventDefault(); show('settings'); return }
  if (ctrl && key === 'k') { e.preventDefault(); lookupAtCaret(); return }
  if (document.querySelector('dialog[open]')) return
  if (openOverlay()) { if (key === 'Escape' && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) closeOverlays(); return }
  if (e.target.tagName === 'SELECT' && !/^Arrow/.test(key)) e.target.blur() // typing goes to the text, not the chapter list
  else if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
  if (e.metaKey || !T.doc) return
  if (key === 'Backspace') { // delete a word: ⌥⌫ on a Mac, Ctrl+Backspace elsewhere
    e.preventDefault()
    if (settings.backspace) { (PLATFORM.mac ? e.altKey : ctrl) ? backWord() : back(); typed(); render() }
    return
  }
  if (ctrl) return
  if (key === 'Tab') { e.preventDefault(); e.shiftKey ? loadPage(T.page - 1) : nextPage(); return }
  if (key === 'Escape') { loadPage(T.page); return }
  if (T.done) { if (key === 'Enter' || keyChar(e) === ' ') { e.preventDefault(); nextPage() } return }
  if (key === 'Enter') { if (T.chars[T.pos] === '\n') { e.preventDefault(); type('\n') } return }
  if (e.altKey && !altGr) return // ⌥ + key makes special characters on a Mac
  const ch = keyChar(e)
  $('#ime').style.display = ch ? 'none' : e.isComposing || e.key === 'Process' ? 'block' : 'none'
  if (!ch) return
  e.preventDefault()
  type(ch)
})

// ---------- library ----------

function card(meta, pages, { removable = false } = {}) {
  const done = Math.min(100, Math.round(((progress[meta.id] ?? 0) / Math.max(1, pages)) * 100))
  const b = el('button', { className: 'card' + (T.doc?.id === meta.id ? ' current' : ''), onclick: () => { closeOverlays(); openDoc(meta.id) } },
    el('span', { className: 't' }, meta.title),
    el('span', { className: 'a' }, meta.author ?? ''),
    el('span', { className: 'm' }, el('span', {}, `${pages} 页`), el('span', {}, done ? `已读 ${done}%` : '未开始')),
    el('span', { className: 'p' }, el('i', { style: `width:${done}%` })))
  if (removable) {
    b.append(el('span', { className: 'del', title: '删除', onclick: async e => {
      e.stopPropagation()
      if (!(await ask(`删除「${meta.title}」？`, { ok: '删除', danger: true }))) return
      custom = custom.filter(c => c.id !== meta.id)
      store.set('tr.custom', custom)
      docCache.delete(meta.id)
      drawLibrary()
    } }, '×'))
  }
  if (meta.license) b.title = `${meta.license} · ${meta.source}`
  return b
}

function drawLibrary() {
  const practice = [card({ id: 'practice', title: '专项练习：中式英文', author: '6 篇 · 为你的错题写的' }, practiceDoc().pages.length)]
  const words = wordsDoc()
  if (words.pages.length) practice.push(card({ id: 'words', title: words.title, author: words.author }, words.pages.length))
  const groups = [['专项练习', practice]]
  for (const book of window.LIBRARY ?? []) {
    let g = groups.find(x => x[0] === book.category)
    if (!g) groups.push(g = [book.category, []])
    g[1].push(card(book, book.pages))
  }
  if (custom.length) groups.push(['我的文本', custom.map(c => card({ ...c, author: '我的文本' }, customDoc(c).pages.length, { removable: true }))])
  $('#libBody').replaceChildren(...groups.flatMap(([name, cards]) => [
    el('h3', {}, name, el('span', { style: 'margin-left:12px;letter-spacing:0;opacity:.8' }, CATEGORY_NOTES[name] ?? '')),
    el('div', { className: 'cards' }, ...cards),
  ]))
}

function addCustom(title, text, id = 'c' + Date.now()) {
  custom = [...custom.filter(c => c.id !== id), { id, title, text }]
  store.set('tr.custom', custom)
  docCache.delete(id)
  closeOverlays()
  openDoc(id, 0)
}

$('#btnLibrary').onclick = () => show('library')
$('#btnSettings').onclick = () => show('settings')
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = closeOverlays })
$('#chapter').onchange = e => { loadPage(Number(e.target.value)); e.target.blur() }
$('#btnPaste').onclick = () => { $('#pasteTitle').value = ''; $('#pasteText').value = ''; $('#dlgPaste').showModal() }
$('#dlgPaste').addEventListener('close', () => {
  const text = $('#pasteText').value.trim()
  if ($('#dlgPaste').returnValue === 'ok' && text) addCustom($('#pasteTitle').value.trim() || text.slice(0, 30), text)
})
$('#btnFile').onclick = () => $('#fileText').click()
$('#fileText').onchange = async e => {
  const f = e.target.files[0]
  e.target.value = ''
  if (f) addCustom(f.name.replace(/\.\w+$/, ''), await f.text())
}
$('#btnNotebook').onclick = () => $('#fileNotebook').click()
$('#fileNotebook').onchange = async e => {
  const f = e.target.files[0]
  e.target.value = ''
  if (!f) return
  let items = null
  try { items = JSON.parse(await f.text()).notebook } catch { /* not JSON */ }
  if (!Array.isArray(items)) { tell('这不是 english-coach 的错题本文件（缺少 notebook 字段）'); return }
  const sentences = [...new Set(items.filter(i => !i.done && i.right).map(i => i.right.trim()))]
  if (!sentences.length) { tell('错题本里没有待复习的句子'); return }
  addCustom(`我的错题本（${sentences.length} 句）`, sentences.join('\n\n'), 'notebook')
}

// ---------- start ----------

applySettings()
document.body.classList.toggle('app', PLATFORM.app)
$('#btnLibrary kbd').textContent = keyLabel('L')
$('#btnSettings kbd').textContent = keyLabel(',')
$('#kbdWord').textContent = PLATFORM.mac ? '⌥⌫' : 'Ctrl+⌫'
$('#kbdLookup').textContent = keyLabel('K')
let lastMode = settings.readMode, lastPunct = settings.punctuation
settingsListeners.push(() => {
  if (!T.doc) return
  if (settings.readMode !== lastMode) { lastMode = settings.readMode; T.win = [-1, -1]; loadPage(T.page) }
  else if (settings.punctuation !== lastPunct) { lastPunct = settings.punctuation; loadPage(T.page) } // restart the page
  else render()
})
// clicks on the text: single click looks a word up, double click jumps to that paragraph (lookup.js)
window.addEventListener('resize', () => T.doc && render())
openDoc(store.get('tr.last', 'practice'))

// Self-check: open index.html#test, see the console.
if (location.hash === '#test') {
  const eq = (a, b) => console.assert(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a), JSON.stringify(b))
  eq(normalize('“Café” — it’s…'), '"Cafe" - it\'s...')
  eq(toParagraphs('# Title\n\nline one\nline two\n\n```\ncode\n```\n\n- item'), ['Title', 'line one line two', 'item'])
  eq(mergeShort(['a'.repeat(10), 'b'.repeat(10), 'c'.repeat(300)], 280).length, 1)
  eq([typeable('a'), typeable('\n'), typeable('中'), typeable('£')], [true, true, false, false])
  eq(cleanPage('  one   two \n\n three '), 'one two\nthree')
  const k = (key, code, shiftKey = false) => keyChar({ key, code, shiftKey, getModifierState: () => false })
  eq([k('?', 'Slash', true), k('，', 'Comma'), k('Process', 'Slash', true), k('Dead', 'Quote'), k('Dead', 'Quote', true), k('Process', 'KeyA', true)],
     ['?', ',', '?', "'", '"', 'A'])
  console.log('self-check done')
}
