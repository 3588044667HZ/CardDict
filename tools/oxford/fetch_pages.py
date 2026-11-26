import argparse, json, os, random, sys, threading, time
from concurrent.futures import ThreadPoolExecutor, wait, FIRST_COMPLETED
from datetime import datetime, timezone
from pathlib import Path
import requests

ROOT = Path(__file__).resolve().parents[2]
WORDLIST = ROOT / "resources" / "oxford" / "wordlist.json"
CACHE_DIR = ROOT / "tools" / "oxford" / "cache" / "def"
STATUS_FILE = ROOT / "tools" / "oxford" / "cache" / "fetch_status.json"
FAIL_FILE = ROOT / "tools" / "oxford" / "cache" / "fetch_failures.json"

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36")
HEADERS = {
    "User-Agent": UA,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://www.oxfordlearnersdictionaries.com/wordlists/oxford3000-5000",
    "Connection": "keep-alive",
}

_tls = threading.local()
_block_lock = threading.Lock()
_block_until = 0.0
MIN_SIZE = 15000

def now_iso():
    return datetime.now(timezone.utc).isoformat()

def log(*a):
    print(*a, flush=True)

def get_session(proxy=None):
    s = getattr(_tls, "session", None)
    if s is None:
        s = requests.Session()
        s.headers.update(HEADERS)
        if proxy:
            s.proxies.update({"http": proxy, "https": proxy})
        _tls.session = s
    return s

def note_block(seconds):
    global _block_until
    with _block_lock:
        _block_until = max(_block_until, time.time() + seconds)

def wait_for_block():
    while True:
        with _block_lock:
            until = _block_until
        remain = until - time.time()
        if remain <= 0:
            return
        time.sleep(min(2.0, remain))

def slug_for(url, used=None):
    slug = url.rstrip("/").rsplit("/", 1)[-1]
    if used is not None:
        base = slug
        i = 2
        while slug in used:
            slug = f"{base}__{i}"
            i += 1
        used.add(slug)
    return slug

def cache_path(slug):
    return CACHE_DIR / f"{slug}.html"

def is_cached(slug):
    p = cache_path(slug)
    try:
        return p.is_file() and p.stat().st_size >= MIN_SIZE
    except OSError:
        return False

def fetch_one(url, slug, proxy=None, retries=3):
    if is_cached(slug):
        return "cached", None
    last = None
    for attempt in range(1, retries + 1):
        wait_for_block()
        time.sleep(random.uniform(0.25, 0.65))
        try:
            r = get_session(proxy).get(url, timeout=35, allow_redirects=True)
        except requests.RequestException as e:
            last = f"net:{type(e).__name__}"
            time.sleep(2.0 * attempt + random.uniform(0, 1))
            continue
        code = r.status_code
        text = r.text
        if code == 200 and len(r.content) >= MIN_SIZE and "entryContent" in text and "headword" in text:
            p = cache_path(slug)
            tmp = p.with_name(p.name + ".tmp")
            with open(tmp, "wb") as f:
                f.write(r.content)
            os.replace(tmp, p)
            return "ok", None
        if code in (429, 403):
            last = f"http:{code}"
            cool = min(120, 20 * attempt) + random.uniform(0, 10)
            note_block(cool)
            log(f"  ! rate limited {code}, global cooldown {cool:.0f}s ({url})")
            continue
        if code in (404, 410):
            return "permanent", code
        last = f"http:{code}"
        time.sleep(2.0 * attempt + random.uniform(0, 1))
    return "failed", last

def load_failures():
    try:
        with open(FAIL_FILE, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}

