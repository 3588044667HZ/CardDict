import gzip, json, os, re, sys, time
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORDLIST = ROOT / "resources" / "oxford" / "wordlist.json"
CACHE_DIR = ROOT / "tools" / "oxford" / "cache" / "def"
OUT_DIR = ROOT / "resources" / "oxford"
OUT_GZ = OUT_DIR / "oxford.json.gz"
MANIFEST = OUT_DIR / "manifest.json"
EXTRAS = ROOT / "tools" / "oxford" / "cache" / "extras.json"
GAPS = ROOT / "tools" / "oxford" / "cache" / "build_gaps.json"

sys.path.insert(0, str(ROOT / "tools" / "oxford"))
from parse_pages import parse_entry_html

LEVEL_ORDER = {"A1": 1, "A2": 2, "B1": 3, "B2": 4, "C1": 5}

def now_iso():
    return datetime.now(timezone.utc).isoformat()

def slug_for(url):
    return url.rstrip("/").rsplit("/", 1)[-1]

def parse_file(args):
    url, path = args
    try:
        html = Path(path).read_text(encoding="utf-8")
        return url, parse_entry_html(html, url), None
    except Exception as e:
        return url, None, f"{type(e).__name__}: {e}"

def merge_word(display_word, rows, pages_by_url):
    entry = {
        "word": display_word,
        "pos": "",
        "phonetics": {"bre": "", "name": ""},
        "audio": {"bre": "", "name": ""},
        "definitions": [],
        "phrases": [],
    }
    pos_tokens = []
    seen_defs = set()
    seen_phrases = set()
    display = ""
    used_urls = set()
    for r in rows:
        url = r["url"]
        if url in used_urls:
            continue
        used_urls.add(url)
        page = pages_by_url.get(url)
        if not page:
            continue
        if not display and page.get("headword"):
            display = page["headword"]
        page_pos = page.get("pos") or r.get("pos") or ""
        for token in re.split(r",\s*", page_pos):
            token = token.strip()
            if token and token not in pos_tokens:
                pos_tokens.append(token)
        for key in ("bre", "name"):
            if not entry["phonetics"][key] and page["phonetics"].get(key):
                entry["phonetics"][key] = page["phonetics"][key]
            if not entry["audio"][key] and page["audio"].get(key):
                entry["audio"][key] = page["audio"][key]
        for d in page.get("definitions", []):
            fp = (d.get("definition", ""), d.get("pos", ""), d.get("cefr", ""))
            if fp in seen_defs:
                continue
            seen_defs.add(fp)
            entry["definitions"].append(d)
        for p in page.get("phrases", []):
            fp = (p.get("phrase", "").lower(), p.get("definition", ""))
            if fp in seen_phrases:
                continue
            seen_phrases.add(fp)
            entry["phrases"].append(p)
    if display and display.lower() == display_word.lower():
        entry["word"] = display
    entry["pos"] = ", ".join(pos_tokens)
    return entry

def add_extra_content(entry, extras, pages_by_url):
    seen_defs = {(d.get("definition", ""), d.get("pos", ""), d.get("cefr", "")) for d in entry["definitions"]}
    seen_phrases = {(p.get("phrase", "").lower(), p.get("definition", "")) for p in entry["phrases"]}
    for x in extras.get("xrefs", []):
        page = pages_by_url.get(x.get("url"))
        if not page:
            continue
        for d in page.get("definitions", []):
            dd = dict(d)
            dd["crossReference"] = x.get("target") or page.get("headword") or ""
            fp = (dd.get("definition", ""), dd.get("pos", ""), dd.get("cefr", ""))
            if fp in seen_defs:
                continue
            seen_defs.add(fp)
            entry["definitions"].append(dd)
    for item in extras.get("phrasals", []):
        page = pages_by_url.get(item.get("url"))
        if not page:
            continue
        defs = []
        labels, examples = [], []
        for d in page.get("definitions", []):
            text = d.get("definition", "")
            if text and text not in defs:
                defs.append(text)
            for l in d.get("labels", []):
                if l not in labels:
                    labels.append(l)
            for ex in d.get("examples", []):
                if ex not in examples:
                    examples.append(ex)
        if not defs:
            continue
        phrase = {
            "phrase": item.get("phrase", ""),
            "definition": " | ".join(defs),
            "labels": labels,
        }
        cefr = next((d.get("cefr") for d in page.get("definitions", []) if d.get("cefr")), None)
        if cefr:
            phrase["cefr"] = cefr
        phrase["examples"] = examples
        fp = (phrase["phrase"].lower(), phrase["definition"])
        if fp in seen_phrases:
            continue
        seen_phrases.add(fp)
        entry["phrases"].append(phrase)

