#!/usr/bin/env python3
"""Download parish pages for offline reading.

Usage:
  fetch_pages.py URL [URL ...] --out DIR
  fetch_pages.py --list parishes.json --out DIR     # [{"id", "visit_url" | "website"}, ...]

For every page it writes DIR/<id or slug>/:
  page.html      raw HTML
  page.txt       readable text of the page
  excerpt.txt    only the lines about kolęda/visits with context (read this first)
  links.json     links with their kind (page/pdf/image/doc) and a relevant flag
  meta.json      url, final url, status, fetch time, content hash, season hints
  files/         relevant linked pages, PDFs (with .txt, or .png pages for scans) and images

Pages are fetched with GET only. A page fetched less than --max-age-hours ago is not fetched again;
meta.json "changed" tells whether the content differs from the previous fetch.
"""
import argparse
import hashlib
import html
import json
import re
import shutil
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
      "Chrome/131.0 Safari/537.36")
KEYWORDS = re.compile(r"kol[eę]d|wizyt|duszpast|odwiedzin", re.I)
LINK_KEYWORDS = re.compile(r"kol[eę]d|koled|wizyt|duszpast|og[lł]osz|oglosz|aktualno", re.I)
DATE = re.compile(r"\b\d{1,2}[./ -]\s?(?:\d{1,2}|I{1,3}|IV|XI{0,2}|grud\w*|stycz\w*|lut\w*)\b", re.I)
SEASON = re.compile(r"2026\s*/\s*2?0?27|2027|grud\w* 2026", re.I)
FOOTER = re.compile(r"cookie|wszelkie prawa|copyright|©|polityka prywatno", re.I)
BLOCK = {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "table", "section",
         "article", "ul", "ol", "dd", "dt", "blockquote", "pre", "hr"}
SKIP = {"script", "style", "noscript", "svg", "template", "iframe"}
DOC_EXT = {".pdf": "pdf", ".jpg": "image", ".jpeg": "image", ".png": "image", ".gif": "image",
           ".webp": "image", ".doc": "doc", ".docx": "doc", ".odt": "doc"}


class Extractor(HTMLParser):
    def __init__(self, base):
        super().__init__(convert_charrefs=True)
        self.base, self.parts, self.links, self.skip = base, [], [], 0
        self.href, self.link_text = None, []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in SKIP:
            self.skip += 1
        if tag in BLOCK:
            self.parts.append("\n")
        if tag == "td":
            self.parts.append(" | ")
        if tag == "a" and a.get("href"):
            self.href, self.link_text = a["href"], []
        if tag == "img" and a.get("src"):
            self.add_link(a["src"], a.get("alt") or a.get("title") or "")
        if tag == "iframe" and a.get("src"):
            self.add_link(a["src"], "iframe")

    def handle_endtag(self, tag):
        if tag in SKIP and self.skip:
            self.skip -= 1
        if tag in BLOCK:
            self.parts.append("\n")
        if tag == "a" and self.href:
            self.add_link(self.href, " ".join(self.link_text))
            self.href = None

    def handle_data(self, data):
        if self.skip:
            return
        self.parts.append(data)
        if self.href:
            self.link_text.append(data.strip())

    def add_link(self, href, text):
        if href.startswith(("mailto:", "tel:", "javascript:", "#")):
            return
        url = urllib.parse.urljoin(self.base, html.unescape(href)).split("#")[0]
        self.links.append({"url": url, "text": re.sub(r"\s+", " ", text).strip()})

    def text(self):
        raw = "".join(self.parts).replace("\xa0", " ")
        lines = [re.sub(r"[ \t]+", " ", line).strip(" |") for line in raw.split("\n")]
        out, blank = [], False
        for line in lines:
            if line:
                out.append(line)
                blank = False
            elif not blank:
                out.append("")
                blank = True
        return "\n".join(out).strip() + "\n"


def slug(text):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()[:80] or "page"


def get(url, timeout=30, tries=3):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "pl,en;q=0.5"})
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.status, r.geturl(), r.headers, r.read()
        except urllib.error.HTTPError as e:
            if e.code < 500 or attempt == tries - 1:
                return e.code, url, e.headers, e.read() if e.fp else b""
        except Exception as e:  # network errors, timeouts, TLS
            if attempt == tries - 1:
                return 0, url, {}, str(e).encode()
        time.sleep(2 * (attempt + 1))


