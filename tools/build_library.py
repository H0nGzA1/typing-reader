"""Download public-domain / openly licensed texts and turn them into web/library/*.js.

Run from the repo root:  python3 -I tools/build_library.py [--open-only]
  --open-only  skip the Project Gutenberg novels; keep only the CC / MIT licensed books
               (used for the prebuilt release app, see README "Books and licenses").
Raw downloads are cached in .cache/raw/ (treated as untrusted data: parsed, never executed).
"""

from __future__ import annotations

import json
import re
import sys
import time
import urllib.request
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / ".cache" / "raw"
OUT = ROOT / "web" / "library"
GUTENBERG = "https://gutenberg.pglaf.org/cache/epub/{id}/pg{id}.txt"  # gutenberg.org itself 503s via proxy
EP = "https://raw.githubusercontent.com/google/eng-practices/master/review/"
RUST = "https://raw.githubusercontent.com/rust-lang/book/main/src/"
POS = "https://producingoss.com/en/"

MIN_CHUNK, MAX_PARA = 280, 900


@dataclass(frozen=True)
class Book:
    id: str
    title: str
    author: str
    category: str
    license: str
    source: str


def fetch(url: str, name: str) -> str:
    path = RAW / name
    if not path.exists():
        req = urllib.request.Request(url, headers={"User-Agent": "typing-reader/0.1 (personal use)"})
        with urllib.request.urlopen(req, timeout=60) as r:
            path.write_bytes(r.read())
        time.sleep(0.3)
    data = path.read_bytes()
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("cp1252", errors="replace")


# ---------- shared shaping ----------

def clean(text: str) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    return text.replace("_", "")


def split_long(para: str) -> list[str]:
    """Split a very long paragraph at sentence ends into ~MAX_PARA pieces."""
    if len(para) <= MAX_PARA:
        return [para]
    out, cur = [], ""
    for s in re.split(r"(?<=[.!?\"])\s+(?=[A-Z\"'])", para):
        if cur and len(cur) + len(s) > MAX_PARA:
            out.append(cur)
            cur = s
        else:
            cur = f"{cur} {s}".strip()
    return out + ([cur] if cur else [])


def chunk(sections: list[tuple[str, list[str]]]) -> tuple[list[str], list[list]]:
    """Merge short paragraphs (joined by newline) so each typing page has some length."""
    paras: list[str] = []
    chapters: list[list] = []
    for title, ps in sections:
        pieces = [x for p in ps if p for x in split_long(p)]
        if not pieces:
            continue
        chapters.append([title, len(paras)])
        cur = ""
        for p in pieces:
            cur = f"{cur}\n{p}" if cur else p
            if len(cur) >= MIN_CHUNK:
                paras.append(cur)
                cur = ""
        if cur:
            paras.append(cur)
    return paras, chapters


# ---------- Gutenberg plain text ----------

HEADING = re.compile(
    r"^(?i:chapter|book|part|adventure)\b.{0,80}$|^[IVXLC]+\.?(\s+[A-Z0-9][A-Z0-9 ,.'’\-]+)?$|^THE [A-Z ,.'’\-]{3,60}$",
)
BARE = re.compile(r"^((?i:chapter|book|part)\s+\S+|[IVXLC]+)\.?$")


def titled(t: str) -> str:
    if not t.isupper():
        return t
    return " ".join(w.upper() if re.fullmatch(r"[ivxlc]+\.?", w, re.I) else w.capitalize() for w in t.split())


