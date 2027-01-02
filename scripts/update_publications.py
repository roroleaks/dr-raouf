#!/usr/bin/env python3
"""
Auto-update public/publications.html with new publications and apps.

Reads three public sources: the ORCID profile, Zenodo records that carry the
same ORCID iD, and Zenodo software released from the GitHub account (through
DataCite). Works already on the page (same DOI, URL, or fuzzy title) are
skipped. Papers go to #pubList and software to #softwareList; both are sorted
newest first. Counters and the footer "Updated" date are recomputed. The file
is written only when something changed, so the workflow commits only real
updates.

Stdlib only. Designed to run in GitHub Actions:
    python scripts/update_publications.py

Environment / arguments:
    ORCID_ID   ORCID iD of the researcher (default 0009-0001-4841-1656)
    GITHUB_OWNER  GitHub account whose Zenodo software is listed (default roroleaks)
    --file     path to the page to update (default public/publications.html)
"""

import calendar
import difflib
import html as html_mod
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_ORCID = "0009-0001-4841-1656"
DEFAULT_GITHUB_OWNER = "roroleaks"
DEFAULT_PAGE = "public/publications.html"
ORCID_API = "https://pub.orcid.org/v3.0"
DATACITE_API = "https://api.datacite.org/dois"
ZENODO_API = "https://zenodo.org/api/records"
UA = "publications-sync-bot/1.0"

TYPE_MAP = {
    "journal-article": "journal-article",
    "preprint": "preprint",
    "conference-paper": "conference-paper",
    "conference-abstract": "conference-paper",
    "conference-poster": "poster",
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
    "poster": "Poster",
    "registration": "Study Registration",
    "other": "Article / Report",
    "software": "Software / Code",
}

# Zenodo resource types ("type/subtype", then "type") to page types.
ZENODO_TYPES = {
    "publication/article": "journal-article",
    "publication/journal": "journal-article",
    "publication/preprint": "preprint",
    "publication/conferencepaper": "conference-paper",
    "poster": "poster",
    "software": "software",
}

# DOI prefixes of repositories (Zenodo, Figshare, ResearchGate, OSF), not journals.
REPOSITORY_DOI = re.compile(r"^10\.(5281|6084|13140|17605)/")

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


def is_figshare(value) -> bool:
    """Figshare closed the account, so its links and DOIs are dead."""
    return bool(re.search(r"figshare|(^|/)10\.6084/", str(value or ""), re.I))


def without_figshare(group: dict) -> dict:
    """Drop Figshare DOIs, and records that point nowhere else."""
    kept = []
    for s in group.get("work-summary") or []:
        ext = (s.get("external-ids") or {}).get("external-id") or []
        live = [e for e in ext if not is_figshare(e.get("external-id-value"))]
        if is_figshare((s.get("url") or {}).get("value")) or (ext and not live):
            continue
        s = {**s, "external-ids": {"external-id": live}}
        journal = (s.get("journal-title") or {}).get("value") or ""
        # ResearchGate gives its uploads the journal name "Unpublished".
        if is_figshare(journal) or journal.strip().lower() == "unpublished":
            s["journal-title"] = None
        kept.append(s)
    return {**group, "work-summary": kept}


# Still on ORCID, but replaced by the narrative overview of the same subject.
REPLACED_WORK = re.compile(
    r"role of artificial intelligence in infertility management: a systematic review", re.I
)


def parse_orcid_works(data: dict):
    works = []
    for group in data.get("group") or []:
        group = without_figshare(group)
        s = pick_summary(group)
        if not s:
            continue
        title = ((s.get("title") or {}).get("title") or {}).get("value") or ""
        if not title.strip() or REPLACED_WORK.search(title):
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


def parse_zenodo_works(data: dict, orcid: str) -> list:
    works = []
    for record in (data.get("hits") or {}).get("hits") or []:
        meta = record.get("metadata") or {}
        if not any(c.get("orcid") == orcid for c in meta.get("creators") or []):
            continue
        rtype = meta.get("resource_type") or {}
        kind = rtype.get("type") or ""
        date = (meta.get("publication_date") or "").split("-")
        dois = [clean_doi(d) for d in (record.get("conceptdoi"), record.get("doi")) if d]
        venue = (meta.get("journal") or meta.get("meeting") or {}).get("title") or ""
        works.append({
            "title_raw": meta.get("title") or "",
            "title": display_title(meta.get("title") or ""),
            "type": ZENODO_TYPES.get(f"{kind}/{rtype.get('subtype')}", ZENODO_TYPES.get(kind, "other")),
            "year": date[0] if date[0].isdigit() else "",
            "month": date[1] if len(date) > 1 else "",
            "doi": dois[0] if dois else "",
            "dois": dois,
            "journal": clean_journal(venue) or "Zenodo",
            "url": "",
        })
    # A paper and its poster can share a title: keep the paper as the main record.
    works.sort(key=lambda w: w["type"] == "poster")
    return [w for w in works if w["title"]]