def decode(body, headers):
    charsets = []
    ctype = headers.get("Content-Type", "") if headers else ""
    m = re.search(r"charset=([\w-]+)", ctype, re.I)
    if m:
        charsets.append(m.group(1))
    m = re.search(rb"<meta[^>]+charset=[\"']?([\w-]+)", body[:4000], re.I)
    if m:
        charsets.append(m.group(1).decode())
    for cs in charsets + ["utf-8", "cp1250", "iso-8859-2"]:
        try:
            return body.decode(cs)
        except (LookupError, UnicodeDecodeError):
            continue
    return body.decode("utf-8", "replace")


def render(url):
    chrome = shutil.which("google-chrome") or shutil.which("chromium")
    if not chrome:
        return None
    r = subprocess.run([chrome, "--headless=new", "--no-sandbox", "--disable-gpu", f"--user-agent={UA}",
                        "--virtual-time-budget=8000", "--dump-dom", url],
                       capture_output=True, timeout=90)
    return r.stdout.decode("utf-8", "replace") if r.returncode == 0 else None


def excerpt(text, context=3):
    lines = text.split("\n")
    keep = set()
    for i, line in enumerate(lines):
        if KEYWORDS.search(line):
            keep.update(range(max(0, i - context), min(len(lines), i + context + 1)))
    # A plan follows a kolęda heading: keep going until a run of menu-like lines (short, no digits).
    for i in sorted(keep.copy()):
        j, menu = i + 1, 0
        while j < len(lines) and j - i < 600 and menu < 6:
            line = lines[j]
            if FOOTER.search(line):
                break
            menu = menu + 1 if line and len(line) < 40 and not re.search(r"\d", line) else (menu if not line else 0)
            keep.add(j)
            j += 1
    out, last = [], -2
    for i in sorted(keep):
        if i != last + 1:
            out.append("...")
        out.append(lines[i])
        last = i
    return "\n".join(out).strip() + "\n" if out else ""


def kind_of(url):
    path = urllib.parse.urlparse(url).path.lower()
    for ext, kind in DOC_EXT.items():
        if path.endswith(ext):
            return kind
    return "page"


def pdf_to_text(pdf, folder):
    txt = pdf.with_suffix(".txt")
    subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], capture_output=True)
    if txt.exists() and len(txt.read_text(errors="replace").strip()) > 40:
        return txt.name
    # A scan: render the first pages to images for visual reading.
    subprocess.run(["pdftoppm", "-png", "-r", "110", "-l", "6", str(pdf), str(folder / pdf.stem)],
                   capture_output=True)
    return [p.name for p in sorted(folder.glob(pdf.stem + "*.png"))]


