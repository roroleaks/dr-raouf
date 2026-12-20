#!/usr/bin/env python3
"""
Auto-update public/publications.html with new ORCID publications.

Queries the ORCID Public API for every work registered on the profile,
deduplicates against publications already present on the page (by DOI,
URL, or fuzzy title) and injects any genuinely new work into the top of
the list. Stats counters, result counts and the footer "Updated" date
are recomputed afterwards. The file is written only when something changed,
so the GitHub Actions workflow commits only real updates.

Stdlib only. Designed to run in GitHub Actions:
    python scripts/update_publications.py

Environment / arguments:
    ORCID_ID   ORCID iD of the researcher (default 0009-0001-4841-1656)
    --file     path to the page to update (default public/publications.html)
"""

import calendar
import difflib
import html as html_mod
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_ORCID = "0009-0001-4841-1656"
DEFAULT_PAGE = "public/publications.html"
ORCID_API = "https://pub.orcid.org/v3.0"
UA = "dr-raouf-publications-bot/1.0 (mailto:raouf66@gmail.com)"

TYPE_MAP = {
    "journal-article": "journal-article",
    "preprint": "preprint",
    "conference-paper": "conference-paper",
    "conference-abstract": "conference-paper",
    "software": "software",
    "dataset": "other",
    "report": "other",
    "book": "other",
    "book-chapter": "other",
    "other": "other",
}

TYPE_LABELS = {
    "journal-article": "Journal Article",
    "preprint": "Preprint",
    "conference-paper": "Conference Paper",
    "other": "Article / Report",
    "software": "Software / Code",
}

LEADING_JUNK = [
    r"^untitled\s+",
    r"^title:\s*",
    r"^review article copyright © all rights are reserved by raouf roshdy\s*",
    r"^review article copyright all rights are reserved by raouf roshdy\s*",
]


def http_get_json(url: str, timeout: int = 30):
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def norm(text: str) -> str:
    """Aggressive normalization used for all matching."""
    s = html_mod.unescape(text or "").lower()
    for pattern in LEADING_JUNK:
        s = re.sub(pattern, "", s)
    s = s.replace("&", " ")
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def clean_doi(doi: str) -> str:
    d = (doi or "").strip().lower()
    d = re.sub(r"^https?://(dx\.)?doi\.org/", "", d)
    d = re.sub(r"\.v\d+$", "", d)
    return d


def display_title(raw: str) -> str:
    s = html_mod.unescape(raw or "").strip()
    s = re.sub(r"^(Untitled|Title)\s*[:\-]\s*", "", s, flags=re.I)
    s = re.sub(
        r"^Review Article Copyright © All rights are reserved by Raouf Roshdy\s*",
        "", s, flags=re.I,
    )
    s = re.sub(r"(?<!\s)\(", " (", s)  # "Clinical Research(BSCR)" -> "Clinical Research (BSCR)"
    s = re.sub(r"\s{2,}", " ", s).strip()
    return s


def clean_journal(raw: str) -> str:
    s = html_mod.unescape(raw or "").strip()
    s = re.sub(r"(?<!\s)\(", " (", s)
    return re.sub(r"\s{2,}", " ", s).strip()


def pick_summary(group: dict):
    summaries = group.get("work-summary") or []
    best, best_score = None, (-1, -1)
    for s in summaries:
        ext = (s.get("external-ids") or {}).get("external-id") or []
        has_self_doi = any(
            e.get("external-id-type") == "doi" and e.get("relationship") == "self" for e in ext
        )
        score = (2 if has_self_doi else 0, len((s.get("title", {}).get("title") or {}).get("value") or ""))
        if score > best_score:
            best, best_score = s, score
    return best


def parse_orcid_works(data: dict):
    works = []
    for group in data.get("group") or []:
        s = pick_summary(group)
        if not s:
            continue
        title = ((s.get("title") or {}).get("title") or {}).get("value") or ""
        if not title.strip():
            continue
        jtitle = ((s.get("journal-title") or {}).get("value")) or ""
        pdate = s.get("publication-date") or {}
        year = ((pdate.get("year") or {}).get("value")) or ""
        month = ((pdate.get("month") or {}).get("value")) or ""
        ext = (s.get("external-ids") or {}).get("external-id") or []
        all_dois = [clean_doi(e.get("external-id-value", "")) for e in ext if e.get("external-id-type") == "doi"]
        self_dois = [
            clean_doi(e.get("external-id-value", ""))
            for e in ext
            if e.get("external-id-type") == "doi" and e.get("relationship") == "self"
        ]
        primary_doi = (self_dois or all_dois or [""])[0]
        url = ((s.get("url") or {}).get("value")) or ""
        orcid_type = (s.get("type") or "other").lower()
        works.append({
            "title_raw": title,
            "title": display_title(title),
            "type": TYPE_MAP.get(orcid_type, "other"),
            "year": year if year.isdigit() else "",
            "month": month if month.isdigit() else "",
            "doi": primary_doi,
            "dois": sorted({d for d in all_dois if d}),
            "journal": clean_journal(jtitle),
            "url": url.strip(),
            "put_code": s.get("put-code"),
        })
    return works


