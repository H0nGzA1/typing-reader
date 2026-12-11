// Settings: themes, fonts, the schema the settings page is drawn from, and applying them.
// Add a setting = add a DEFAULTS key + one SCHEMA row (+ use it in app.js / style.css).

const THEMES = {
  paper:   { name: '米黄纸', bg: '#f4ecd8', text: '#3b3226', sub: '#a99a80', caret: '#d9822b', error: '#c0392b' },
  snow:    { name: '雪白',   bg: '#fbfbf8', text: '#26282b', sub: '#a8abb0', caret: '#2f6fec', error: '#d33a3a' },
  sage:    { name: '豆沙绿', bg: '#cfe6d2', text: '#1f3324', sub: '#77967c', caret: '#2e7d4f', error: '#b83b3b' },
  eink:    { name: '墨水屏', bg: '#e8e8e3', text: '#141414', sub: '#8d8d88', caret: '#141414', error: '#a40000' },
  blossom: { name: '樱花',   bg: '#fbeff1', text: '#4a3036', sub: '#c39ba5', caret: '#e0607e', error: '#b0283f' },
  night:   { name: '夜读',   bg: '#1f2023', text: '#d8d6d0', sub: '#5d5f66', caret: '#e6b450', error: '#ef6b73' },
  ink:     { name: '墨蓝',   bg: '#16202e', text: '#e2e8f0', sub: '#53627a', caret: '#79c0ff', error: '#ff7b72' },
  ember:   { name: '炉火',   bg: '#2a2421', text: '#eadfcf', sub: '#7b6d61', caret: '#f2994a', error: '#e5534b' },
  forest:  { name: '深林',   bg: '#18231d', text: '#dbe7dc', sub: '#5b7464', caret: '#8bd17c', error: '#f27c7c' },
}

// `test`: family names to look for (any one installed shows the font); `mac`: Apple system fonts.
const FONTS = [
  { id: 'georgia', name: 'Georgia', css: 'Georgia, serif', test: ['Georgia'] },
  { id: 'charter', name: 'Charter', css: "Charter, 'Bitstream Charter', Georgia, serif", test: ['Charter', 'Bitstream Charter'] },
  { id: 'iowan', name: 'Iowan Old Style', css: "'Iowan Old Style', Georgia, serif", test: ['Iowan Old Style'] },
  { id: 'palatino', name: 'Palatino', css: "Palatino, 'Palatino Linotype', serif", test: ['Palatino', 'Palatino Linotype'] },
  { id: 'newyork', name: 'New York', css: "ui-serif, 'New York', Georgia, serif", mac: true },
  { id: 'cambria', name: 'Cambria', css: 'Cambria, Georgia, serif', test: ['Cambria'] },
  { id: 'constantia', name: 'Constantia', css: 'Constantia, Georgia, serif', test: ['Constantia'] },
  { id: 'notoserif', name: 'Noto Serif', css: "'Noto Serif', 'DejaVu Serif', serif", test: ['Noto Serif', 'DejaVu Serif'] },
  { id: 'avenir', name: 'Avenir Next', css: "'Avenir Next', Avenir, sans-serif", test: ['Avenir Next', 'Avenir'] },
  { id: 'helvetica', name: 'Helvetica Neue', css: "'Helvetica Neue', Helvetica, sans-serif", test: ['Helvetica Neue'] },
  { id: 'sf', name: 'SF Pro', css: '-apple-system, system-ui, sans-serif', mac: true },
  { id: 'segoe', name: 'Segoe UI', css: "'Segoe UI', system-ui, sans-serif", test: ['Segoe UI'] },
  { id: 'jetbrains', name: 'JetBrains Mono', css: "'JetBrains Mono', 'JetBrainsMono Nerd Font', 'JetBrainsMono Nerd Font Mono', ui-monospace, monospace", test: ['JetBrains Mono', 'JetBrainsMono Nerd Font', 'JetBrainsMono Nerd Font Mono'] },
  { id: 'firacode', name: 'Fira Code', css: "'Fira Code', 'FiraCode Nerd Font', 'FiraCode Nerd Font Mono', ui-monospace, monospace", test: ['Fira Code', 'FiraCode Nerd Font', 'FiraCode Nerd Font Mono'] },
  { id: 'cascadia', name: 'Cascadia Code', css: "'Cascadia Code', 'Cascadia Mono', Consolas, monospace", test: ['Cascadia Code', 'Cascadia Mono'] },
  { id: 'hack', name: 'Hack', css: "Hack, 'Hack Nerd Font', ui-monospace, monospace", test: ['Hack', 'Hack Nerd Font'] },
  { id: 'sourcecode', name: 'Source Code Pro', css: "'Source Code Pro', 'Source Code Pro for Powerline', ui-monospace, monospace", test: ['Source Code Pro', 'Source Code Pro for Powerline'] },
  { id: 'consolas', name: 'Consolas', css: 'Consolas, monospace', test: ['Consolas'] },
  { id: 'sfmono', name: 'SF Mono', css: "ui-monospace, 'SF Mono', Menlo, monospace", mac: true },
  { id: 'menlo', name: 'Menlo', css: 'Menlo, monospace', test: ['Menlo'] },
  { id: 'monaco', name: 'Monaco', css: 'Monaco, monospace', test: ['Monaco'] },
  { id: 'dejavumono', name: 'DejaVu Sans Mono', css: "'DejaVu Sans Mono', monospace", test: ['DejaVu Sans Mono'] },
]
let installedFonts = null // measured once, the first time the settings page draws
const availableFonts = () => (installedFonts ??= FONTS.filter(f => (f.mac ? PLATFORM.mac : f.test.some(fontInstalled))))

