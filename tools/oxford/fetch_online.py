#!/usr/bin/env python3
"""Online fallback fetcher/parser for a single Oxford Advanced Learner's Dictionary word.

This is NOT used to build the bundled pack. It is intended for the app's online
fallback path: fetch one word, parse it into the same entry shape used in
resources/oxford/oxford.json.gz, and cache the raw page for resumability.

Examples:
    python tools/oxford/fetch_online.py hello
    python tools/oxford/fetch_online.py "ice cream" --json
    python tools/oxford/fetch_online.py run --url https://www.oxfordlearnersdictionaries.com/definition/english/run_1 --json
    python tools/oxford/fetch_online.py record --all-pos --out tools/oxford/cache/online/record.json

Only HTML pages are downloaded. Audio files are never downloaded; only their URLs
are stored. Be polite: this tool makes at most a handful of requests per word.
"""

import argparse
import json
import os
import random
import re
import sys
import time
from pathlib import Path
from urllib.parse import quote

import requests

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "oxford"))
from parse_pages import parse_entry_html  # noqa: E402
from build_pack import merge_word  # noqa: E402

BASE = "https://www.oxfordlearnersdictionaries.com"
CACHE_DIR = ROOT / "tools" / "oxford" / "cache" / "online"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36")
HEADERS = {
    "User-Agent": UA,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": BASE + "/",
}


def slugify(word):
    s = word.strip().lower()
    s = s.replace("&", "and")
    s = re.sub(r"[\u2018\u2019']", "", s)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def candidate_urls(word, explicit_url=None):
    if explicit_url:
        return [explicit_url]
    slug = slugify(word)
    if not slug:
        return []
    urls = [f"{BASE}/definition/english/{slug}"]
    urls += [f"{BASE}/definition/english/{slug}_{i}" for i in range(1, 5)]
    return urls


def cache_path_for(url):
    slug = url.rstrip("/").rsplit("/", 1)[-1]
    slug = re.sub(r"[^A-Za-z0-9_.-]", "_", slug) or "entry"
    return CACHE_DIR / f"{slug}.html"


def get_html(url, proxy=None, timeout=35, retries=3, use_cache=True):
    path = cache_path_for(url)
    if use_cache and path.is_file() and path.stat().st_size > 15000:
        return path.read_text(encoding="utf-8", errors="replace"), url
    session = requests.Session()
    session.headers.update(HEADERS)
    if proxy:
        session.proxies.update({"http": proxy, "https": proxy})
    last = None
    for attempt in range(1, retries + 1):
        time.sleep(0.4 + random.uniform(0, 0.5))
        try:
            r = session.get(url, timeout=timeout, allow_redirects=True)
        except requests.RequestException as e:
            last = f"{type(e).__name__}: {e}"
            time.sleep(1.5 * attempt)
            continue
        if r.status_code == 200 and len(r.content) > 15000 and "entryContent" in r.text:
            CACHE_DIR.mkdir(parents=True, exist_ok=True)
            tmp = path.with_name(path.name + ".tmp")
            tmp.write_bytes(r.content)
            os.replace(tmp, path)
            return r.text, r.url
        if r.status_code in (429, 403):
            time.sleep(10 * attempt + random.uniform(0, 5))
            last = f"HTTP {r.status_code} (rate limited)"
            continue
        if r.status_code in (404, 410):
            return None, url
        if r.status_code == 200 and "entryContent" not in r.text:
            return None, url
        last = f"HTTP {r.status_code}"
        time.sleep(1.5 * attempt)
    print(f"warning: could not fetch {url}: {last}", file=sys.stderr)
    return None, url


def fetch_entry(word, explicit_url=None, all_pos=False, proxy=None, use_cache=True):
    """Return an entry dict in the bundled-pack shape, or None if not found."""
    urls = candidate_urls(word, explicit_url)
    pages_by_url = {}
    rows = []
    for i, url in enumerate(urls):
        if i > 0 and not all_pos and pages_by_url:
            break
        html, final_url = get_html(url, proxy=proxy, use_cache=use_cache)
        if not html:
            continue
        parsed = parse_entry_html(html, final_url)
        if not parsed:
            continue
        pages_by_url[final_url] = parsed
        rows.append({"url": final_url, "pos": parsed.get("pos", "")})
        if not all_pos:
            break
    if not pages_by_url:
        return None
    entry = merge_word(word, rows, pages_by_url)
    if not entry["definitions"] and not entry["phrases"]:
        return None
    return entry


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    ap = argparse.ArgumentParser(description="Fetch and parse one OALD entry (online fallback).")
    ap.add_argument("word", help="word or phrase to look up")
    ap.add_argument("--url", help="exact definition URL to use instead of guessing")
    ap.add_argument("--all-pos", action="store_true", help="also try _1.._4 pages and merge POS entries")
    ap.add_argument("--json", action="store_true", help="print only the entry JSON")
    ap.add_argument("--out", help="also write the entry JSON to this file (UTF-8)")
    ap.add_argument("--proxy", default=None, help="HTTP(S) proxy, e.g. http://127.0.0.1:10808")
    ap.add_argument("--no-cache", action="store_true", help="ignore cached HTML and refetch")
    args = ap.parse_args()

    entry = fetch_entry(args.word, explicit_url=args.url, all_pos=args.all_pos,
                        proxy=args.proxy, use_cache=not args.no_cache)
    if entry is None:
        print(f"No Oxford entry found for {args.word!r}", file=sys.stderr)
        sys.exit(2)
    payload = json.dumps(entry, ensure_ascii=False, indent=1)
    if args.out:
        Path(args.out).write_text(payload, encoding="utf-8")
        print(f"wrote {args.out}", file=sys.stderr)
    if args.json:
        print(payload)
    else:
        print(f"{entry['word']} ({entry['pos']})  {entry['phonetics'].get('bre', '')}")
        print(f"definitions: {len(entry['definitions'])}  phrases: {len(entry['phrases'])}")
        if entry["definitions"]:
            d = entry["definitions"][0]
            print(f"1. {d.get('definition')}")
            for ex in d.get("examples", [])[:2]:
                print(f"   - {ex}")
        print(payload)


if __name__ == "__main__":
    main()
