"""Build the curated book catalog (web/catalog.js): the most-read English texts on Project Gutenberg.

Run from the repo root:  python3 -I tools/build_catalog.py
Metadata comes from Gutendex (https://gutendex.com), a JSON API over Project Gutenberg's catalog,
sorted by downloads. Only metadata is stored (titles, authors, categories); the app downloads a
book's text from Gutenberg itself when you add it to your shelf. Pages are cached in .cache/catalog/.
"""

from __future__ import annotations

import json
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "catalog"
OUT = ROOT / "web" / "catalog.js"
API = "https://gutendex.com/books/?languages=en&page={page}"
TARGET = 3000
SKIP_SHELVES = {"Encyclopedias/Dictionaries/Reference"}  # not for reading straight through


def page(n: int) -> dict:
    path = CACHE / f"page-{n}.json"
    if not path.exists():
        req = urllib.request.Request(API.format(page=n), headers={"User-Agent": "typing-reader/0.3 (catalog build)"})
        for attempt in range(4):
            try:
                with urllib.request.urlopen(req, timeout=90) as r:
                    path.write_bytes(r.read())
                break
            except OSError:
                if attempt == 3:
                    raise
                time.sleep(3 * (attempt + 1))
        time.sleep(0.4)
    return json.loads(path.read_text(encoding="utf-8"))


def author_name(raw: str) -> str:
    """"Austen, Jane" -> "Jane Austen"; leaves other shapes alone."""
    last, sep, first = raw.partition(", ")
    return f"{first} {last}" if sep and "," not in first else raw


def build() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    shelves: list[str] = []
    books: list[list] = []
    n = 1
    while len(books) < TARGET:
        data = page(n)
        for b in data["results"]:
            has_text = any(k.startswith("text/plain") for k in b["formats"])
            if b["media_type"] != "Text" or b["copyright"] or not has_text:
                continue
            cats = [s.removeprefix("Category: ") for s in b["bookshelves"] if s.startswith("Category: ")]
            if any(c in SKIP_SHELVES for c in cats):
                continue
            idx = []
            for c in cats:
                if c not in shelves:
                    shelves.append(c)
                idx.append(shelves.index(c))
            authors = b["authors"][:2]
            title = b["title"].strip().replace("\r", " ").replace("\n", " ")
            books.append([
                b["id"],
                title if len(title) <= 100 else title[:97] + "...",
                " & ".join(author_name(a["name"]) for a in authors),
                max((a["death_year"] or 0 for a in authors), default=0) or None,  # latest author death, for the 70-year note
                idx,
                b["download_count"],
            ])
        if not data["next"]:
            break
        n += 1
    catalog = {"shelves": shelves, "books": books[:TARGET]}
    OUT.write_text("window.CATALOG = " + json.dumps(catalog, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"catalog: {len(catalog['books'])} books, {len(shelves)} categories, {OUT.stat().st_size / 1e3:.0f} KB ({n} pages)")


if __name__ == "__main__":
    build()