// AI services for "结合上下文解释". Two request formats cover almost every provider.
// Model names and prices change: the model is editable, and prices are on each provider's site.
const AI_PRESETS = [
  { id: 'claude', name: 'Claude', format: 'anthropic', base: 'https://api.anthropic.com', model: 'claude-haiku-5-5', key: true },
  { id: 'deepseek', name: 'DeepSeek', format: 'openai', base: 'https://api.deepseek.com', model: 'deepseek-chat', key: true },
  { id: 'qwen', name: '通义千问', format: 'openai', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', key: true },
  { id: 'kimi', name: 'Kimi', format: 'openai', base: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k', key: true },
  { id: 'ollama', name: 'Ollama（本机）', format: 'openai', base: 'http://localhost:11434/v1', model: 'qwen2.5:7b', key: false },
  { id: 'custom', name: '自定义', format: 'openai', base: '', model: '', key: true },
]
const aiPreset = () => AI_PRESETS.find(p => p.id === settings.aiPreset) ?? AI_PRESETS[0]
const aiModel = () => settings.aiModel.trim() || aiPreset().model
const aiBaseUrl = () => (settings.aiBaseUrl.trim() || aiPreset().base).replace(/\/+$/, '')

const DEFAULTS = {
  theme: 'paper',
  custom: { bg: '#f4ecd8', text: '#3b3226', sub: '#a99a80', caret: '#d9822b', error: '#c0392b' },
  font: 'georgia', customFont: '', fontSize: 32, lineHeight: 1.75, widthPct: 80,
  caretStyle: 'line', smoothCaret: true, caretBlink: true,
  readMode: 'scroll', lines: 3, focusSentence: true, hideUi: true, liveStats: 'full',
  errorMode: 'continue', backspace: true, ignoreCase: false, punctuation: 'type', autoNext: false,
  sound: 'off', errorSound: false, volume: 0.5,
  lookupLang: 'zh', aiPreset: 'claude', aiModel: '', aiBaseUrl: '',
  v: 2,
}

const SCHEMA = [
  ['主题', [
    { key: 'theme', label: '配色', desc: '护眼浅色或深色，按自己习惯选', type: 'themes' },
    { key: 'custom', label: '自定义配色', desc: '改任意一个颜色就会切到「自定义」', type: 'colors' },
  ]],
  ['字体', [
    { key: 'font', label: '字体', type: 'fonts' },
    { key: 'customFont', label: '自定义字体', desc: '填本机已安装的字体名，如 LXGW WenKai、Bookerly', type: 'text' },
    { key: 'fontSize', label: '字号', type: 'range', min: 16, max: 72, step: 1, unit: 'px' },
    { key: 'lineHeight', label: '行高', type: 'range', min: 1.3, max: 2.6, step: 0.05 },
    { key: 'widthPct', label: '行宽', desc: '文字区占窗口宽度的比例，窗口越大文字区越宽', type: 'range', min: 40, max: 100, step: 5, unit: '%' },
  ]],
  ['光标', [
    { key: 'caretStyle', label: '光标样式', type: 'choice', options: [['line', '竖线'], ['block', '方块'], ['underline', '下划线'], ['off', '隐藏']] },
    { key: 'smoothCaret', label: '平滑移动', desc: '光标滑动到下一个字母，而不是跳过去', type: 'toggle' },
    { key: 'caretBlink', label: '空闲时闪烁', type: 'toggle' },
  ]],
  ['阅读', [
    { key: 'readMode', label: '阅读方式', desc: '连续阅读：整章连着排，正在打的一段高亮，打完自动接下一段；分页：一页一页打，每页结算', type: 'choice', options: [['scroll', '连续阅读'], ['page', '分页']] },
    { key: 'lines', label: '显示行数', desc: '分页模式下只露出几行，打到哪滚到哪', type: 'choice', options: [[3, '3 行'], [5, '5 行'], [8, '8 行'], [0, '整页']] },
    { key: 'focusSentence', label: '专注当前句', desc: '淡化正在打的句子以外的文字', type: 'toggle' },
    { key: 'hideUi', label: '打字时隐藏界面', desc: '开始打字后顶栏和提示淡出，动一下鼠标就回来', type: 'toggle' },
    { key: 'liveStats', label: '实时统计', type: 'choice', options: [['full', '速度 + 准确率'], ['wpm', '只看速度'], ['off', '不显示']] },
  ]],
  ['输入', [
    { key: 'errorMode', label: '打错时', type: 'choice', options: [['continue', '标红继续'], ['stop', '停在错处'], ['blind', '盲打，结束再看']] },
    { key: 'backspace', label: '允许退格', desc: '关掉后只能往前打（⌥⌫ 删整词也会关掉）', type: 'toggle' },
    { key: 'punctuation', label: '跳过符号', desc: '跳过的字符照常显示（读的时候靠它断句），光标直接跳过去，不用打', type: 'choice', options: [['type', '全部照打'], ['skip', '跳过标点和数字'], ['letters', '只打字母，连空格也跳过']] },
    { key: 'ignoreCase', label: '忽略大小写', type: 'toggle' },
    { key: 'autoNext', label: '自动下一页', desc: '打完直接进入下一页，不用按 Enter', type: 'toggle' },
  ]],
  ['查词', [
    { key: 'lookupLang', label: '释义语言', desc: '单击单词查词，⌘K / Ctrl+K 查光标处的词', type: 'choice', options: [['zh', '中文'], ['en', '英英']] },
    { key: 'aiPreset', label: 'AI 服务', desc: '「结合上下文解释」用的服务，只在桌面 App 里可用。价格以各家官网为准；Ollama 在本机运行，免费、离线', type: 'presets' },
    { key: 'aiModel', label: '模型', desc: '留空用预设的默认模型', type: 'text', placeholder: () => aiPreset().model || '填模型名' },
    { key: 'aiBaseUrl', label: '接口地址', desc: '留空用预设地址；自定义服务填 OpenAI 兼容的地址', type: 'text', placeholder: () => aiPreset().base || 'https://…/v1' },
    { key: 'aiKey', label: 'API key', desc: '保存在本机 App 的配置文件里，不放进网页存储，也不会被导出', type: 'secret' },
  ]],
  ['声音', [
    { key: 'sound', label: '按键声', type: 'choice', options: [['off', '关'], ['soft', '轻柔'], ['click', '清脆'], ['typewriter', '打字机']] },
    { key: 'errorSound', label: '错误提示音', type: 'toggle' },
    { key: 'volume', label: '音量', type: 'range', min: 0, max: 1, step: 0.05 },
  ]],
  ['数据', [
    { key: 'export', label: '导出数据', desc: '进度、设置、记录和自己添加的文本，用来备份或换电脑', type: 'action', run: () => showExport() },
    { key: 'import', label: '导入数据', desc: '从导出的内容恢复，会覆盖当前数据', type: 'action', run: () => showImport() },
    { key: 'reset', label: '恢复默认设置', desc: '只重置设置，不动阅读进度', type: 'action', run: () => setSettings({ ...DEFAULTS }) },
    { key: 'clear', label: '清空阅读进度和记录', desc: '所有书回到第一页', type: 'action', danger: true,
      run: async () => {
        if (!(await ask('清空所有阅读进度和打字记录？这一步不能撤销。', { ok: '清空', danger: true }))) return
        localStorage.removeItem('tr.progress')
        localStorage.removeItem('tr.history')
        location.reload()
      } },
  ]],
]

const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
}

// v2: width became a share of the window (widthPct) and text got bigger; lift old small sizes once
// (judge by what was saved, before DEFAULTS fill in v: 2)
const saved = store.get('tr.settings', {})
const migrated = (saved.v ?? 1) < 2 && saved.fontSize ? { v: 2, fontSize: Math.max(saved.fontSize, DEFAULTS.fontSize) } : {}
let settings = { ...DEFAULTS, ...saved, ...migrated }
const settingsListeners = []

// redraw=false while dragging a slider or color picker, so the control under the mouse survives
function setSettings(next, redraw = true) {
  settings = next
  store.set('tr.settings', settings)
  applySettings()
  if (redraw) drawSettings()
  settingsListeners.forEach(fn => fn(settings))
}
const setKey = (k, v) => setSettings({ ...settings, [k]: v })

function colors() {
  return settings.theme === 'custom' ? settings.custom : THEMES[settings.theme] ?? THEMES.paper
}

function applySettings() {
  const r = document.documentElement.style
  const c = colors()
  for (const k of ['bg', 'text', 'sub', 'caret', 'error']) r.setProperty('--' + k, c[k])
  const font = settings.customFont.trim()
    ? `'${settings.customFont.trim()}', Georgia, serif`
    : (FONTS.find(f => f.id === settings.font) ?? FONTS[0]).css
  r.setProperty('--font', font)
  r.setProperty('--size', settings.fontSize + 'px')
  r.setProperty('--lh', settings.lineHeight)
  r.setProperty('--width', settings.widthPct + 'vw')
  const b = document.body.classList
  for (const s of ['line', 'block', 'underline', 'off']) b.toggle('caret-' + s, settings.caretStyle === s)
  b.toggle('smooth', settings.smoothCaret)
  b.toggle('blink', settings.caretBlink)
  b.toggle('focus-sentence', settings.focusSentence)
  b.toggle('scroll', settings.readMode === 'scroll')
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', c.bg)
  const rgb = [1, 3, 5].map(k => parseInt(c.bg.slice(k, k + 2), 16))
  tellShell(c.bg, 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] < 128)
}