def fuzzy(a: str, b: str) -> float:
    return difflib.SequenceMatcher(None, a, b).ratio()


def matches_page(work: dict, page_dois: set, page_urls: set, page_titles: list) -> bool:
    if any(d in page_dois for d in work["dois"]):
        return True
    if work["url"]:
        u = work["url"].strip().lower().rstrip("/")
        if u in page_urls:
            return True
    t = norm(work["title_raw"])
    if not t:
        return False
    for existing in page_titles:
        if not existing:
            continue
        if fuzzy(t, existing) >= 0.78:
            return True
        if min(len(t), len(existing)) >= 25 and (t in existing or existing in t):
            return True
    return False


def merge_orcid_duplicates(works: list) -> list:
    """Collapse ORCID entries that are the same work (shared DOI / same title)."""
    kept = []
    for w in works:
        twin = None
        for k in kept:
            if w["dois"] and set(w["dois"]) & set(k["dois"]):
                twin = k
                break
            ta, tb = norm(w["title_raw"]), norm(k["title_raw"])
            if ta and tb and (ta == tb or fuzzy(ta, tb) >= 0.85):
                twin = k
                break
        if twin is None:
            kept.append(dict(w))
        else:
            twin["dois"] = sorted(set(twin["dois"]) | set(w["dois"]))
            if not twin["doi"] and w["doi"]:
                twin["doi"] = w["doi"]
            if not twin["journal"] and w["journal"]:
                twin["journal"] = w["journal"]
            if not twin["url"] and w["url"]:
                twin["url"] = w["url"]
            if not twin["year"] and w["year"]:
                twin["year"], twin["month"] = w["year"], w["month"]
    return kept


def parse_page(html: str):
    entry_re = re.compile(r'<article class="pub-entry"[^>]*>.*?</article>', re.S)
    doi_re = re.compile(r'doi\.org/([^"\'<\s)]+)')
    span_doi_re = re.compile(r'<span class="doi">\s*DOI:\s*([^<]+)</span>')
    title_re = re.compile(r'<h3 class="pub-title">(.*?)</h3>', re.S)
    href_re = re.compile(r'<a [^>]*href="([^"]+)"', re.I)

    dois, urls, titles, entries = set(), set(), [], []
    for block in entry_re.findall(html):
        for m in doi_re.findall(block):
            dois.add(clean_doi(m))
        for m in span_doi_re.findall(block):
            dois.add(clean_doi(m))
        for m in href_re.findall(block):
            u = m.strip().lower().rstrip("/")
            if u.startswith("http"):
                urls.add(u)
        for m in title_re.findall(block):
            titles.append(norm(m))
    return {"dois": dois, "urls": urls, "titles": titles, "entry_blocks": entry_re.findall(html)}


def year_display(work: dict) -> str:
    if work["year"] and work["month"]:
        return f"{work['year']}-{int(work['month']):02d}"
    if work["year"]:
        return work["year"]
    return "n.d."


def build_entry(work: dict) -> str:
    t = work["type"]
    label = TYPE_LABELS.get(t, TYPE_LABELS["other"])
    title = html_mod.escape(work["title"], quote=False)
    venue = html_mod.escape(work.get("journal", ""), quote=False)
    doi = html_mod.escape(work["doi"], quote=False)
    url = work["url"] or (f"https://doi.org/{doi}" if doi else "")
    yd = year_display(work)
    arrow = "\u2197"  # ↗

    links = []
    if url:
        links.append(
            f'<a class="pub-link primary" href="{html_mod.escape(url, quote=True)}" '
            f'target="_blank" rel="noopener">Publication {arrow}</a>'
        )
    if doi and doi not in url:
        links.append(
            f'<a class="pub-link" href="https://doi.org/{doi}" '
            f'target="_blank" rel="noopener">DOI {arrow}</a>'
        )
    search = " ".join(
        [work["title"], venue, work["doi"], label, yd, work.get("journal", "")]
    ).lower()

    lines = [
        f'    <article class="pub-entry" data-type="{t}" data-year="{work["year"]}">',
        '      <div class="pub-num">0</div>',
        '      <div class="pub-body">',
        '        <div class="pub-meta-top">',
        f'          <span class="badge type-badge type-{t}">{label}</span>',
        f'          <span class="year-badge">{yd}</span>',
        '        </div>',
        f'        <h3 class="pub-title">{title}</h3>',
    ]
    if venue:
        lines.append(f'        <div class="pub-venue">{venue}</div>')
    if links:
        lines.append(f'        <div class="pub-links">{" ".join(links)}</div>')
    if doi:
        lines.append(f'        <span class="doi">DOI: {doi}</span>')
    lines.append(f'        <span class="search-text" hidden>{html_mod.escape(search, quote=False)}</span>')
    lines.append('      </div>')
    lines.append('    </article>')
    return "\n".join(lines)


