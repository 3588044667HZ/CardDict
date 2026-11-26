import sys, io, json, re, datetime, argparse
from pathlib import Path
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
from bs4 import BeautifulSoup
from urllib.parse import urljoin

BASE = "https://www.oxfordlearnersdictionaries.com"
CACHE = Path("tools/oxford/cache/wordlist.html")

ap = argparse.ArgumentParser(description="Fetch/parse the official Oxford 3000/5000 word list.")
ap.add_argument("--refresh", action="store_true", help="refetch the word list page even if cached")
args = ap.parse_args()

if args.refresh or not CACHE.is_file():
    import requests
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                             "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
               "Accept-Language": "en-US,en;q=0.9"}
    print("fetching word list...", flush=True)
    r = requests.get("https://www.oxfordlearnersdictionaries.com/wordlists/oxford3000-5000",
                     headers=headers, timeout=60)
    r.raise_for_status()
    CACHE.write_bytes(r.content)
    print("saved", CACHE, len(r.content), "bytes", flush=True)

html = CACHE.read_text(encoding="utf-8")
soup = BeautifulSoup(html, "lxml")
rows = []
for li in soup.select("ul.top-g > li[data-hw]"):
    a = li.select_one("a[href]")
    if not a: continue
    word = li.get("data-hw", "").strip()
    href = a.get("href", "").strip()
    pos_el = li.select_one("span.pos")
    pos = re.sub(r"\s+", " ", pos_el.get_text(" ", strip=True)) if pos_el else ""
    l3000 = (li.get("data-ox3000") or "").lower() or None
    l5000 = (li.get("data-ox5000") or "").lower() or None
    url = urljoin(BASE, href)
    rows.append({
        "word": word,
        "pos": pos,
        "level": (l3000 or l5000 or "").upper() or None,
        "url": url,
        "inOxford3000": bool(l3000),
        "inOxford5000": bool(l5000),
        "oxford3000Level": l3000.upper() if l3000 else None,
        "oxford5000Level": l5000.upper() if l5000 else None,
    })
# dedupe identical (word,pos,url,levels) rows keep order
seen=set(); out=[]
for r in rows:
    k=(r["word"].lower(), r["pos"], r["url"], r["inOxford3000"], r["oxford3000Level"], r["oxford5000Level"])
    if k in seen: continue
    seen.add(k); out.append(r)

words=sorted({r["word"].lower() for r in out})
urls=sorted({r["url"] for r in out})
levels={}
for r in out:
    levels.setdefault(r["oxford5000Level"] or "?", 0); levels[r["oxford5000Level"] or "?"]+=1
now=datetime.datetime.now(datetime.timezone.utc).isoformat()
doc={
  "meta": {
    "source": "Oxford Advanced Learner's Dictionary word lists (OxfordLearnersDictionaries.com)",
    "sourceUrl": "https://www.oxfordlearnersdictionaries.com/wordlists/oxford3000-5000",
    "fetchedAt": now,
    "totalRows": len(out),
    "uniqueWords": len(words),
    "uniqueDefinitionUrls": len(urls),
    "oxford3000Rows": sum(1 for r in out if r["inOxford3000"]),
    "oxford5000Rows": sum(1 for r in out if r["inOxford5000"]),
    "levelBreakdown": dict(sorted(levels.items())),
    "note": "Rows preserve the exact definition link from the official word list. A headword may have multiple POS rows/pages."
  },
  "words": out,
}
with open("resources/oxford/wordlist.json","w",encoding="utf-8") as f:
    json.dump(doc,f,ensure_ascii=False,indent=1)
print("rows:",len(out),"words:",len(words),"urls:",len(urls))
print("levels:", levels)
print("3000 rows:", doc["meta"]["oxford3000Rows"], "5000 rows:", doc["meta"]["oxford5000Rows"])
print("sample:", json.dumps(out[:2],ensure_ascii=False))