// ---------- the settings page ----------

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props)
  n.append(...kids.filter(k => k != null && k !== false))
  return n
}

const fmt = (row, v) => `${Number(v).toFixed(row.step < 1 ? 2 : 0)}${row.unit ? ' ' + row.unit : ''}`

function control(row) {
  const v = settings[row.key]
  switch (row.type) {
    case 'themes':
      return el('div', { className: 'theme-grid' }, ...Object.entries(THEMES).map(([id, t]) =>
        el('button', { className: 'theme' + (v === id ? ' on' : ''), onclick: () => setKey('theme', id), style: `background:${t.bg};color:${t.text}` },
          el('span', { className: 'dots' }, ...['text', 'sub', 'caret', 'error'].map(k => el('i', { style: `background:${t[k]}` }))),
          t.name)),
        el('button', { className: 'theme' + (v === 'custom' ? ' on' : ''), onclick: () => setKey('theme', 'custom'),
          style: `background:${settings.custom.bg};color:${settings.custom.text}` }, '自定义'))
    case 'colors':
      return el('div', { className: 'colors' }, ...[['bg', '背景'], ['text', '文字'], ['sub', '未打'], ['caret', '光标'], ['error', '错误']].map(([k, name]) =>
        el('label', {}, el('input', { type: 'color', value: v[k],
          oninput: e => setSettings({ ...settings, theme: 'custom', custom: { ...settings.custom, [k]: e.target.value } }, false),
          onchange: () => drawSettings() }), name)))
    case 'fonts':
      return el('div', { className: 'choices wrap' }, ...availableFonts().map(f =>
        el('button', { className: v === f.id && !settings.customFont.trim() ? 'on' : '', style: `font-family:${f.css}`,
          onclick: () => setSettings({ ...settings, font: f.id, customFont: '' }) }, f.name)))
    case 'choice':
      return el('div', { className: 'choices' }, ...row.options.map(([val, name]) =>
        el('button', { className: v === val ? 'on' : '', onclick: () => setKey(row.key, val) }, name)))
    case 'toggle':
      return el('div', { className: 'choices' },
        el('button', { className: v ? '' : 'on', onclick: () => setKey(row.key, false) }, '关'),
        el('button', { className: v ? 'on' : '', onclick: () => setKey(row.key, true) }, '开'))
    case 'range':
      return el('div', { className: 'range' },
        el('input', { type: 'range', min: row.min, max: row.max, step: row.step, value: v,
          oninput: e => {
            setSettings({ ...settings, [row.key]: Number(e.target.value) }, false)
            e.target.nextSibling.textContent = fmt(row, e.target.value)
          } }),
        el('output', {}, fmt(row, v)))
    case 'text':
      return el('input', { className: 'textin', value: v, placeholder: row.placeholder?.() ?? '留空则用上面选的字体',
        onchange: e => setKey(row.key, e.target.value) })
    case 'presets': // picking a service resets the model and address to its defaults
      return el('div', { className: 'choices' }, ...AI_PRESETS.map(p =>
        el('button', { className: v === p.id ? 'on' : '', onclick: () => setSettings({ ...settings, aiPreset: p.id, aiModel: '', aiBaseUrl: '' }) }, p.name)))
    case 'secret': {
      const p = aiPreset()
      if (!PLATFORM.app) return el('span', { className: 'muted' }, '仅桌面 App 可用')
      if (!p.key) return el('span', { className: 'muted' }, '这个服务不需要 key')
      const invoke = window.__TAURI__.core.invoke
      const status = el('span', { className: 'muted' })
      invoke('has_api_key', { id: p.id }).then(has => { status.textContent = has ? '已保存 ✓' : '未设置' })
      const input = el('input', { className: 'textin', type: 'password', autocomplete: 'off', placeholder: `${p.name} 的 API key` })
      return el('div', { className: 'range' }, input,
        el('button', { className: 'action', onclick: async () => {
          try {
            await invoke('set_api_key', { id: p.id, key: input.value.trim() })
            input.value = ''
            status.textContent = '已保存 ✓'
          } catch (err) { status.textContent = String(err) }
        } }, '保存'), status)
    }
    case 'action':
      return el('button', { className: 'action' + (row.danger ? ' danger' : ''), onclick: row.run }, row.label)
  }
}

function drawSettings() {
  const body = document.getElementById('settingsBody')
  const nav = document.getElementById('settingsNav')
  if (!body) return
  const keep = body.scrollTop
  body.replaceChildren(...SCHEMA.map(([section, rows]) =>
    el('section', { id: 'set-' + section },
      el('h3', {}, section),
      ...rows.map(row => el('div', { className: 'row' },
        el('div', { className: 'what' }, el('b', {}, row.label), row.desc && el('small', {}, row.desc)),
        control(row))))))
  nav.replaceChildren(...SCHEMA.map(([section]) =>
    el('button', { onclick: () => document.getElementById('set-' + section).scrollIntoView({ behavior: 'smooth' }) }, section)))
  body.scrollTop = keep
}
