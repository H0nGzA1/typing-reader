// The library: 我的书架 (your books, grouped by reading status) and 发现新书 (the curated
// Gutenberg catalog in catalog.js; adding a book downloads it through the desktop app).
// Loaded after app.js; uses its getDoc/openDoc/progress/caretAt/custom and el() from settings.js.

// ---------- state ----------

let shelf = store.get('tr.shelf', { hidden: [], added: [] }) // hidden built-ins; books you downloaded
let doneBooks = store.get('tr.done', [])                        // books typed through to the end
let libTab = 'shelf'
const saveShelf = next => { shelf = next; store.set('tr.shelf', shelf) }
const invoke = (cmd, args) => window.__TAURI__.core.invoke(cmd, args)

function markDone(id) {
  if (!doneBooks.includes(id)) { doneBooks = [...doneBooks, id]; store.set('tr.done', doneBooks) }
}

const CATEGORY_NOTES = {
  '专项练习': '针对中式英文写的短文，和你查过的生词',
  '在读': '', '未开始': '', '读完': '',
}
const CATEGORY_ZH = {
  'Novels': '长篇小说', 'British Literature': '英国文学', 'American Literature': '美国文学',
  'Classics of Literature': '经典文学', 'Romance': '爱情', 'Science-Fiction & Fantasy': '科幻与奇幻',
  'Crime, Thrillers and Mystery': '推理与惊悚', 'Adventure': '冒险', 'Short Stories': '短篇小说',
  'Children & Young Adult Reading': '儿童与青少年', 'Plays/Films/Dramas': '戏剧', 'Poetry': '诗歌',
  'Philosophy & Ethics': '哲学与伦理', 'History - General': '历史', 'Biographies': '传记', 'Humour': '幽默',
  'Essays, Letters & Speeches': '散文书信', 'Psychiatry/Psychology': '心理学', 'Religion/Spirituality': '宗教',
  'Science - General': '科学', 'Politics': '政治', 'Travel Writing': '游记', 'Mythology, Legends & Folklore': '神话传说',
  'French Literature': '法国文学', 'Russian Literature': '俄国文学', 'German Literature': '德国文学',
  'Literature - Other': '其他文学', 'Health & Medicine': '健康医学', 'Nature/Gardening/Animals': '自然与动物',
  'Business/Management': '商业管理', 'Sociology': '社会学', 'Law & Criminology': '法律',
  'Journalism/Media/Writing': '写作与媒体', 'Economics': '经济', 'Teaching & Education': '教育',
  'Language & Communication': '语言', 'Art': '艺术', 'Music': '音乐', 'Cooking & Drinking': '饮食',
  'Women\'s Studies': '女性研究', 'Environmental Issues': '环境', 'Classics of Antiquity': '古典',
  'Historical Novels': '历史小说', 'History - American': '美国史', 'History - Modern (1750+)': '近现代史',
  'History - Other': '其他历史', 'History - Ancient': '古代史', 'History - Early Modern (c. 1450-1750)': '近代早期史',
  'History - Warfare': '战争史', 'History - Religious': '宗教史', 'History - British': '英国史',
  'History - European': '欧洲史', 'History - Medieval/Middle Ages': '中世纪史', 'History - Royalty': '王室史',
  'History - Schools & Universities': '教育史', 'Science - Biology': '生物', 'Science - Physics': '物理',
  'Science - Chemistry/Biochemistry': '化学', 'Science - Earth/Agricultural/Farming': '地球与农业',
  'Mathematics': '数学', 'Engineering & Technology': '工程技术', 'Archaeology & Anthropology': '考古与人类学',
  'Architecture': '建筑', 'Sexuality & Erotica': '性与情色', 'Gender & Sexuality Studies': '性别研究',
  'How To ...': '实用指南', 'Reports & Conference Proceedings': '报告与会议', 'Parenthood & Family Relations': '家庭育儿',
  'Drugs/Alcohol/Pharmacology': '药物与酒精', 'Sports/Hobbies': '运动爱好', 'Nutrition': '营养',
  'Journals': '日记期刊', 'Old Age & the Elderly': '老年', 'Fashion': '时尚',
  'Research Methods/Statistics/Information Sys': '研究方法与统计',
}
const zhCategory = c => CATEGORY_ZH[c] ?? c

// ---------- downloaded books ----------

/** A downloaded book as a document; if its file is gone (new computer), download it again. */
async function loadDownloaded(id) {
  const meta = shelf.added.find(b => b.id === id)
  if (!meta || !PLATFORM.app) throw new Error('not available')
  let data
  try { data = JSON.parse(await invoke('load_book', { id })) } catch { data = await fetchBook(meta.gid) }
  return { id, title: meta.title, author: meta.author, pages: data.paras, chapters: data.chapters }
}

async function fetchBook(gid) {
  const book = parseGutenberg(await invoke('download_book', { id: gid }))
  const data = { chapters: book.chapters, paras: book.paras }
  await invoke('save_book', { id: `pg${gid}`, data: JSON.stringify(data) })
  return { ...data, title: book.title, author: book.author }
}

const downloading = new Map() // gid -> 'busy' | error text

