import re
from bs4 import BeautifulSoup

SPACE_RE = re.compile(r"\s+")
PUNCT_RE = re.compile(r"\s+([,.;:!?%)\]}])")
OPEN_RE = re.compile(r"([(\[{])\s+")
SKIP_CLASSES = {"collapse", "unbox", "un", "unx", "idioms", "phrases", "synonyms"}

def normalize_text(s):
    if not s: return ""
    s = s.replace("\u00a0", " ").replace("\u200b", "")
    s = SPACE_RE.sub(" ", s).strip()
    s = PUNCT_RE.sub(r"\1", s)
    s = OPEN_RE.sub(r"\1", s)
    return s.strip()

def txt(el):
    return normalize_text(el.get_text(" ", strip=True)) if el is not None else ""

def own_elements(scope, selector, skip_examples=False):
    out = []
    for el in scope.select(selector):
        p = el.parent
        ok = True
        while p is not None and p is not scope:
            cls = set(p.get("class") or [])
            if p.name == "li" and "sense" in cls:
                ok = False; break
            if cls & SKIP_CLASSES:
                ok = False; break
            if skip_examples and "examples" in cls:
                ok = False; break
            p = p.parent
        if ok:
            out.append(el)
    return out

def parse_sense(sense, pos=None):
    defs = own_elements(sense, "span.def")
    definition = txt(defs[0]) if defs else ""
    labels = []
    for el in own_elements(sense, "span.labels, span.grammar, span.use", skip_examples=True):
        t = txt(el)
        if t and t not in labels:
            labels.append(t)
    examples = []
    for el in own_elements(sense, "span.x"):
        t = txt(el)
        if t and t not in examples:
            examples.append(t)
    cefr = sense.get("cefr") or sense.get("fkcefr")
    cefr = cefr.upper() if cefr else None
    if not definition and not examples:
        return None
    d = {"definition": definition}
    if pos: d["pos"] = pos
    d["labels"] = labels
    if cefr: d["cefr"] = cefr
    d["examples"] = examples
    return d

def parse_phrases(entry):
    phrases = []
    for block in entry.find_all("div", class_=["idioms", "phrases"], recursive=False):
        groups = block.select(".idm-g, .phr-g")
        for g in groups:
            head = g.select_one(".idm, .phr")
            phrase = txt(head)
            if not phrase:
                continue
            senses = []
            for s in g.select("li.sense"):
                ps = parse_sense(s)
                if ps and ps.get("definition"):
                    senses.append(ps)
            if not senses:
                continue
            labels, examples = [], []
            for s in senses:
                for l in s.get("labels", []):
                    if l not in labels: labels.append(l)
                for x in s.get("examples", []):
                    if x not in examples: examples.append(x)
            cefr = next((s.get("cefr") for s in senses if s.get("cefr")), None)
            if not cefr and head is not None:
                c = head.get("cefr")
                if c: cefr = c.upper()
            definitions = []
            for s in senses:
                d = s.get("definition", "")
                if d and d not in definitions: definitions.append(d)
            p = {
                "phrase": phrase,
                "definition": " | ".join(definitions),
                "labels": labels,
            }
            if cefr: p["cefr"] = cefr
            p["examples"] = examples
            phrases.append(p)
    # Deduplicate by phrase+definition
    seen, out = set(), []
    for p in phrases:
        k = (p["phrase"].lower(), p.get("definition", ""))
        if k in seen: continue
        seen.add(k); out.append(p)
    return out

def parse_entry_html(html, source_url=""):
    soup = BeautifulSoup(html, "lxml")
    entry_els = soup.select("#entryContent .entry")
    if not entry_els:
        return None
    result = {
        "headword": "", "pos": "",
        "phonetics": {"bre": "", "name": ""},
        "audio": {"bre": "", "name": ""},
        "definitions": [], "phrases": [],
        "sourceUrl": source_url,
    }
    pos_tokens = []
    seen_defs = set()
    seen_phrases = set()
    for entry in entry_els:
        top = entry.find("div", class_="top-container", recursive=False)
        h1 = None
        pos_el = None
        if top is not None:
            h1 = top.select_one("h1.headword")
            pos_el = top.select_one(".pos")
        if h1 is None:
            h1 = entry.select_one("h1.headword")
        if h1 is None:
            continue
        headword = txt(h1)
        pos = txt(pos_el)
        if not result["headword"] and headword:
            result["headword"] = headword
        for token in re.split(r",\s*", pos):
            token = token.strip()
            if token and token not in pos_tokens:
                pos_tokens.append(token)
        if top is not None:
            for geo, key in ((".phons_br", "bre"), (".phons_n_am", "name")):
                box = top.select_one(geo)
                if box is not None:
                    if not result["phonetics"][key]:
                        result["phonetics"][key] = txt(box.select_one(".phon"))
                    if not result["audio"][key]:
                        snd = box.select_one("[data-src-mp3]")
                        if snd is not None:
                            result["audio"][key] = snd.get("data-src-mp3") or ""
        main_ols = entry.find_all("ol", recursive=False)
        if not any(ol.select("li.sense") for ol in main_ols):
            main_ols = entry.select("span.pv-g ol")
        for ol in main_ols:
            for sense in ol.select("li.sense"):
                d = parse_sense(sense, pos=pos or None)
                if not d: continue
                key = (d.get("definition", ""), d.get("pos", ""), d.get("cefr", ""))
                if key in seen_defs: continue
                seen_defs.add(key)
                result["definitions"].append(d)
        for p in parse_phrases(entry):
            key = (p["phrase"].lower(), p.get("definition", ""))
            if key in seen_phrases: continue
            seen_phrases.add(key)
            result["phrases"].append(p)
    result["pos"] = ", ".join(pos_tokens)
    return result

if __name__ == "__main__":
    import sys, json
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    for f in ["tools/oxford/cache/hello.html", "tools/oxford/cache/run_1.html", "tools/oxford/cache/beautiful.html",
              "tools/oxford/cache/def/about_3.html", "tools/oxford/cache/def/abandon_1.html"]:
        r = parse_entry_html(open(f, encoding="utf-8").read(), f)
        print("="*20, f)
        print("headword:", r["headword"], "| pos:", r["pos"], "| phon:", r["phonetics"], "| audio:", r["audio"])
        print("defs:", len(r["definitions"]), "| phrases:", len(r["phrases"]))
        for d in r["definitions"][:2]:
            print("  DEF:", d)
        for p in r["phrases"][:2]:
            print("  PHRASE:", p)
