// Word lookup: the offline dictionary (dict/*.js, from ECDICT), the popup, AI explanations in
// context (desktop app only, through the Rust side), and the vocabulary notebook (生词本).
// Loaded after app.js; uses its T, cleanPage, getDoc, docCache and el() from settings.js.

// ---------- offline dictionary, loaded one letter at a time ----------

const dictChunks = new Map()
const dictWaiting = new Map()
window.registerDict = (letter, data) => { dictChunks.set(letter, data); dictWaiting.get(letter)?.(data) }

function loadDict(letter) {
  if (!/^[a-z]$/.test(letter)) return Promise.resolve(null)
  if (dictChunks.has(letter)) return Promise.resolve(dictChunks.get(letter))
  return new Promise(resolve => {
    dictWaiting.set(letter, resolve)
    const s = document.createElement('script')
    s.src = `dict/${letter}.js`
    s.onerror = () => resolve(null) // dictionary not built: lookups say so
    document.head.append(s)
  })
}

/** Dictionary entry for a word as it appears in text; inflected forms resolve to their headword. */
async function lookupWord(raw) {
  const w = raw.toLowerCase().replace(/^'+|'+$/g, '').replace(/'s$/, '')
  const chunk = await loadDict(w[0])
  if (!chunk) return { word: raw, w, noDict: true }
  const own = chunk.words[w]
  const base = chunk.forms[w]
  const baseEntry = base ? (await loadDict(base[0]))?.words[base] : null
  const [entry, lemma, note] = own
    ? [own, w, base ? `也是 ${base} 的变形` : '']
    : baseEntry ? [baseEntry, base, `${w} → ${base}`] : [null, w, '']
  if (!entry) return { word: raw, w, missing: true }
  const [phonetic, zh, en, tags, collins] = entry
  return { word: raw, w, lemma, note, phonetic, zh, en, tags, collins }
}

// ---------- finding the word and its sentence in the text ----------

const isWordChar = ch => /[A-Za-z']/.test(ch ?? '')

/** The word at `offset` in `text`, with the sentence around it. */
function wordIn(text, offset) {
  let a = offset, b = offset
  if (!isWordChar(text[a]) && isWordChar(text[a - 1])) a = b = offset - 1 // just after a word
  if (!isWordChar(text[a])) return null
  while (a > 0 && isWordChar(text[a - 1])) a--
  while (b < text.length && isWordChar(text[b])) b++
  let s = a, e = b
  while (s > 0 && !/[.!?\n]/.test(text[s - 1])) s--
  while (e < text.length && !/[.!?\n]/.test(text[e])) e++
  if (e < text.length && text[e] !== '\n') e++
  const word = text.slice(a, b).replace(/^'+|'+$/g, '')
  return word.length > 1 || /^[aI]$/i.test(word) ? { word, start: a, end: b, sentence: text.slice(s, e).trim() } : null
}

/** Word under a mouse click: which page block, which character. */
function wordAtPoint(x, y) {
  const pos = document.caretPositionFromPoint?.(x, y)
  const range = pos ? null : document.caretRangeFromPoint?.(x, y)
  const node = pos?.offsetNode ?? range?.startContainer
  let offset = pos?.offset ?? range?.startOffset ?? 0
  const block = node?.parentElement?.closest('.pg')
  if (!block) return null
  const page = Number(block.dataset.page)
  if (page === T.page) { // the page being typed: one span per character
    const span = node.parentElement
    const i = T.spans.indexOf(span)
    if (i < 0) return null
    offset = i
  }
  const text = page === T.page ? T.chars.join('') : block.textContent
  const found = wordIn(text, offset)
  return found && { ...found, page, block, paragraph: text }
}

/** Screen rectangle of characters [start, end) of a page block, for placing the popup. */
function rectOf({ page, block, start, end }) {
  if (page === T.page) {
    const first = T.spans[start].getBoundingClientRect(), last = T.spans[end - 1].getBoundingClientRect()
    return { left: first.left, right: last.right, top: first.top, bottom: Math.max(first.bottom, last.bottom) }
  }
  const r = document.createRange()
  r.setStart(block.firstChild, start)
  r.setEnd(block.firstChild, end)
  return r.getBoundingClientRect()
}

// ---------- the popup ----------

let popup = null
const closeLookup = () => { popup?.remove(); popup = null }

async function showLookup(hit) {
  closeLookup()
  const info = await lookupWord(hit.word)
  const lang = settings.lookupLang
  const body = info.noDict ? el('p', { className: 'muted' }, '词典还没有构建：运行 python3 -I tools/build_dict.py')
    : info.missing ? el('p', { className: 'muted' }, '词典里没有这个词，可以用下面的 AI 解释。')
    : el('div', { className: 'defs' }, ...(lang === 'en' ? info.en || info.zh : info.zh).split('\n').map(l => el('div', {}, l)))
  const ai = el('div', { className: 'ai' })
  const btn = el('button', { className: 'pill', onclick: () => runAI(hit, info, ai, btn) }, '✦ 结合上下文解释')
  popup = el('div', { className: 'lookup', onmousedown: e => e.stopPropagation() },
    el('div', { className: 'head' },
      el('b', {}, info.lemma ?? info.w),
      info.phonetic && el('span', { className: 'ph' }, `/${info.phonetic}/`),
      info.collins ? el('span', { className: 'stars', title: '柯林斯词频星级' }, '★'.repeat(info.collins)) : null,
      el('button', { className: 'x', onclick: closeLookup, title: '关闭 (Esc)' }, '×')),
    info.note && el('div', { className: 'note' }, info.note),
    info.tags && el('div', { className: 'tags' }, info.tags),
    body, btn, ai)
  document.body.append(popup)
  place(popup, rectOf(hit))
  if (!info.noDict && !info.missing) saveWord(info, hit.sentence)
}

function place(box, r) {
  const w = box.offsetWidth, h = box.offsetHeight
  const left = Math.min(Math.max(12, r.left), innerWidth - w - 12)
  const below = r.bottom + 10
  box.style.left = left + 'px'
  box.style.top = (below + h < innerHeight - 50 ? below : Math.max(12, r.top - h - 10)) + 'px'
}

/** ⌘K / Ctrl+K: look up the word at (or just before) the caret. */
function lookupAtCaret() {
  if (!T.doc) return
  const text = T.chars.join('')
  const found = wordIn(text, Math.min(T.pos, text.length - 1)) ?? wordIn(text, Math.max(0, T.pos - 1))
  if (found) showLookup({ ...found, page: T.page, block: T.blocks.get(T.page), paragraph: text })
}

$('#text').addEventListener('click', e => {
  const hit = wordAtPoint(e.clientX, e.clientY)
  if (hit) showLookup(hit); else closeLookup()
})
$('#text').addEventListener('dblclick', e => { // double-click: continue typing from that paragraph
  closeLookup()
  const page = e.target.closest('.pg')?.dataset.page
  if (page != null && Number(page) !== T.page) loadPage(Number(page))
})
document.addEventListener('mousedown', e => { if (popup && !popup.contains(e.target) && !e.target.closest('#text')) closeLookup() })

// ---------- AI explanation in context (desktop app; the Rust side holds the key and calls the API) ----------

function aiPrompt(lang) {
  const labels = lang === 'en'
    ? ['Meaning: what the word means in this sentence, one short line',
       'Paraphrase: the whole sentence in plain, simple English',
       'Note: one line on a phrase, clause, inversion or idiom that makes the sentence hard; leave this line out if there is none']
    : ['释义：这个词在这句话里的意思，一句话',
       '翻译：整句的自然中文翻译',
       '难点：如果有固定搭配、从句、倒装或习语让句子难懂，用一句话点出；没有就不要写这一行']
  return `You help a Chinese software developer read English books. You get a paragraph, one sentence from it and one word in that sentence.
Reply ${lang === 'en' ? 'in simple English' : '用简体中文'} with exactly these lines, ${lang === 'en' ? 'under 80 words' : '总共不超过 150 个汉字'}:
${labels.join('\n')}
No markdown, no extra text.`
}

async function runAI(hit, info, out, btn) {
  if (!PLATFORM.app) { out.textContent = 'AI 解释只在桌面 App 里可用（API key 由 App 保存，浏览器版不保存）。'; return }
  const p = aiPreset()
  const cacheKey = [p.id, aiModel(), hit.word.toLowerCase(), hit.sentence].join('|')
  const cache = store.get('tr.aicache', {})
  if (cache[cacheKey]) { showText(cache[cacheKey]); return }
  btn.disabled = true
  out.textContent = '思考中…'
  try {
    const text = await window.__TAURI__.core.invoke('ai_explain', {
      format: p.format, baseUrl: aiBaseUrl(), model: aiModel(), keyId: p.id,
      system: aiPrompt(settings.lookupLang),
      user: `Paragraph: ${hit.paragraph.replace(/\n/g, ' ')}\nSentence: ${hit.sentence}\nWord: ${hit.word}`,
    })
    const keys = Object.keys(cache)
    store.set('tr.aicache', Object.fromEntries([...keys.slice(-499).map(k => [k, cache[k]]), [cacheKey, text]]))
    showText(text)
    if (!info.missing && !info.noDict) saveWord(info, hit.sentence, text)
  } catch (err) {
    out.textContent = String(err)
    out.classList.add('err')
  } finally {
    btn.disabled = false
  }
  function showText(text) {
    out.classList.remove('err')
    out.replaceChildren(...text.trim().split('\n').filter(Boolean).map(l => el('div', {}, l)))
    btn.remove()
    place(popup, rectOf(hit))
  }
}

// ---------- vocabulary notebook (生词本) ----------

/** Remember a looked-up word with the sentence it came from; the newest first, one per word + sentence. */
function saveWord(info, sentence, ai) {
  const zh = info.zh.split('\n')[0]
  const words = store.get('tr.words', [])
  const old = words.find(x => x.w === info.lemma && x.s === sentence)
  const entry = { w: info.lemma, zh, s: sentence, from: T.doc?.title ?? '', at: Date.now(), ...(ai || old?.ai ? { ai: ai ?? old.ai } : {}) }
  store.set('tr.words', [entry, ...words.filter(x => x !== old)].slice(0, 2000))
  docCache.delete('words')
}

/** The notebook as a document: each sentence is a page, each word a chapter. */
function wordsDoc() {
  const words = store.get('tr.words', [])
  return {
    id: 'words', title: '我的生词本', author: `${words.length} 个生词，在原句里复习`,
    pages: words.map(x => x.s),
    chapters: words.map((x, i) => [`${x.w} · ${x.zh.slice(0, 24)}`, i, `生词：${x.w}  ${x.zh}`]),
  }
}

// typing closes the popup; Esc closes it first
document.addEventListener('keydown', e => {
  if (!popup) return
  if (e.key === 'Escape') { e.stopImmediatePropagation(); closeLookup() } else if (!e.metaKey && !e.ctrlKey && e.key.length === 1) closeLookup()
}, true)