async function addBook(gid, meta) {
  if (downloading.get(gid) === 'busy') return
  downloading.set(gid, 'busy')
  drawLibrary()
  try {
    const book = await fetchBook(gid)
    const entry = { id: `pg${gid}`, gid, title: meta?.title ?? book.title, author: meta?.author ?? book.author, pages: book.paras.length }
    saveShelf({ ...shelf, added: [...shelf.added.filter(b => b.gid !== gid), entry] })
    docCache.delete(entry.id)
    downloading.delete(gid)
  } catch (err) {
    downloading.set(gid, String(err))
  }
  drawLibrary()
}

/** Gutenberg ids of the built-in books, so the catalog shows them as already on the shelf. */
const builtinGids = () => new Map((window.LIBRARY ?? [])
  .map(b => [Number(String(b.source).match(/gutenberg\.org\/ebooks\/(\d+)/)?.[1]), b.id]).filter(([g]) => g))

// ---------- 我的书架 ----------

function shelfItems() {
  const items = [{ id: 'practice', title: '专项练习：中式英文', author: '6 篇 · 为你的错题写的', pages: practiceDoc().pages.length, fixed: true }]
  const words = wordsDoc()
  if (words.pages.length) items.push({ id: 'words', title: words.title, author: words.author, pages: words.pages.length, fixed: true })
  for (const b of window.LIBRARY ?? []) if (!shelf.hidden.includes(b.id)) items.push({ ...b, kind: 'builtin' })
  for (const b of shelf.added) items.push({ ...b, kind: 'added', license: '美国公版 · Project Gutenberg', source: `gutenberg.org/ebooks/${b.gid}` })
  for (const c of custom) items.push({ id: c.id, title: c.title, author: '我的文本', pages: customDoc(c).pages.length, kind: 'custom' })
  return items
}

function statusOf(item) {
  if (doneBooks.includes(item.id)) return '读完'
  return (progress[item.id] ?? 0) > 0 || (caretAt[item.id]?.pos ?? 0) > 0 ? '在读' : '未开始'
}

function card(item) {
  const done = doneBooks.includes(item.id) ? 100 : Math.min(99, Math.round(((progress[item.id] ?? 0) / Math.max(1, item.pages)) * 100))
  const b = el('button', { className: 'card' + (T.doc?.id === item.id ? ' current' : ''), onclick: () => { closeOverlays(); openDoc(item.id) } },
    el('span', { className: 't' }, item.title),
    el('span', { className: 'a' }, item.author ?? ''),
    el('span', { className: 'm' }, el('span', {}, `${item.pages} 页`), el('span', {}, done ? `已读 ${done}%` : statusOf(item) === '在读' ? '刚开始' : '未开始')),
    el('span', { className: 'p' }, el('i', { style: `width:${done}%` })))
  if (!item.fixed) b.append(el('span', { className: 'del', title: item.kind === 'builtin' ? '移出书架' : '删除', onclick: e => { e.stopPropagation(); removeItem(item) } }, '×'))
  if (item.license) b.title = `${item.license} · ${item.source}`
  return b
}

async function removeItem(item) {
  if (item.kind === 'builtin') {
    saveShelf({ ...shelf, hidden: [...shelf.hidden, item.id] }) // can be put back from the bottom of the shelf
  } else {
    if (!(await ask(`删除「${item.title}」？阅读进度会保留，重新加入书架就能接着读。`, { ok: '删除', danger: true }))) return
    if (item.kind === 'custom') { custom = custom.filter(c => c.id !== item.id); store.set('tr.custom', custom) }
    if (item.kind === 'added') {
      await invoke('delete_book', { id: item.id }).catch(() => {})
      saveShelf({ ...shelf, added: shelf.added.filter(b => b.id !== item.id) })
    }
  }
  docCache.delete(item.id)
  drawLibrary()
}

function drawShelf() {
  const items = shelfItems()
  const fixed = items.filter(i => i.fixed)
  const groups = [['专项练习', fixed]]
  for (const status of ['在读', '未开始', '读完']) {
    const list = items.filter(i => !i.fixed && statusOf(i) === status)
    if (list.length) groups.push([status, list])
  }
  const hidden = (window.LIBRARY ?? []).filter(b => shelf.hidden.includes(b.id))
  return [
    ...groups.flatMap(([name, list]) => [
      el('h3', {}, name, el('span', { className: 'gnote' }, CATEGORY_NOTES[name] || `${list.length} 本`)),
      el('div', { className: 'cards' }, ...list.map(card)),
    ]),
    hidden.length ? el('p', { className: 'muted restore' }, `已移出书架 ${hidden.length} 本：`,
      ...hidden.map(b => el('button', { className: 'linkish', onclick: () => { saveShelf({ ...shelf, hidden: shelf.hidden.filter(h => h !== b.id) }); drawLibrary() } }, `${b.title} ↩`))) : null,
  ]
}

// ---------- 发现新书 ----------

const find = { q: '', cat: -1, limit: 60, lastId: 0 } // lastId: the book added by number, for its status line