def crossref_venue(work: dict):
    """Fill in a missing journal name from Crossref metadata (best effort)."""
    if work.get("journal") or not work.get("doi"):
        return
    try:
        data = http_get_json(f"https://api.crossref.org/works/{work['doi']}", timeout=15)
        container = ((data.get("message") or {}).get("container-title") or [None])[0]
        if container:
            work["journal"] = str(container).strip()
    except Exception as exc:  # non-fatal
        print(f"  ! Crossref lookup failed for {work['doi']}: {exc}")


def insert_new_entries(html: str, blocks: list) -> str:
    anchor = '<div class="pub-list" id="pubList">'
    idx = html.find(anchor)
    if idx == -1:
        raise RuntimeError("Could not find #pubList anchor in publications.html")
    insert_at = idx + len(anchor)
    return html[:insert_at] + "\n\n" + "\n\n".join(blocks) + "\n" + html[insert_at:].lstrip("\n")


def renumber(html: str) -> str:
    counter = {"n": 0}

    def sub(_m):
        counter["n"] += 1
        return f'<div class="pub-num">{counter["n"]}</div>'

    return re.sub(r'<div class="pub-num">\d+</div>', sub, html)


def update_stats(html: str) -> str:
    entries = re.findall(r'<article class="pub-entry"([^>]*)>', html)
    types = []
    years = []
    for attrs in entries:
        m = re.search(r'data-type="([^"]*)"', attrs)
        types.append(m.group(1) if m else "other")
        y = re.search(r'data-year="([^"]*)"', attrs)
        if y and y.group(1).isdigit():
            years.append(int(y.group(1)))
    total = len(types)
    counts = {
        "Publications": str(total),
        "Journal Articles": str(types.count("journal-article")),
        "Preprints": str(types.count("preprint")),
        "Reports &amp; Conference": str(types.count("other") + types.count("conference-paper")),
    }
    for label, value in counts.items():
        pattern = re.compile(
            r'(<div class="stat-num">)[^<]*(</div><div class="stat-label">' + re.escape(label) + r"</div>)"
        )
        html, n = pattern.subn(r"\g<1>" + value + r"\g<2>", html)
        if n == 0:
            print(f"  ! stats label not found: {label}")
    if years:
        range_html = f"{min(years)}\u2013{max(years)}"
        pattern = re.compile(r'(<div class="stat-num">)[^<]*(</div><div class="stat-label">Active Years</div>)')
        html, n = pattern.subn(r"\g<1>" + range_html + r"\g<2>", html)
        if n == 0:
            print("  ! stats label not found: Active Years")
    # "Showing X of Y publications"
    html = re.sub(
        r'(<b id="countNum">)[^<]*(</b> of <span id="countTotal">)[^<]*(</span>)',
        r"\g<1>" + str(total) + r"\g<2>" + str(total) + r"\g<3>",
        html,
    )
    return html


def update_footer_date(html: str) -> str:
    now = datetime.now(timezone.utc)
    stamp = f"Updated {calendar.month_name[now.month]} {now.year}"
    return re.sub(r"Deduplicated · Updated \w+ \d{4}", f"Deduplicated · {stamp}", html)


def main() -> int:
    orcid = sys.argv[sys.argv.index("--orcid") + 1] if "--orcid" in sys.argv else __import__("os").environ.get("ORCID_ID", DEFAULT_ORCID)
    page_path = Path(sys.argv[sys.argv.index("--file") + 1]) if "--file" in sys.argv else Path(DEFAULT_PAGE)

    print(f"Fetching ORCID works for {orcid} ...")
    try:
        data = http_get_json(f"{ORCID_API}/{orcid}/works")
    except Exception as exc:
        print(f"FATAL: ORCID API request failed: {exc}")
        return 1

    works = merge_orcid_duplicates(parse_orcid_works(data))
    if not works:
        print("FATAL: ORCID profile returned no works (unexpected).")
        return 1
    print(f"  {len(works)} distinct works on ORCID")

    html = page_path.read_text(encoding="utf-8")
    page = parse_page(html)
    print(f"  {len(page['entry_blocks'])} entries currently on the page")

    new_works = [w for w in works if not matches_page(w, page["dois"], page["urls"], page["titles"])]
    if not new_works:
        print("No new publications found. Page is already up to date.")
        return 0

    print(f"{len(new_works)} new publication(s):")
    for w in new_works:
        print(f"  + [{w['type']}] {w['title'][:90]}")

    for w in new_works:
        crossref_venue(w)

    new_works.sort(key=lambda w: (w["year"], w["month"]), reverse=True)
    blocks = [build_entry(w) for w in new_works]
    html = insert_new_entries(html, blocks)
    html = renumber(html)
    html = update_stats(html)
    html = update_footer_date(html)

    page_path.write_text(html, encoding="utf-8")
    print(f"Wrote {page_path} ({len(new_works)} added, {len(page['entry_blocks']) + len(new_works)} total)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
