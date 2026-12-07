"""Build the offline dictionary (web/dict/*.js) from ECDICT, trimmed to common words.

Run from the repo root:  python3 -I tools/build_dict.py
Source: ECDICT by skywind3000, MIT license (https://github.com/skywind3000/ECDICT).
The CSV is cached in .cache/dict/ and treated as untrusted data (parsed, never executed).

Kept: lowercase single words that have a Chinese translation and are common (frequency rank
within MAX_RANK in either corpus), have a Collins/Oxford mark or an exam tag. Inflected forms
(went, studies) map to their headword through ECDICT's `exchange` field.
"""

from __future__ import annotations

import csv
import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "dict" / "ecdict.csv"
OUT = ROOT / "web" / "dict"
URL = "https://raw.githubusercontent.com/skywind3000/ECDICT/master/ecdict.csv"

MAX_RANK = 60000
WORD = re.compile(r"^[a-z][a-z'-]*$")
TAGS = {"zk": "中考", "gk": "高考", "cet4": "四级", "cet6": "六级", "ky": "考研",
        "toefl": "托福", "ielts": "雅思", "gre": "GRE"}
FORM_KEYS = {"p", "d", "i", "3", "s", "r", "t"}  # past, past participle, -ing, 3rd person, plural, -er, -est


def rank(value: str) -> int:
    try:
        n = int(value or 0)
    except ValueError:
        return 0
    return n if n > 0 else 0


def lines(text: str, keep: int) -> str:
    """ECDICT stores line breaks as a literal backslash-n; keep the first few, web senses last."""
    parts = [p.strip() for p in text.replace("\\n", "\n").split("\n") if p.strip()]
    parts.sort(key=lambda p: p.startswith("[网络]"))
    return "\n".join(parts[:keep])


def common(row: dict) -> bool:
    return any([
        0 < rank(row["frq"]) <= MAX_RANK,
        0 < rank(row["bnc"]) <= MAX_RANK,
        row["tag"].strip(),
        rank(row["collins"]) > 0,
        row["oxford"].strip() == "1",
    ])


def build() -> None:
    if not CACHE.exists():
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(URL, headers={"User-Agent": "typing-reader/0.2 (personal use)"})
        with urllib.request.urlopen(req, timeout=300) as r:
            CACHE.write_bytes(r.read())

    csv.field_size_limit(10**9)
    words: dict[str, list] = {}
    forms: dict[str, str] = {}
    with CACHE.open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            word = row["word"].strip()
            if not WORD.match(word) or not row["translation"].strip() or not common(row):
                continue
            tags = " ".join(TAGS[t] for t in row["tag"].split() if t in TAGS)
            words[word] = [row["phonetic"].strip(), lines(row["translation"], 4),
                           lines(row["definition"], 3), tags, rank(row["collins"])]
            for part in row["exchange"].split("/"):
                key, _, form = part.partition(":")
                if key in FORM_KEYS and WORD.match(form) and form != word:
                    forms.setdefault(form, word)

    # a form that is also a headword (e.g. "left") keeps its own entry and points to the lemma too
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.js"):
        old.unlink()
    for letter in "abcdefghijklmnopqrstuvwxyz":
        chunk = {
            "words": {w: e for w, e in words.items() if w[0] == letter},
            "forms": {f: w for f, w in forms.items() if f[0] == letter},
        }
        (OUT / f"{letter}.js").write_text(
            f"registerDict({json.dumps(letter)}, {json.dumps(chunk, ensure_ascii=False, separators=(',', ':'))})\n",
            encoding="utf-8")
    size = sum(p.stat().st_size for p in OUT.glob("*.js"))
    print(f"dictionary: {len(words)} words, {len(forms)} inflected forms, {size / 1e6:.1f} MB in {OUT}")


if __name__ == "__main__":
    build()