def save_failures(failures):
    tmp = FAIL_FILE.with_name(FAIL_FILE.name + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(failures, f, ensure_ascii=False, indent=1, sort_keys=True)
    os.replace(tmp, FAIL_FILE)

def write_status(data):
    tmp = STATUS_FILE.with_name(STATUS_FILE.name + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, STATUS_FILE)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--max-seconds", type=float, default=0)
    ap.add_argument("--proxy", default=None)
    ap.add_argument("--retry-permanent", action="store_true")
    args = ap.parse_args()

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    with open(WORDLIST, encoding="utf-8") as f:
        wl = json.load(f)
    urls = sorted({r["url"] for r in wl["words"]})
    used = set()
    mapping = {u: slug_for(u, used) for u in urls}

    failures = load_failures()
    tasks = []
    for u in urls:
        slug = mapping[u]
        if is_cached(slug):
            failures.pop(u, None)
            continue
        f = failures.get(u)
        if f and f.get("permanent") and not args.retry_permanent:
            continue
        tasks.append((u, slug))
    if args.limit:
        tasks = tasks[: args.limit]

    total = len(urls)
    cached = sum(1 for u in urls if is_cached(mapping[u]))
    permanent = sum(1 for u in urls if failures.get(u, {}).get("permanent"))
    start = time.time()
    deadline = start + args.max_seconds if args.max_seconds > 0 else None
    counts = {"ok": 0, "failed": 0, "permanent": 0}
    last_status = start

    log(f"total={total} cached={cached} to_fetch={len(tasks)} permanent_fail={permanent} workers={args.workers}")
    status = {
        "startedAt": now_iso(), "total": total, "workers": args.workers,
        "initialCached": cached, "initialPermanentFailures": permanent,
    }

    def record_result(url, result, err):
        if result == "ok":
            counts["ok"] += 1
            failures.pop(url, None)
        elif result == "permanent":
            counts["permanent"] += 1
            failures[url] = {"status": err, "permanent": True, "at": now_iso()}
        elif result == "failed":
            counts["failed"] += 1
            failures[url] = {"status": err, "permanent": False, "at": now_iso()}

    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        it = iter(tasks)
        futures = {}
        exhausted = False
        while True:
            while not exhausted and len(futures) < args.workers * 2:
                if deadline and time.time() >= deadline:
                    exhausted = True
                    break
                try:
                    u, slug = next(it)
                except StopIteration:
                    exhausted = True
                    break
                futures[ex.submit(fetch_one, u, slug, args.proxy)] = (u, slug)
            if not futures:
                break
            done, _ = wait(list(futures), return_when=FIRST_COMPLETED)
            for fut in done:
                u, slug = futures.pop(fut)
                try:
                    result, err = fut.result()
                except Exception as e:
                    result, err = "failed", f"exc:{type(e).__name__}:{e}"
                record_result(u, result, err)
            elapsed = time.time() - start
            processed = counts["ok"] + counts["failed"] + counts["permanent"]
            if processed and (processed % 25 == 0 or time.time() - last_status >= 30):
                rate = (counts["ok"] + counts["failed"] + counts["permanent"]) / max(elapsed, 0.001)
                log(f"[{processed}/{len(tasks)}] ok={counts['ok']} failed={counts['failed']} perm={counts['permanent']} "
                    f"elapsed={elapsed:.0f}s rate={rate:.1f}/s")
                status.update({
                    "updatedAt": now_iso(), "processedThisRun": processed,
                    "fetchedThisRun": counts["ok"], "failedThisRun": counts["failed"],
                    "permanentThisRun": counts["permanent"],
                    "cachedTotal": sum(1 for x in urls if is_cached(mapping[x])),
                    "elapsedSeconds": round(elapsed, 1),
                })
                write_status(status)
                save_failures(failures)
                last_status = time.time()

    save_failures(failures)
    cached = sum(1 for u in urls if is_cached(mapping[u]))
    permanent = sum(1 for u in urls if failures.get(u, {}).get("permanent"))
    final = {
        "finishedAt": now_iso(), "total": total, "cached": cached,
        "missing": total - cached, "permanentFailures": permanent,
        "fetchedThisRun": counts["ok"], "failedThisRun": counts["failed"],
        "elapsedSeconds": round(time.time() - start, 1),
        "workers": args.workers,
    }
    status.update(final)
    write_status(status)
    log(f"DONE total={total} cached={cached} missing={total-cached} permanent={permanent} "
        f"fetched={counts['ok']} elapsed={time.time()-start:.0f}s")

if __name__ == "__main__":
    main()