def gutenberg(gid: int, book_title: str, titles: frozenset[str] = frozenset()) -> list[tuple[str, list[str]]]:
    raw = fetch(GUTENBERG.format(id=gid), f"pg{gid}.txt").replace("\r", "")
    body = raw.split("*** START OF", 1)[-1].split("\n", 1)[-1].split("*** END OF", 1)[0]
    blocks = [clean(b) for b in re.split(r"\n\s*\n", body)]
    blocks = [b for b in blocks if b and not re.match(r"^\[(Illustration|Transcriber)", b, re.I)]
    is_head = [b in titles or (len(b) < 90 and bool(HEADING.match(b))) for b in blocks]
    sections: list[tuple[str, list[str]]] = []
    story = ""  # last full title, so bare part numbers read "Story · II"
    k = 0
    while k < len(blocks):
        if is_head[k]:
            title = blocks[k]
            # consecutive headings: "Chapter 2." + "The Curse..." merge; a full title keeps itself
            while k + 1 < len(blocks) and is_head[k + 1]:
                if BARE.match(blocks[k + 1]):
                    break  # "II" after "I" is a contents list, not one title
                k += 1
                title = f"{title} {blocks[k]}" if BARE.match(title) else title
            title = titled(title)
            if BARE.match(title) and re.fullmatch(r"[IVXLC]+\.?", title) and story:
                title = f"{story} · {title.rstrip('.')}"
            elif not BARE.match(title) and not re.fullmatch(r"[IVXLC. ]+", title):
                story = title
            sections.append((title, []))
        elif sections:
            sections[-1][1].append(blocks[k])
        k += 1
    # contents pages leave empty sections; the book-title section holds front matter
    return [s for s in sections if sum(len(p) for p in s[1]) > 400 and s[0].lower() != book_title.lower()]


# ---------- Markdown (eng-practices, Rust book) ----------

def markdown(text: str) -> list[tuple[str, list[str]]]:
    text = re.sub(r"```.*?```", "\n\n", text, flags=re.S)
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    sections: list[tuple[str, list[str]]] = [("", [])]
    for block in re.split(r"\n\s*\n", text):
        block = block.strip()
        if not block or block.startswith(("{{", "|", "<img")):
            continue
        m = re.match(r"^(#{1,6})\s+(.*)", block)
        if m:
            if len(m.group(1)) <= 2:
                sections.append((clean(re.sub(r"[`*]|\{#[^}]*\}", "", m.group(2))), []))
            continue
        block = re.sub(r"<[^>]+>", "", block)
        block = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", block)
        block = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", block)
        block = re.sub(r"\[([^\]]+)\]\[[^\]]*\]", r"\1", block)
        block = re.sub(r"^\s*([-*+]|\d+\.)\s+", "", block, flags=re.M)
        block = re.sub(r"^>\s?", "", block, flags=re.M)
        block = block.replace("`", "").replace("**", "").replace("*", "")
        if re.match(r"^\[[^\]]+\]:\s", block):  # link reference definitions
            continue
        text_ = clean(block)
        if len(text_) > 20:
            sections[-1][1].append(text_)
    return [s for s in sections if s[1]]


# ---------- HTML (Producing Open Source Software) ----------

