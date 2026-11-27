# Typing Reader

Practise English by typing real books, one page at a time. Made for developers whose
first language isn't English and who write to AI agents in English every day.

> 通过「打字读书」练英语语感：一边读真实的英文书和技术文章，一边一个字母一个字母地打出来。
> 专为母语不是英语、每天要用英文给 AI 写 prompt 的程序员设计。离线可用的 macOS App，也能直接在浏览器里打开。

- **Read and type at the same time.** Only three lines are shown at once, and the sentence you are typing stays in focus.
- **A small library built in.** Modern novels, detective stories, technical writing and open-source collaboration, plus six short passages that each train one common "Chinglish" pattern (question word order, verb-first instructions, articles, word forms, linking sentences).
- **Make it comfortable for your eyes.** 9 themes plus custom colors, any installed font (JetBrains Mono, Fira Code, Charter...), font size, line height, line width, caret style, and typing sounds.
- **Bring your own text.** Paste any article, open a `.txt` / `.md` file, or import an english-coach [mistake notebook](#import-a-mistake-notebook).
- **Offline and private.** Everything runs locally. Progress and settings stay on your Mac.

## Install

### Download

Get `TypingReader-macOS.zip` from [Releases](../../releases), unzip it, and move **Typing Reader.app** to Applications.

The app is not signed with an Apple developer ID, so the first time you open it, right-click it and choose **Open**. You can also run:

```bash
xattr -dr com.apple.quarantine "/Applications/Typing Reader.app"
```

The release build includes the practice passages and the CC / MIT licensed books only. To get the novels too, build it yourself (next section).

### Build from source

You need macOS 13 or later and the Xcode command line tools (`xcode-select --install`).

```bash
git clone https://github.com/H0nGzA1/typing-reader.git
cd typing-reader
bash mac/build.sh
```

The first build downloads the books (about 4 MB) and converts them. The app is installed to `~/Applications/Typing Reader.app`.

### Use it in a browser

```bash
python3 -I tools/build_library.py
open index.html
```

## Keys

| Key | Action |
| --- | --- |
| type | type the highlighted text; a line break accepts <kbd>Space</kbd> or <kbd>Enter</kbd> |
| <kbd>Enter</kbd> | next page (after you finish one) |
| <kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd> | skip to the next / previous page |
| <kbd>Esc</kbd> | restart this page |
| <kbd>Option</kbd>+<kbd>Backspace</kbd> | delete the whole word |
| <kbd>⌘L</kbd> / <kbd>⌘,</kbd> | library / settings (in a browser: <kbd>Ctrl</kbd>+<kbd>L</kbd> / <kbd>Ctrl</kbd>+<kbd>,</kbd>) |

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

Project Gutenberg texts are free in the United States. If you live elsewhere, check your local copyright laws before you use them. The converted text has the Project Gutenberg header and footer removed and is for your own personal use; please don't redistribute it under the Project Gutenberg name.

To add a book, add one line to `build()` in [`tools/build_library.py`](tools/build_library.py) and build again.

## Import a mistake notebook

english-coach is a Claude Code mod (not published yet) that checks the English in your prompts and saves your mistakes. **Library → 导入错题本** reads its JSON (`~/.claude/plugins/store/english-coach_*.json`) and turns the corrected sentences into a page you can type. Any JSON file shaped like `{"notebook": [{"right": "A natural sentence.", "done": false}]}` works.

## Project layout

```
index.html  style.css      the page
app.js                     documents, the typing engine, the library view
settings.js                themes, fonts, and the settings page (schema-driven)
passages.js                the built-in practice passages
tools/build_library.py     downloads and converts the books into library/*.js
mac/main.swift             native macOS wrapper (WebKit), serves the page offline
mac/build.sh               builds and installs Typing Reader.app
```

The page is plain HTML, CSS and JavaScript with no dependencies and no build step. Open `index.html#test` and look at the console for a quick self-check.

## License

Code: [MIT](LICENSE). Book texts keep their own licenses (see above).