function catalogMatches() {
  const { books = [] } = window.CATALOG ?? {}
  const q = find.q.trim().toLowerCase()
  return books.filter(b => (find.cat < 0 || b[4].includes(find.cat)) && (!q || b[1].toLowerCase().includes(q) || b[2].toLowerCase().includes(q)))
}

function topCategories(n) {
  const { books = [], shelves = [] } = window.CATALOG ?? {}
  const count = new Map()
  for (const b of books) for (const c of b[4]) count.set(c, (count.get(c) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, n).map(([i]) => [i, shelves[i]])
}

function bookRow(b, owned) {
  const [gid, title, author, death, , downloads] = b
  const usOnly = death && death > new Date().getFullYear() - 70
  const state = downloading.get(gid) // 'busy' or an error message; being on the shelf is `owned`
  const action = owned.has(gid) ? el('span', { className: 'muted' }, '已在书架 ✓')
    : state === 'busy' ? el('span', { className: 'muted' }, '下载中…')
    : el('button', { className: 'pill primary', disabled: !PLATFORM.app, title: PLATFORM.app ? '' : '下载新书需要桌面 App',
        onclick: () => addBook(gid, { title, author }) }, state ? '重试' : '加入书架')
  return el('div', { className: 'card book' },
    el('span', { className: 't' }, title),
    el('span', { className: 'a' }, author || '佚名'),
    el('span', { className: 'm' }, el('span', {}, `${(downloads / 1e4).toFixed(1)} 万次下载`), usOnly ? el('span', { className: 'badge', title: `作者 ${death} 年去世，不满 70 年：在美国是公版，其他国家可能仍有版权` }, '仅在美国是公版') : null),
    state && state !== 'busy' ? el('span', { className: 'err small' }, state) : null,
    el('span', { className: 'act' }, action))
}

function drawDiscover() {
  const owned = new Map([...builtinGids(), ...shelf.added.map(b => [b.gid, b.id])])
  const matches = catalogMatches()
  const search = el('input', { className: 'textin', placeholder: '搜书名或作者，如 Austen、Holmes', value: find.q,
    oninput: e => { find.q = e.target.value; find.limit = 60; redrawResults() } })
  const idInput = el('input', { className: 'textin', placeholder: 'Gutenberg 编号或链接，如 1342' })
  const results = el('div', { className: 'cards' })
  const more = el('div')
  function redrawResults() {
    const list = catalogMatches()
    results.replaceChildren(...list.slice(0, find.limit).map(b => bookRow(b, owned)))
    more.replaceChildren(list.length > find.limit
      ? el('button', { className: 'pill', onclick: () => { find.limit += 60; redrawResults() } }, `显示更多（还有 ${list.length - find.limit} 本）`)
      : el('span', { className: 'muted' }, list.length ? `共 ${list.length} 本` : '没有找到，试试按编号添加'))
  }
  redrawResults()
  return [
    PLATFORM.app ? null : el('p', { className: 'notice' }, '浏览器版只能浏览目录；下载新书请使用桌面 App。'),
    el('div', { className: 'find' }, search,
      el('div', { className: 'byid' }, idInput, el('button', { className: 'pill', disabled: !PLATFORM.app, onclick: () => {
        const gid = Number(idInput.value.match(/(\d+)/)?.[1])
        if (gid) { find.lastId = gid; addBook(gid) }
      } }, '按编号添加'))),
    find.lastId ? el('p', { className: 'small ' + (downloading.has(find.lastId) && downloading.get(find.lastId) !== 'busy' ? 'err' : 'muted') },
      owned.has(find.lastId) ? `#${find.lastId} 已加入书架 ✓`
        : downloading.get(find.lastId) === 'busy' ? `#${find.lastId} 下载中…` : downloading.get(find.lastId) ?? '') : null,
    el('div', { className: 'choices cats' },
      el('button', { className: find.cat < 0 ? 'on' : '', onclick: () => { find.cat = -1; find.limit = 60; drawLibrary() } }, '全部'),
      ...topCategories(18).map(([i, name]) => el('button', { className: find.cat === i ? 'on' : '', onclick: () => { find.cat = i; find.limit = 60; drawLibrary() } }, zhCategory(name)))),
    matches.length || find.q ? results : el('p', { className: 'muted' }, '目录没有构建：运行 python3 -I tools/build_catalog.py'),
    more,
    el('p', { className: 'muted small' }, '目录是 Project Gutenberg 上下载最多的英文书。作者去世不满 70 年的书标了「仅在美国是公版」，其他国家可能仍有版权，请按你所在地的法律判断。'),
  ]
}

// ---------- the library overlay ----------

function drawLibrary() {
  document.querySelectorAll('#library [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === libTab))
  document.querySelectorAll('#library .shelf-only').forEach(b => { b.hidden = libTab !== 'shelf' })
  const keepFocus = document.activeElement?.classList.contains('textin') && libTab === 'find'
  $('#libBody').replaceChildren(...(libTab === 'shelf' ? drawShelf() : drawDiscover()).filter(Boolean))
  if (keepFocus) $('#libBody .find .textin')?.focus()
}
document.querySelectorAll('#library [data-tab]').forEach(b => { b.onclick = () => { libTab = b.dataset.tab; drawLibrary() } })