class Paras(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.sections: list[tuple[str, list[str]]] = [("", [])]
        self.mode: str | None = None
        self.buf: list[str] = []
        self.skip = 0

    def handle_starttag(self, tag: str, attrs: list) -> None:
        if tag in ("pre", "script", "style"):
            self.skip += 1
        elif not self.skip and tag in ("h1", "h2", "p"):
            self.mode, self.buf = tag, []

    def handle_endtag(self, tag: str) -> None:
        if tag in ("pre", "script", "style") and self.skip:
            self.skip -= 1
        if tag == self.mode:
            text = clean("".join(self.buf))
            if tag == "p" and len(text) > 20:
                self.sections[-1][1].append(text)
            elif tag != "p" and text:
                self.sections.append((text, []))
            self.mode = None

    def handle_data(self, data: str) -> None:
        if self.mode and not self.skip:
            self.buf.append(data)


def html(text: str) -> list[tuple[str, list[str]]]:
    p = Paras()
    p.feed(text)
    return [s for s in p.sections if s[1]]


# ---------- the library ----------

def gutenberg_book(gid: int, book: Book, titles: tuple[str, ...] = ()) -> tuple[Book, list[tuple[str, list[str]]]]:
    return book, gutenberg(gid, book.title, frozenset(titles))


FATHER_BROWN = ("The Blue Cross", "The Secret Garden", "The Queer Feet", "The Flying Stars", "The Invisible Man",
                "The Honour of Israel Gow", "The Wrong Shape", "The Sins of Prince Saradine",
                "The Hammer of God", "The Eye of Apollo", "The Sign of the Broken Sword", "The Three Tools of Death")


def build(open_only: bool) -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(exist_ok=True)
    for old in OUT.glob("*.js"):
        old.unlink()
    pd = "Public domain in the US (Project Gutenberg)"
    books = [] if open_only else [
        gutenberg_book(64317, Book("gatsby", "The Great Gatsby", "F. Scott Fitzgerald", "现代小说", pd, "gutenberg.org/ebooks/64317")),
        gutenberg_book(67138, Book("sun-also-rises", "The Sun Also Rises", "Ernest Hemingway", "现代小说", pd, "gutenberg.org/ebooks/67138")),
        gutenberg_book(75201, Book("farewell-to-arms", "A Farewell to Arms", "Ernest Hemingway", "现代小说", pd, "gutenberg.org/ebooks/75201")),
        gutenberg_book(1661, Book("holmes-adventures", "The Adventures of Sherlock Holmes", "Arthur Conan Doyle", "推理小说", pd, "gutenberg.org/ebooks/1661")),
        gutenberg_book(2852, Book("baskervilles", "The Hound of the Baskervilles", "Arthur Conan Doyle", "推理小说", pd, "gutenberg.org/ebooks/2852")),
        gutenberg_book(204, Book("father-brown", "The Innocence of Father Brown", "G. K. Chesterton", "推理小说", pd, "gutenberg.org/ebooks/204"), FATHER_BROWN),
    ]

    ep_files = ["index.md", "reviewer/index.md", "reviewer/standard.md", "reviewer/looking-for.md",
                "reviewer/navigate.md", "reviewer/speed.md", "reviewer/comments.md", "reviewer/pushback.md",
                "developer/index.md", "developer/cl-descriptions.md", "developer/small-cls.md",
                "developer/handling-comments.md", "emergencies.md"]
    ep = [s for f in ep_files for s in markdown(fetch(EP + f, "ep-" + f.replace("/", "-")))]
    books.append((Book("google-code-review", "Google Code Review Guide", "Google", "技术写作", "CC BY 3.0", "github.com/google/eng-practices"), ep))

    summary = fetch(RUST + "SUMMARY.md", "rust-SUMMARY.md")
    rust_files = [f for f in re.findall(r"\]\((ch0[0-4][^)]*\.md)\)", summary)]
    rust = [s for f in rust_files for s in markdown(fetch(RUST + f, "rust-" + f))]
    books.append((Book("rust-book", "The Rust Programming Language (Ch. 1-4)", "Steve Klabnik, Carol Nichols, Chris Krycho", "技术写作", "MIT / Apache-2.0", "github.com/rust-lang/book"), rust))

    index = fetch(POS + "index.html", "pos-index.html")
    pages = list(dict.fromkeys(re.findall(r'href="([a-z0-9-]+\.html)"', index)))
    pages = pages[pages.index("preface.html"): pages.index("legal.html")]
    pages = [p for p in pages if p not in ("acknowledgements.html", "disclaimer.html", "sources.html")]
    pos = [s for p in pages for s in html(fetch(POS + p, "pos-" + p))]
    books.append((Book("producing-oss", "Producing Open Source Software", "Karl Fogel", "协作沟通", "CC BY-SA 4.0", "producingoss.com"), pos))

    manifest = []
    for book, sections in books:
        paras, chapters = chunk(sections)
        data = {"id": book.id, "chapters": chapters, "paras": paras}
        (OUT / f"{book.id}.js").write_text(
            "registerBook(" + json.dumps(data, ensure_ascii=False) + ")\n", encoding="utf-8")
        chars = sum(len(p) for p in paras)
        manifest.append({**book.__dict__, "pages": len(paras), "chars": chars})
        print(f"{book.id:20} {len(chapters):4} ch {len(paras):5} pages {chars:8} chars")
    (OUT / "index.js").write_text(
        "window.LIBRARY = " + json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    build(open_only="--open-only" in sys.argv[1:])