def fetch_page(url, folder, use_render, depth, same_site):
    folder.mkdir(parents=True, exist_ok=True)
    status, final, headers, body = get(url)
    ctype = headers.get("Content-Type", "") if headers else ""
    info = {"url": url, "final_url": final, "status": status, "content_type": ctype,
            "fetched": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    if status == 0 or status >= 400:
        info["error"] = body[:300].decode("utf-8", "replace")
    if kind_of(final) != "page" or "pdf" in ctype or ctype.startswith("image/"):
        return save_file(final, body, ctype, folder, info)

    doc = decode(body, headers) if body else ""
    parser = Extractor(final)
    parser.feed(doc)
    text = parser.text()
    if use_render and (len(text) < 400 or not KEYWORDS.search(text) or status >= 400):
        dom = render(url)
        if dom:
            doc, info["rendered"] = dom, True
            parser = Extractor(final)
            parser.feed(doc)
            text = parser.text()

    (folder / "page.html").write_text(doc)
    (folder / "page.txt").write_text(text)
    ex = excerpt(text)
    (folder / "excerpt.txt").write_text(ex)

    seen, links = set(), []
    for link in parser.links:
        if link["url"] in seen:
            continue
        seen.add(link["url"])
        link["kind"] = kind_of(link["url"])
        link["relevant"] = bool(LINK_KEYWORDS.search(link["text"] + " " + urllib.parse.unquote(link["url"])))
        links.append(link)
    (folder / "links.json").write_text(json.dumps(links, ensure_ascii=False, indent=1))

    info.update(hash_and_hints(folder, text, ex))
    files = []
    if depth > 0:
        host = urllib.parse.urlparse(final).netloc
        for link in links:
            if not link["relevant"] and link["kind"] == "page":
                continue
            if link["kind"] == "image" and not link["relevant"]:
                continue
            if link["kind"] == "page" and same_site and urllib.parse.urlparse(link["url"]).netloc != host:
                continue
            sub = folder / "files" / slug(urllib.parse.urlparse(link["url"]).path + "-" + link["text"])[:60]
            files.append(fetch_page(link["url"], sub, use_render, depth - 1, same_site))
            if len(files) >= 25:
                break
    info["files"] = [str(Path(f["folder"]).relative_to(folder)) for f in files]
    info["folder"] = str(folder)
    (folder / "meta.json").write_text(json.dumps(info, ensure_ascii=False, indent=1))
    return info


def save_file(url, body, ctype, folder, info):
    kind = kind_of(url)
    if kind == "page":
        kind = "pdf" if "pdf" in ctype else "image"
    name = Path(urllib.parse.unquote(urllib.parse.urlparse(url).path)).name or "file"
    if kind == "pdf" and not name.lower().endswith(".pdf"):
        name += ".pdf"
    path = folder / slug(Path(name).stem)
    path = path.with_suffix(Path(name).suffix.lower() or ".bin")
    path.write_bytes(body)
    info["file"] = path.name
    if kind == "pdf":
        info["text"] = pdf_to_text(path, folder)
        if isinstance(info["text"], str):
            text = (folder / info["text"]).read_text(errors="replace")
            ex = excerpt(text)
            (folder / "excerpt.txt").write_text(ex)
            info.update(hash_and_hints(folder, text, ex))
    else:
        info["hash"] = hashlib.sha256(body).hexdigest()[:16]
    info["folder"] = str(folder)
    (folder / "meta.json").write_text(json.dumps(info, ensure_ascii=False, indent=1))
    return info


def hash_and_hints(folder, text, ex):
    digest = hashlib.sha256(text.encode()).hexdigest()[:16]
    old = folder / ".previous_hash"
    changed = not old.exists() or old.read_text() != digest
    old.write_text(digest)
    return {"hash": digest, "changed": changed, "chars": len(text), "excerpt_chars": len(ex),
            "visit_mentions": len(KEYWORDS.findall(text)), "season_2026_27": bool(SEASON.search(text))}


def fresh(folder, max_age_hours):
    meta = folder / "meta.json"
    if not meta.exists():
        return False
    fetched = json.loads(meta.read_text()).get("fetched")
    age = datetime.now(timezone.utc) - datetime.fromisoformat(fetched)
    return age.total_seconds() < max_age_hours * 3600


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("urls", nargs="*")
    ap.add_argument("--list", help='JSON list of {"id", "visit_url" or "website"}')
    ap.add_argument("--out", required=True)
    ap.add_argument("--depth", type=int, default=1, help="follow relevant links this deep (default 1)")
    ap.add_argument("--render", action="store_true", help="render JS pages with headless Chrome when needed")
    ap.add_argument("--any-site", action="store_true", help="follow relevant links to other sites too")
    ap.add_argument("--max-age-hours", type=float, default=12)
    args = ap.parse_args()

    jobs = [(slug(urllib.parse.urlparse(u).netloc + urllib.parse.urlparse(u).path), u) for u in args.urls]
    if args.list:
        for p in json.load(open(args.list)):
            url = p.get("visit_url") or p.get("website")
            if url:
                jobs.append((p["id"], url))
    out = Path(args.out)
    index = []
    for i, (name, url) in enumerate(jobs, 1):
        folder = out / name
        if fresh(folder, args.max_age_hours):
            info = json.loads((folder / "meta.json").read_text())
            info["cached"] = True
        else:
            if folder.exists():
                for child in folder.iterdir():
                    if child.name != ".previous_hash":
                        shutil.rmtree(child) if child.is_dir() else child.unlink()
            info = fetch_page(url, folder, args.render, args.depth, not args.any_site)
        index.append({"id": name, "url": url, "status": info.get("status"), "changed": info.get("changed"),
                      "season_2026_27": info.get("season_2026_27"), "excerpt_chars": info.get("excerpt_chars"),
                      "files": len(info.get("files", []))})
        print(f"[{i}/{len(jobs)}] {name} {info.get('status')} excerpt={info.get('excerpt_chars')} "
              f"season={info.get('season_2026_27')} files={len(info.get('files', []))}", file=sys.stderr)
    (out / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
