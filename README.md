# Typing Reader

Practise English by typing real books, one page at a time. Made for developers whose
first language isn't English and who write to AI agents in English every day.

> 通过「打字读书」练英语语感：一边读真实的英文书和技术文章，一边一个字母一个字母地打出来。
> 专为母语不是英语、每天要用英文给 AI 写 prompt 的程序员设计。支持 macOS、Windows、Linux，离线可用，也能直接在浏览器里打开。

- **Read and type at the same time.** Only three lines are shown at once, and the sentence you are typing stays in focus.
- **A small library built in.** Modern novels, detective stories, technical writing and open-source collaboration, plus six short passages that each train one common "Chinglish" pattern (question word order, verb-first instructions, articles, word forms, linking sentences).
- **Make it comfortable for your eyes.** 9 themes plus custom colors, any installed font (JetBrains Mono, Fira Code, Cascadia Code, Charter...), font size, line height, line width, caret style, and typing sounds.
- **Pick your own books.** 书库 → 发现新书 browses the 3,000 most-read English books on Project Gutenberg by category or search, or adds any book by its Gutenberg number. The desktop app downloads it, finds the chapters and puts it on 我的书架, where books sort themselves into 在读 / 未开始 / 读完.
- **Look words up while you read.** Click any word for an offline dictionary entry (about 50,000 common words, with inflections like *went → go*). In the desktop app, **✦ 结合上下文解释** asks an AI what the word means in *this* sentence, translates the sentence and points out the hard part. Every word you look up goes into **我的生词本**, a notebook you can type through in the sentences you met them in.
- **Bring your own text.** Paste any article, open a `.txt` / `.md` file, or import an english-coach [mistake notebook](#import-a-mistake-notebook).
- **Offline and private.** Everything runs locally. Progress and settings stay on your computer; export them from Settings → 数据 to back up or move.

## Install

### Download

Get the file for your system from [Releases](../../releases):

| System | File | First launch |
| --- | --- | --- |
| macOS 11+ (Apple Silicon and Intel) | `.dmg` | Not signed: right-click the app and choose **Open** |
| Windows 10 / 11 | `-setup.exe` | Not signed: on the SmartScreen warning, click **More info → Run anyway** |
| Linux | `.AppImage` or `.deb` | `chmod +x` the AppImage, then run it |

On macOS you can also clear the warning with `xattr -dr com.apple.quarantine "/Applications/Typing Reader.app"`.

The release builds include the practice passages and the CC / MIT licensed books; add novels from 书库 → 发现新书 (the app downloads them from Project Gutenberg onto your computer), or build it yourself with all of them (next section).

### Build from source

You need [Rust](https://rustup.rs), [Node.js](https://nodejs.org) 18+, Python 3, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system (on Windows: WebView2, which Windows 10/11 already has, and the MSVC build tools).

```bash
git clone https://github.com/H0nGzA1/typing-reader.git
cd typing-reader
npm install
npm run books        # downloads and converts all the books (about 4 MB), once
npm run dict         # downloads ECDICT (66 MB) and builds the offline dictionary, once
npm run build        # the installer ends up in src-tauri/target/release/bundle/
```

`npm run dev` opens the app with live reload while you work on it.

### Use it in a browser

```bash
python3 -I tools/build_library.py
cd web && python3 -m http.server 8000   # then open http://localhost:8000
```

## Keys

| Key | Action |
| --- | --- |
| type | type the highlighted text; a line break accepts <kbd>Space</kbd> or <kbd>Enter</kbd> |
| <kbd>Enter</kbd> | next page (after you finish one) |
| <kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd> | skip to the next / previous page |
| <kbd>Esc</kbd> | restart this page (or close the word popup) |
| click a word / <kbd>⌘K</kbd> (<kbd>Ctrl</kbd>+<kbd>K</kbd>) | look up a word / the word at the caret |
| double-click a paragraph | continue typing from there (continuous reading) |
| <kbd>Option</kbd>+<kbd>Backspace</kbd> (Windows/Linux: <kbd>Ctrl</kbd>+<kbd>Backspace</kbd>) | delete the whole word |
| <kbd>⌘L</kbd> / <kbd>⌘,</kbd> | library / settings (Windows, Linux and browsers: <kbd>Ctrl</kbd>+<kbd>L</kbd> / <kbd>Ctrl</kbd>+<kbd>,</kbd>) |

## Books and licenses

The book texts are **not** stored in this repository. `tools/build_library.py` downloads them from their original sources when you build, and keeps them on your own machine.

| Book | Source | License |
| --- | --- | --- |
| The Great Gatsby, F. Scott Fitzgerald | Project Gutenberg #64317 | Public domain in the US |
| The Sun Also Rises, Ernest Hemingway | Project Gutenberg #67138 | Public domain in the US |
| A Farewell to Arms, Ernest Hemingway | Project Gutenberg #75201 | Public domain in the US |
| The Adventures of Sherlock Holmes, Arthur Conan Doyle | Project Gutenberg #1661 | Public domain in the US |
| The Hound of the Baskervilles, Arthur Conan Doyle | Project Gutenberg #2852 | Public domain in the US |
| The Innocence of Father Brown, G. K. Chesterton | Project Gutenberg #204 | Public domain in the US |
| Google Code Review Guide | [google/eng-practices](https://github.com/google/eng-practices) | CC BY 3.0 |
| The Rust Programming Language, ch. 1-4 | [rust-lang/book](https://github.com/rust-lang/book) | MIT / Apache-2.0 |
| Producing Open Source Software, Karl Fogel | [producingoss.com](https://producingoss.com) | CC BY-SA 4.0 |
| Offline dictionary (trimmed) | [ECDICT](https://github.com/skywind3000/ECDICT) by skywind3000 | MIT |

Books you add from 发现新书 work the same way: the app downloads the text from Project Gutenberg (or its PGLAF mirrors) onto your own computer. The catalog itself (`web/catalog.js`, titles and authors only) is built from [Gutendex](https://gutendex.com) by `tools/build_catalog.py`. Books whose author died less than 70 years ago are marked 仅在美国是公版.

Project Gutenberg texts are free in the United States. If you live elsewhere, check your local copyright laws before you use them. The converted text has the Project Gutenberg header and footer removed and is for your own personal use; please don't redistribute it under the Project Gutenberg name.

To add a book, add one line to `build()` in [`tools/build_library.py`](tools/build_library.py) and build again.

## AI explanations

Settings → 查词 picks the service: Claude (default `claude-haiku-5-5`), DeepSeek, 通义千问, Kimi, a local [Ollama](https://ollama.com) (free and offline, no key), or any OpenAI-compatible endpoint. You bring your own API key; prices are on each provider's site. The desktop app keeps the key in its own config folder (`keys.json`, readable only by you), never in the web page's storage, and sends the requests itself. Results are cached on your computer, so looking up the same word in the same sentence again costs nothing. The browser version has the dictionary only.

## Import a mistake notebook

english-coach is a Claude Code mod (not published yet) that checks the English in your prompts and saves your mistakes. **Library → 导入错题本** reads its JSON (`~/.claude/plugins/store/english-coach_*.json`) and turns the corrected sentences into a page you can type. Any JSON file shaped like `{"notebook": [{"right": "A natural sentence.", "done": false}]}` works.

## Project layout

```
web/                       the whole app: plain HTML, CSS and JavaScript, no dependencies
  app.js                   documents, the typing engine, the library view
  settings.js              themes, fonts, and the settings page (schema-driven)
  platform.js              platform differences, dialogs, font detection, data export/import
  passages.js              the built-in practice passages
src-tauri/                 desktop shell (Tauri 2, Rust): window, title bar color, macOS menu
tools/build_library.py     downloads and converts the books into web/library/*.js
tools/build_dict.py        builds the offline dictionary web/dict/*.js from ECDICT
tools/build_catalog.py     builds the book catalog web/catalog.js from Gutendex (committed)
tools/parser_parity.js     checks web/gutenberg.js splits books exactly like build_library.py
web/gutenberg.js           turns a Gutenberg text into chapters and pages (for books you add)
web/shelf.js               the library: 我的书架 and 发现新书
src-tauri/src/books.rs     downloads books (mirror fallback) and stores them in the app data folder
web/lookup.js              word lookup popup, AI explanations, vocabulary notebook
src-tauri/src/ai.rs        API keys and AI requests (Anthropic and OpenAI-compatible)
tools/icon.swift           draws the app icon (macOS)
```

The page works on its own in any browser; the desktop shell only adds a window, a menu and installers. Open `index.html#test` and look at the console for a quick self-check.

## License

Code: [MIT](LICENSE). Book texts keep their own licenses (see above).
