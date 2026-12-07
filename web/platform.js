// Platform glue: where we run, in-page dialogs, installed-font detection, data export/import,
// and the one call into the native shell (Tauri). Loaded before settings.js and app.js.

const PLATFORM = {
  mac: /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent),
  app: Boolean(window.__TAURI__), // inside the Typing Reader desktop app
}
/** Shortcut label: ⌘L in the Mac app (native menu), ⌃L in a Mac browser, Ctrl+L elsewhere. */
const keyLabel = k => (PLATFORM.mac ? (PLATFORM.app ? '⌘' : '⌃') + k : `Ctrl+${k}`)

// ---------- dialogs (same look on every platform; no native alert/confirm) ----------

/** Resolves true when the person presses OK. */
function ask(message, { ok = '确定', cancel = '取消', danger = false } = {}) {
  return new Promise(resolve => {
    const d = el('dialog', { className: 'ask' },
      el('p', {}, message),
      el('menu', {},
        cancel && el('button', { className: 'pill', onclick: () => d.close('') }, cancel),
        el('button', { className: 'pill ' + (danger ? 'danger' : 'primary'), onclick: () => d.close('ok') }, ok)))
    d.addEventListener('close', () => { d.remove(); resolve(d.returnValue === 'ok') })
    document.body.append(d)
    d.showModal()
  })
}
const tell = message => ask(message, { ok: '好', cancel: null })

// ---------- fonts ----------

const fontCanvas = document.createElement('canvas').getContext('2d')

/** True when `family` is installed: text drawn in it measures differently from the fallback. */
function fontInstalled(family) {
  const sample = 'mmmmmmmmmmlli10OQ@#WwAa'
  return ['monospace', 'serif', 'sans-serif'].some(base => {
    fontCanvas.font = `72px ${base}`
    const plain = fontCanvas.measureText(sample).width
    fontCanvas.font = `72px "${family}", ${base}`
    return fontCanvas.measureText(sample).width !== plain
  })
}

// ---------- data export / import (backup, moving to another computer) ----------

const DATA_KEYS = ['tr.settings', 'tr.progress', 'tr.history', 'tr.custom', 'tr.last', 'tr.words', 'tr.pos', 'tr.shelf', 'tr.done']

function exportData() {
  const data = Object.fromEntries(DATA_KEYS
    .filter(k => localStorage.getItem(k) != null)
    .map(k => [k, JSON.parse(localStorage.getItem(k))]))
  return JSON.stringify({ app: 'typing-reader', version: 1, exportedAt: new Date().toISOString(), data }, null, 1)
}

/** Throws with a readable message when the text is not a Typing Reader export. */
function importData(text) {
  let obj
  try { obj = JSON.parse(text) } catch { throw new Error('内容不是有效的 JSON') }
  if (obj?.app !== 'typing-reader' || typeof obj.data !== 'object') throw new Error('这不是 Typing Reader 导出的数据')
  for (const [k, v] of Object.entries(obj.data)) if (DATA_KEYS.includes(k)) localStorage.setItem(k, JSON.stringify(v))
}

function showExport() {
  const text = exportData()
  const area = el('textarea', { readOnly: true, value: text, className: 'data' })
  const d = el('dialog', { className: 'ask' },
    el('p', {}, '这是你的进度、设置、记录和自己添加的文本。复制保存，或存成文件。'),
    area,
    el('menu', {},
      el('button', { className: 'pill', onclick: () => d.close() }, '关闭'),
      el('button', { className: 'pill', onclick: () => save(text) }, '存成文件'),
      el('button', { className: 'pill primary', onclick: async e => {
        area.select()
        const ok = await navigator.clipboard?.writeText(text).then(() => true, () => false) || document.execCommand('copy')
        e.target.textContent = ok ? '已复制 ✓' : '请按 ⌘C / Ctrl+C'
      } }, '复制')))
  d.addEventListener('close', () => d.remove())
  document.body.append(d)
  d.showModal()
  area.select()
}

function save(text) {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })),
    download: `typing-reader-${new Date().toISOString().slice(0, 10)}.json` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function showImport() {
  const area = el('textarea', { className: 'data', placeholder: '把导出的内容粘贴到这里，或选择导出的文件' })
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true,
    onchange: async e => { if (e.target.files[0]) area.value = await e.target.files[0].text() } })
  const d = el('dialog', { className: 'ask' },
    el('p', {}, '导入会覆盖当前的进度、设置和记录。'),
    area, file,
    el('menu', {},
      el('button', { className: 'pill', onclick: () => d.close() }, '取消'),
      el('button', { className: 'pill', onclick: () => file.click() }, '选择文件'),
      el('button', { className: 'pill primary', onclick: async () => {
        try {
          importData(area.value)
        } catch (err) {
          await tell(err.message)
          return
        }
        d.close()
        location.reload()
      } }, '导入')))
  d.addEventListener('close', () => d.remove())
  document.body.append(d)
  d.showModal()
}

// ---------- native shell ----------

/** Tell the desktop app the theme, so the title bar matches it. No-op in a browser. */
function tellShell(bg, dark) {
  window.__TAURI__?.core?.invoke('set_theme', { bg, dark }).catch(() => {})
}
