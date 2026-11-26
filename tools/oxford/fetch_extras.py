#!/usr/bin/env python3
"""Fetch a tiny number of linked pages needed to fill content gaps.

Some Oxford 3000/5000 headwords only have a cross-reference (e.g. "an" -> "a")
or only phrasal-verb links (e.g. "consist" -> "consist of"). After build_pack.py
has produced cache/build_gaps.json, this script inspects those pages, follows
the cross-reference/phrasal links, caches their HTML, and writes
cache/extras.json for the next build_pack.py run.

Run from the repo root:
    python tools/oxford/fetch_extras.py
    python tools/oxford/build_pack.py
"""

import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urldefrag, urljoin

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "oxford"))
from fetch_pages import fetch_one, is_cached, slug_for  # noqa: E402

WORDLIST = ROOT / "resources" / "oxford" / "wordlist.json"
CACHE_DIR = ROOT / "tools" / "oxford" / "cache" / "def"
GAPS = ROOT / "tools" / "oxford" / "cache" / "build_gaps.json"
EXTRAS = ROOT / "tools" / "oxford" / "cache" / "extras.json"
BASE = "https://www.oxfordlearnersdictionaries.com"


def clean(s):
    return " ".join(s.split()).strip()


def scan_page(url, want_xrefs=True):
    path = CACHE_DIR / f"{slug_for(url)}.html"
    if not path.is_file():
        return [], []
    soup = BeautifulSoup(path.read_text(encoding="utf-8", errors="replace"), "lxml")
    xrefs, phrasals = [], []
    for entry in soup.select("#entryContent .entry"):
        if want_xrefs:
            for ol in entry.find_all("ol", recursive=False):
                for sense in ol.select("li.sense"):
                    if sense.select_one("span.def"):
                        continue
                    for a in sense.select(".xrefs a[href]"):
                        href = urldefrag(urljoin(BASE, a.get("href", "")))[0]
                        target = clean(a.get_text(" ", strip=True))
                        if "/definition/english/" in href:
                            xrefs.append({"url": href, "target": target})
        for a in entry.select("aside.phrasal_verb_links a[href]"):
            href = urldefrag(urljoin(BASE, a.get("href", "")))[0]
            phrase = clean(a.get_text(" ", strip=True))
            if "/definition/english/" in href and phrase:
                phrasals.append({"phrase": phrase, "url": href})
    return xrefs, phrasals


def dedupe(items, key):
    seen, out = set(), []
    for it in items:
        k = key(it)
        if k and k not in seen:
            seen.add(k)
            out.append(it)
    return out


def main():
    gaps = json.loads(GAPS.read_text(encoding="utf-8"))
    wl = json.loads(WORDLIST.read_text(encoding="utf-8"))
    rows_by_word = {}
    for r in wl["words"]:
        rows_by_word.setdefault(r["word"].lower(), []).append(r)

    targets = sorted(set(gaps.get("wordsWithoutContent", [])) | set(gaps.get("wordsWithoutDefinitions", [])))
    print(f"Scanning {len(targets)} gap words for cross-references / phrasal links...", flush=True)

    plan = {}
    for word in targets:
        xrefs, phrasals = [], []
        for r in rows_by_word.get(word, []):
            x, p = scan_page(r["url"], want_xrefs=True)
            xrefs.extend(x)
            phrasals.extend(p)
        xrefs = dedupe(xrefs, lambda x: x["url"])
        phrasals = dedupe(phrasals, lambda p: (p["url"], p["phrase"].lower()))
        if xrefs or phrasals:
            plan[word] = {"xrefs": xrefs, "phrasals": phrasals}

    extra_urls = []
    for item in plan.values():
        extra_urls.extend(x["url"] for x in item["xrefs"])
        extra_urls.extend(p["url"] for p in item["phrasals"])
    extra_urls = sorted(set(extra_urls))
    to_fetch = [u for u in extra_urls if not is_cached(slug_for(u))]
    print(f"plan words={len(plan)} extra_urls={len(extra_urls)} to_fetch={len(to_fetch)}", flush=True)

    if to_fetch:
        with ThreadPoolExecutor(max_workers=4) as ex:
            futures = [ex.submit(fetch_one, u, slug_for(u), None) for u in to_fetch]
            for u, fut in zip(to_fetch, futures):
                try:
                    result, err = fut.result()
                except Exception as e:
                    result, err = "failed", f"{type(e).__name__}: {e}"
                print(f"  {result:9s} {u} {err or ''}", flush=True)
                time.sleep(0.2)

    EXTRAS.write_text(json.dumps(plan, ensure_ascii=False, indent=1, sort_keys=True), encoding="utf-8")
    print(f"Wrote {EXTRAS} ({len(plan)} words). Re-run build_pack.py.", flush=True)


if __name__ == "__main__":
    main()