def parse_datacite_software(data: dict, owner: str) -> list:
    """One entry per GitHub repository, from its newest release."""
    newest = {}
    for item in data.get("data") or []:
        a = item.get("attributes") or {}
        title = ((a.get("titles") or [{}])[0]).get("title") or ""
        if not title.lower().startswith(f"{owner.lower()}/"):
            continue
        dates = {d.get("dateType"): d.get("date") or "" for d in a.get("dates") or []}
        date = dates.get("Issued") or str(a.get("publicationYear") or "")
        doi = clean_doi(a.get("doi", ""))
        key = repo_key(title)
        if key not in newest or (date, doi) > (newest[key]["date"], newest[key]["doi"]):
            newest[key] = {"date": date, "doi": doi, "title": title}
    works = []
    for sw in newest.values():
        parts = sw["date"].split("-")
        works.append({
            "title_raw": sw["title"], "title": sw["title"], "type": "software",
            "year": parts[0], "month": parts[1] if len(parts) > 1 else "",
            "doi": sw["doi"], "dois": [sw["doi"]], "journal": "Zenodo", "url": "",
        })
    return works


def repo_key(title: str) -> str:
    """'roroleaks/AIFV: ver2.1' -> 'roroleaks/aifv', so new releases are not new entries."""
    return html_mod.unescape(title).split(":")[0].strip().lower()


def fetch_optional(name: str, url: str) -> dict:
    """Zenodo and DataCite are extras: if one is down, ORCID still updates the page."""
    try:
        return http_get_json(url)
    except Exception as exc:
        print(f"  ! {name} lookup failed, skipped this time: {exc}")
        return {}


def correct_type(work: dict) -> None:
    """Deposits in a repository are not journal articles unless a journal is named."""
    if (
        work["type"] == "journal-article"
        and work["journal"].lower() in ("", "zenodo", "figshare")
        and (not work["doi"] or REPOSITORY_DOI.match(work["doi"]))
    ):
        work["type"] = "other"
    if not work["journal"]:
        work["journal"] = "ResearchGate" if work["doi"].startswith("10.13140/") else ""


def fuzzy(a: str, b: str) -> float:
    return difflib.SequenceMatcher(None, a, b).ratio()