def best_level(rows):
    vals = [r.get("oxford5000Level") for r in rows if r.get("oxford5000Level") in LEVEL_ORDER]
    if not vals:
        return None
    return min(vals, key=lambda v: LEVEL_ORDER[v])

def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    started = time.time()
    with open(WORDLIST, encoding="utf-8") as f:
        wl = json.load(f)
    words = {}
    for r in wl["words"]:
        key = r["word"].lower()
        rec = words.setdefault(key, {"word": r["word"], "rows": []})
        rec["rows"].append(r)

    extras_by_word = {}
    try:
        with open(EXTRAS, encoding="utf-8") as f:
            extras_by_word = json.load(f)
    except (OSError, ValueError):
        extras_by_word = {}
    urls = sorted({r["url"] for r in wl["words"]})
    extra_urls = set()
    for ex in extras_by_word.values():
        for x in ex.get("xrefs", []):
            if x.get("url"): extra_urls.add(x["url"])
        for item in ex.get("phrasals", []):
            if item.get("url"): extra_urls.add(item["url"])
    all_urls = sorted(set(urls) | extra_urls)
    all_tasks = [(u, str(CACHE_DIR / f"{slug_for(u)}.html")) for u in all_urls]
    tasks = [t for t in all_tasks if Path(t[1]).is_file()]
    missing_cache = [t[0] for t in all_tasks if not Path(t[1]).is_file()]
    missing_urls = list(missing_cache)
    parse_errors = []
    pages_by_url = {}

    workers = min(8, os.cpu_count() or 4)
    print(f"Parsing {len(tasks)} cached pages with {workers} processes (missing cache files: {len(missing_cache)})...", flush=True)
    t0 = time.time()
    with ProcessPoolExecutor(max_workers=workers) as ex:
        for i, (url, parsed, err) in enumerate(ex.map(parse_file, tasks, chunksize=8), 1):
            if err:
                parse_errors.append({"url": url, "error": err})
            elif parsed is None:
                parse_errors.append({"url": url, "error": "no entry content"})
            else:
                pages_by_url[url] = parsed
            if i % 500 == 0:
                print(f"  parsed {i}/{len(tasks)} ({time.time()-t0:.0f}s)", flush=True)
    print(f"Parsed {len(pages_by_url)} pages, errors={len(parse_errors)} in {time.time()-t0:.0f}s", flush=True)

    entries = {}
    no_def_words = []
    no_content_words = []
    for key in sorted(words):
        rec = words[key]
        available = [u for u in {r["url"] for r in rec["rows"]} if u in pages_by_url]
        if not available:
            no_content_words.append(key)
            for u in {r["url"] for r in rec["rows"]}:
                if u not in pages_by_url and u not in missing_urls:
                    missing_urls.append(u)
            continue
        entry = merge_word(rec["word"], rec["rows"], pages_by_url)
        ex = extras_by_word.get(key)
        if ex:
            add_extra_content(entry, ex, pages_by_url)
        if not entry["definitions"] and not entry["phrases"]:
            no_content_words.append(key)
            continue
        if not entry["definitions"]:
            no_def_words.append(key)
        entries[key] = entry

    gaps = {
        "wordsWithoutContent": no_content_words,
        "wordsWithoutDefinitions": no_def_words,
        "missingUrls": missing_urls,
    }
    with open(GAPS, "w", encoding="utf-8") as f:
        json.dump(gaps, f, ensure_ascii=False, indent=1)

    generated = now_iso()
    meta = {
        "source": "Oxford Advanced Learner's Dictionary (OxfordLearnersDictionaries.com)",
        "generatedAt": generated,
        "count": len(entries),
        "wordlist": "Oxford 3000/5000",
        "licenseNote": ("Bundled offline core word pack for personal/educational use. "
                        "Dictionary content © Oxford University Press; obtained from the public "
                        "OxfordLearnersDictionaries.com pages. Do not redistribute commercially. "
                        "Audio files are not bundled; only public audio URLs are recorded."),
    }
    doc = {"meta": meta, "entries": entries}
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    tmp = OUT_GZ.with_name(OUT_GZ.name + ".tmp")
    with gzip.open(tmp, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
    if OUT_GZ.exists():
        OUT_GZ.unlink()
    os.replace(tmp, OUT_GZ)
    size = OUT_GZ.stat().st_size
    print(f"Wrote {OUT_GZ} ({size/1024/1024:.2f} MB) entries={len(entries)}", flush=True)

    # coverage
    rows_3000 = [r for r in wl["words"] if r["inOxford3000"]]
    words_3000 = sorted({r["word"].lower() for r in rows_3000})
    words_5000 = sorted({r["word"].lower() for r in wl["words"]})
    def cov(ws):
        with_defs = sum(1 for w in ws if w in entries and entries[w]["definitions"])
        with_any = sum(1 for w in ws if w in entries)
        return {
            "words": len(ws),
            "withDefinitions": with_defs,
            "withAnyContent": with_any,
            "definitionCoveragePercent": round(100.0 * with_defs / len(ws), 2) if ws else 0,
        }
    level_rows, level_words = {}, {}
    for r in wl["words"]:
        lv = r.get("oxford5000Level") or "?"
        level_rows[lv] = level_rows.get(lv, 0) + 1
    for key, rec in words.items():
        lv = best_level(rec["rows"])
        if lv:
            level_words[lv] = level_words.get(lv, 0) + 1
    stats = {
        "definitions": sum(len(e["definitions"]) for e in entries.values()),
        "examples": sum(len(d.get("examples", [])) for e in entries.values() for d in e["definitions"]),
        "phrases": sum(len(e["phrases"]) for e in entries.values()),
        "withAudioBre": sum(1 for e in entries.values() if e["audio"].get("bre")),
        "withAudioName": sum(1 for e in entries.values() if e["audio"].get("name")),
    }

    # verify by reloading
    print("Verifying gzip...", flush=True)
    with gzip.open(OUT_GZ, "rt", encoding="utf-8") as f:
        reloaded = json.load(f)
    assert len(reloaded["entries"]) == len(entries), "entry count mismatch"
    samples = {}
    for w in ["hello", "run", "beautiful"]:
        e = reloaded["entries"].get(w)
        ok = bool(e and e["definitions"] and any(d.get("examples") for d in e["definitions"]))
        samples[w] = {
            "present": e is not None,
            "pos": e["pos"] if e else None,
            "phonetics": e["phonetics"] if e else None,
            "definitions": len(e["definitions"]) if e else 0,
            "withExamples": sum(1 for d in e["definitions"] if d.get("examples")) if e else 0,
            "firstDefinition": e["definitions"][0]["definition"] if e and e["definitions"] else None,
            "firstExamples": e["definitions"][0]["examples"][:3] if e and e["definitions"] else [],
            "valid": bool(ok),
        }
    print("Samples:", json.dumps(samples, ensure_ascii=False, indent=1), flush=True)

    manifest = {
        "generatedAt": generated,
        "source": meta["source"],
        "sourceUrl": wl["meta"].get("sourceUrl"),
        "licenseNote": meta["licenseNote"],
        "file": OUT_GZ.name,
        "fileSizeBytes": size,
        "fileSizeMB": round(size / 1024 / 1024, 2),
        "count": len(entries),
        "wordlist": {
            "rows": wl["meta"]["totalRows"],
            "uniqueWords": wl["meta"]["uniqueWords"],
            "uniqueDefinitionUrls": wl["meta"]["uniqueDefinitionUrls"],
            "fetchedDefinitionPages": len(pages_by_url),
            "missingDefinitionUrls": len(missing_urls),
            "oxford3000Words": len(words_3000),
            "oxford5000Words": len(words_5000),
            "levelBreakdownRows": dict(sorted(level_rows.items())),
            "levelBreakdownWords": dict(sorted(level_words.items())),
        },
        "coverage": {"oxford3000": cov(words_3000), "oxford5000": cov(words_5000)},
        "contentStats": stats,
        "verification": samples,
        "missing": {
            "urls": missing_urls[:100],
            "urlsTotal": len(missing_urls),
            "wordsWithoutContent": no_content_words[:100],
            "wordsWithoutContentTotal": len(no_content_words),
            "wordsWithoutDefinitions": no_def_words[:100],
            "wordsWithoutDefinitionsTotal": len(no_def_words),
            "parseErrors": parse_errors[:50],
            "parseErrorsTotal": len(parse_errors),
        },
        "notes": ("Bundled core pack generated from the public Oxford 3000/5000 list. "
                  "Only words in the official list are included; other words are expected to be "
                  "fetched online and cached by the app (see tools/oxford/fetch_online.py)."),
    }
    with open(MANIFEST, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"Manifest written. total elapsed {time.time()-started:.0f}s", flush=True)
    print(json.dumps({"count": len(entries), "sizeMB": manifest["fileSizeMB"],
                      "coverage": manifest["coverage"], "stats": stats}, ensure_ascii=False), flush=True)

if __name__ == "__main__":
    main()
