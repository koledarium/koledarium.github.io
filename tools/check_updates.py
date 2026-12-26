#!/usr/bin/env python3
"""Check all parish websites for new or changed kolęda dates.

Downloads the page of every parish in data/parishes.json with tools/fetch_pages.py
(GET only, with change detection) and lists the parishes whose kolęda content changed
since it was last analysed, most important first:

  1. new_plan      - no plan in the data, but the page now mentions the 2026/2027 season,
  2. plan_changed  - the parish has a plan and its kolęda content changed
                     (e.g. the next week of visits was published),
  3. changed       - other kolęda content changed,
  4. unreachable   - the page could not be downloaded.

Output in the cache folder: report.md (Polish summary), to_check.json and, with
--batches N, batches/batch-NN.json for splitting the reading work.

After the listed parishes have been read and the data updated, record their current
state so the next run only reports newer changes:

  python3 tools/check_updates.py --done ID [ID ...]    # or --done all

The first run has nothing to compare with; run it with --baseline to record the
current state of every page as analysed.

Usage: python3 tools/check_updates.py [--cache DIR] [--jobs 16] [--batches N] [--baseline]
"""
import argparse
import json
import subprocess
import sys
from datetime import date
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
DATA = TOOLS.parent / "data"
DEFAULT_CACHE = Path.home() / ".cache" / "koledarium" / "pages"
ORDER = ["new_plan", "plan_changed", "changed", "unreachable"]
TITLES = {
    "new_plan": "Prawdopodobnie nowy plan (parafia bez planu w danych)",
    "plan_changed": "Zmiana w planie (parafia ma plan w danych)",
    "changed": "Inne zmiany treści o kolędzie",
    "unreachable": "Strona niedostępna",
}


def fetch(cache, jobs, extra):
    cmd = [sys.executable, str(TOOLS / "fetch_pages.py"), "--list", str(DATA / "parishes.json"),
           "--out", str(cache), "--jobs", str(jobs), "--render", *extra]
    subprocess.run(cmd, check=True)


def plan_range(parish):
    if not parish.get("plan"):
        return None
    rng = json.loads((DATA / parish["plan"]).read_text()).get("range") or {}
    return f"{rng.get('from', '?')}..{rng.get('to', '?')}"


def classify(entry, parish, analyzed):
    status = entry.get("status")
    if not entry.get("fingerprint") or not status or status >= 400:
        return "unreachable"
    if entry["fingerprint"] == analyzed.get(entry["id"]):
        return None
    if parish.get("status") == "plan_published":
        return "plan_changed"
    return "new_plan" if entry.get("season_2026_27") else "changed"


def report(cache, batches):
    parishes = json.loads((DATA / "parishes.json").read_text())["parishes"]
    index = json.loads((cache / "index.json").read_text())
    analyzed_path = cache / "analyzed.json"
    analyzed = json.loads(analyzed_path.read_text()) if analyzed_path.exists() else {}
    rows = []
    for entry in index:
        parish = parishes.get(entry["id"])
        if not parish:
            continue
        kind = classify(entry, parish, analyzed)
        if kind:
            rows.append({"id": entry["id"], "kind": kind, "name": parish["name"], "status": parish.get("status"),
                         "url": entry["url"], "website": parish.get("website"), "plan": parish.get("plan"),
                         "plan_range": plan_range(parish), "season_2026_27": entry.get("season_2026_27"),
                         "pages": str(cache / entry["id"])})
    rows.sort(key=lambda r: (ORDER.index(r["kind"]), r["name"]))
    (cache / "to_check.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1))

    lines = [f"# Sprawdzenie stron parafii – {date.today().isoformat()}", "",
             f"Sprawdzono {len(index)} stron. Do przejrzenia: "
             f"{sum(r['kind'] != 'unreachable' for r in rows)}, niedostępnych: "
             f"{sum(r['kind'] == 'unreachable' for r in rows)}.", ""]
    for kind in ORDER:
        group = [r for r in rows if r["kind"] == kind]
        if not group:
            continue
        lines += [f"## {TITLES[kind]} ({len(group)})", ""]
        for r in group:
            extra = f" – plan {r['plan_range']}" if r["plan_range"] else ""
            lines.append(f"- `{r['id']}` {r['name']}{extra}: {r['url']}")
        lines.append("")
    (cache / "report.md").write_text("\n".join(lines))

    if batches:
        work = [r for r in rows if r["kind"] != "unreachable"]
        folder = cache / "batches"
        folder.mkdir(exist_ok=True)
        for old in folder.glob("batch-*.json"):
            old.unlink()
        for n in range(min(batches, len(work))):
            (folder / f"batch-{n + 1:02d}.json").write_text(
                json.dumps(work[n::batches], ensure_ascii=False, indent=1))
    counts = {k: sum(r["kind"] == k for r in rows) for k in ORDER}
    print(f"{counts} – raport: {cache / 'report.md'}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cache", type=Path, default=DEFAULT_CACHE, help=f"page cache (default {DEFAULT_CACHE})")
    ap.add_argument("--jobs", type=int, default=16, help="sites fetched in parallel")
    ap.add_argument("--batches", type=int, default=0, help="split the parishes to check into N batch files")
    ap.add_argument("--baseline", action="store_true", help="record the downloaded state as analysed")
    ap.add_argument("--done", nargs="+", metavar="ID", help='record these parishes (or "all") as analysed and exit')
    ap.add_argument("--report-only", action="store_true", help="rebuild the report from the last download")
    args = ap.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    mark = [sys.executable, str(TOOLS / "fetch_pages.py"), "--out", str(args.cache), "--mark-analyzed"]
    if args.done:
        subprocess.run(mark + args.done, check=True)
        report(args.cache, 0)
        return
    if not args.report_only:
        fetch(args.cache, args.jobs, ["--max-age-hours", "1"])
    if args.baseline:
        subprocess.run(mark + ["all"], check=True)
    report(args.cache, args.batches)


if __name__ == "__main__":
    main()