def matches_page(work: dict, page_dois: set, page_urls: set, page_titles: list, page_repos: set) -> bool:
    if work["type"] == "software" and repo_key(work["title_raw"]) in page_repos:
        return True
    if any(d in page_dois for d in work["dois"]):
        return True
    if work["url"]:
        u = work["url"].strip().lower().rstrip("/")
        if u in page_urls:
            return True
    if work["type"] == "software":
        return False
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
            if "software" in (w["type"], k["type"]):
                continue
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

    dois, urls, titles, repos = set(), set(), [], set()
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
            if 'data-type="software"' in block:
                repos.add(repo_key(m))
            else:
                titles.append(norm(m))
    return {"repos": repos, "dois": dois, "urls": urls, "titles": titles, "entry_blocks": entry_re.findall(html)}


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
    url = re.sub(r"^https?://(dx\.)?doi\.org/", "https://doi.org/", work["url"]) or (f"https://doi.org/{doi}" if doi else "")
    yd = year_display(work)
    arrow = "\u2197"  # ↗

    main_label = "Zenodo" if "10.5281/zenodo" in url else "Publication"
    links = []
    if url:
        links.append(
            f'<a class="pub-link primary" href="{html_mod.escape(url, quote=True)}" '
            f'target="_blank" rel="noopener">{main_label} {arrow}</a>'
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


ENTRY_RE = re.compile(r'<article class="pub-entry"[^>]*>.*?</article>', re.S)


def date_rank(block: str) -> int:
    """Newest first; a year without a month leads its year; undated entries go last."""
    m = re.search(r'year-badge">(\d{4})(?:-(\d{2}))?', block)
    return int(m.group(1)) * 100 + int(m.group(2) or 13) if m else 0


def rebuild_lists(html: str, new_blocks: list) -> str:
    """Sort every entry into its section, newest first, and renumber."""
    blocks = [b.strip() for b in new_blocks] + ENTRY_RE.findall(html)
    for list_id, is_software in (("pubList", False), ("softwareList", True)):
        section = re.compile(r'(<div class="pub-list" id="' + list_id + r'">)(?:\s*<article.*?</article>)*\s*(</div>)', re.S)
        chosen = [b for b in blocks if ('data-type="software"' in b) == is_software]
        chosen.sort(key=date_rank, reverse=True)
        numbered = [
            re.sub(r'<div class="pub-num">\d+</div>', f'<div class="pub-num">{n}</div>', b)
            for n, b in enumerate(chosen, 1)
        ]
        body = "".join(f"\n\n    {b}" for b in numbered)
        html, found = section.subn(lambda m: f"{m.group(1)}{body}\n\n  {m.group(2)}", html)
        if found != 1:
            raise RuntimeError(f"Could not find #{list_id} in the page")
    return html


def update_stats(html: str) -> str:
    entries = re.findall(r'<article class="pub-entry"([^>]*)>', html)
    apps = sum('data-type="software"' in attrs for attrs in entries)
    entries = [attrs for attrs in entries if 'data-type="software"' not in attrs]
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
        "Reports &amp; Conference": str(sum(types.count(t) for t in ("other", "presentation", "registration", "conference-paper", "poster"))),
        "Apps &amp; Software": str(apps),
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
    return re.sub(r'(<span id="countApps">)[^<]*(</span>)', r"\g<1>" + str(apps) + r"\g<2>", html)


def update_footer_date(html: str) -> str:
    now = datetime.now(timezone.utc)
    stamp = f"Updated {calendar.month_name[now.month]} {now.year}"
    return re.sub(r"Deduplicated · Updated \w+ \d{4}", f"Deduplicated · {stamp}", html)


def main() -> int:
    orcid = sys.argv[sys.argv.index("--orcid") + 1] if "--orcid" in sys.argv else os.environ.get("ORCID_ID", DEFAULT_ORCID)
    page_path = Path(sys.argv[sys.argv.index("--file") + 1]) if "--file" in sys.argv else Path(DEFAULT_PAGE)

    print(f"Fetching ORCID works for {orcid} ...")
    try:
        data = http_get_json(f"{ORCID_API}/{orcid}/works")
    except Exception as exc:
        print(f"FATAL: ORCID API request failed: {exc}")
        return 1

    orcid_works = parse_orcid_works(data)
    if not orcid_works:
        print("FATAL: ORCID profile returned no works (unexpected).")
        return 1

    owner = os.environ.get("GITHUB_OWNER", DEFAULT_GITHUB_OWNER)
    zenodo = fetch_optional("Zenodo", f"{ZENODO_API}?" + urllib.parse.urlencode(
        {"q": f'creators.orcid:"{orcid}"', "size": 25, "sort": "-publication_date"}))
    software = fetch_optional("DataCite", f"{DATACITE_API}?" + urllib.parse.urlencode(
        {"query": f"types.resourceTypeGeneral:Software AND titles.title:{owner}*", "page[size]": 200}))
    works = merge_orcid_duplicates(
        orcid_works + parse_zenodo_works(zenodo, orcid) + parse_datacite_software(software, owner)
    )
    print(f"  {len(works)} distinct works on ORCID and Zenodo")

    html = page_path.read_text(encoding="utf-8")
    page = parse_page(html)
    print(f"  {len(page['entry_blocks'])} entries currently on the page")

    new_works = [w for w in works if not matches_page(w, page["dois"], page["urls"], page["titles"], page["repos"])]
    print(f"{len(new_works)} new publication(s):")
    for w in new_works:
        print(f"  + [{w['type']}] {w['title'][:90]}")

    for w in new_works:
        crossref_venue(w)
        correct_type(w)

    updated = update_stats(rebuild_lists(html, [build_entry(w) for w in new_works]))
    if new_works:
        updated = update_footer_date(updated)
    if updated == html:
        print("Page is already up to date.")
        return 0
    html = updated

    page_path.write_text(html, encoding="utf-8")
    print(f"Wrote {page_path} ({len(new_works)} added, {len(page['entry_blocks']) + len(new_works)} total)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
