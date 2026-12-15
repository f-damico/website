#!/usr/bin/env python3
"""Update the Scholar snapshot and build the data for the Quarto coauthorship map."""

import argparse
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path
from urllib.error import URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / "scholar/snapshot.json"
SITE_DATA = ROOT / "assets/coauthors/data.json"
PROFILE_ID = "fcoliR8AAAAJ"
PROFILE_NAME = "Francesco D’Amico"
SCHOLAR = "https://scholar.google.com/citations"
SERPAPI = "https://serpapi.com/search.json"
PROFILE_ID_PATTERN = re.compile(r"[A-Za-z0-9_-]+")
YEAR_PATTERN = re.compile(r"\b(?:19|20)\d{2}\b")
INITIALS = re.compile(r"[A-Z]{1,3}\.?$")


def compact(text):
    folded = unicodedata.normalize("NFKD", text).casefold()
    return "".join(char for char in folded if char.isalnum())


def name_tokens(name):
    return re.findall(r"[^\W\d_]+(?:[’'\-][^\W\d_]+)*", name)


def signature(name):
    tokens = name_tokens(name)
    if len(tokens) < 2:
        return "", ""
    return tokens[0][0].casefold(), compact(tokens[-1])


def abbreviated(name):
    tokens = name_tokens(name)
    return len(tokens) < 2 or bool(INITIALS.fullmatch(tokens[0]))


def is_owner(name):
    return compact(name) in {"francescodamico", "fdamico"}


def year_of(value):
    match = YEAR_PATTERN.search(str(value or ""))
    return int(match.group()) if match else None


def load_json(path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def write_json(path, value):
    serialized = json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
    if path.exists() and path.read_text(encoding="utf-8") == serialized:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(serialized, encoding="utf-8")
    temporary.replace(path)


def read_bibliography():
    pandoc = ["quarto", "pandoc"] if shutil.which("quarto") else ["pandoc"]
    command = [*pandoc, "--from=biblatex", "--to=csljson", str(ROOT / "publications.bib")]
    result = subprocess.run(command, check=True, capture_output=True, text=True, encoding="utf-8")
    papers = []
    for record in json.loads(result.stdout):
        names = []
        for author in record.get("author", []):
            parts = (author.get(key, "") for key in ("given", "non-dropping-particle", "family", "suffix"))
            names.append(author.get("literal") or " ".join(part for part in parts if part))
        date_parts = record.get("issued", {}).get("date-parts", [[]])
        date = date_parts[0][0] if date_parts and date_parts[0] else None
        title = re.sub(r"</?(?:span|i|b|em|strong|sup|sub)\b[^>]*>", "", record["title"])
        papers.append({"title": title, "year": year_of(date), "authors": names, "bib_id": record["id"]})
    return papers


class ScholarAPI:
    def __init__(self, key):
        self.key = key
        self.requests = 0

    def get(self, engine, **params):
        query = urlencode({"engine": engine, "hl": "en", "api_key": self.key, **params})
        self.requests += 1
        try:
            with urlopen(f"{SERPAPI}?{query}", timeout=40) as response:
                payload = json.load(response)
        except URLError as error:
            status = getattr(error, "code", None)
            message = f"HTTP {status}" if status else "network error or timeout"
            raise RuntimeError(f"SerpApi request failed ({message}). Check the key, quota, and API status.") from None
        except (ValueError, TimeoutError):
            raise RuntimeError("SerpApi did not return valid JSON in time.") from None
        if not isinstance(payload, dict) or payload.get("error") or payload.get("search_metadata", {}).get("status") != "Success":
            raise RuntimeError("SerpApi reported an unsuccessful search. Check its dashboard for details.")
        return payload

    def author(self, author_id=PROFILE_ID, **params):
        return self.get("google_scholar_author", author_id=author_id, **params)

    def articles(self, author_id=PROFILE_ID):
        articles = {}
        start = 0
        profile = None
        while True:
            payload = self.author(author_id, num=100, start=start)
            if profile is None:
                profile = payload
            for row in payload.get("articles", []):
                citation_id = row.get("citation_id", "")
                if citation_id.startswith(f"{author_id}:") and row.get("title"):
                    articles[citation_id] = row
            next_page = payload.get("serpapi_pagination", {}).get("next")
            if not next_page:
                return profile, articles
            query = parse_qs(urlsplit(next_page).query)
            offset = (query.get("start") or query.get("cstart") or [""])[0]
            if not offset.isdecimal() or int(offset) <= start:
                raise RuntimeError("Scholar returned an invalid pagination offset.")
            start = int(offset)


def profile_url(author_id):
    return f"{SCHOLAR}?{urlencode({'user': author_id})}"


def photo_url(url, author_id):
    try:
        parsed = urlsplit(url or "")
    except ValueError:
        return ""
    # Google Scholar's stock icons are omitted, so they fall back to initials.
    if (parsed.scheme != "https" or parsed.netloc != "scholar.googleusercontent.com"
            or parsed.path != "/citations" or parse_qs(parsed.query).get("user") != [author_id]):
        return ""
    return url


def profile_record(row):
    name = row.get("name", "").strip()
    author_id = row.get("author_id", "")
    if name and PROFILE_ID_PATTERN.fullmatch(author_id):
        return {"name": name, "id": author_id, "photo": photo_url(row.get("thumbnail"), author_id)}
    return None


def paper_authors(value):
    if not isinstance(value, str) or "…" in value or "..." in value:
        return []
    return [name.strip() for name in re.split(r"[,;]", value) if name.strip()]


def scholarly_papers(api, article_rows):
    papers = []
    for citation_id, row in article_rows.items():
        citation = api.author(view_op="view_citation", citation_id=citation_id).get("citation", {})
        authors = paper_authors(citation.get("authors")) or paper_authors(row.get("authors"))
        if not authors:
            raise RuntimeError(f"Scholar did not return a usable author list for citation {citation_id}.")
        papers.append({
            "citation_id": citation_id,
            "title": citation.get("title") or row["title"],
            "year": year_of(citation.get("publication_date")) or year_of(row.get("year")),
            "authors": authors,
        })
    return papers


def exact_profiles(profiles):
    by_name = defaultdict(dict)
    for entry in profiles:
        by_name[compact(entry["name"])][entry["id"]] = entry
    return {key: next(iter(matches.values())) for key, matches in by_name.items() if len(matches) == 1}


def resolve_name(name, full_names):
    if not abbreviated(name):
        return name
    matches = full_names.get(signature(name), {})
    return next(iter(matches.values())) if len(matches) == 1 else name


def full_name_index(papers, profiles):
    full_names = defaultdict(dict)
    for name in [PROFILE_NAME, *(entry["name"] for entry in profiles),
                 *(name for paper in papers for name in paper["authors"])]:
        if not abbreviated(name):
            full_names[signature(name)][compact(name)] = name
    return full_names


def find_verified_profile(api, name, shared_titles):
    response = api.get("google_scholar_profiles", mauthors=name)
    candidates = {}
    for row in response.get("profiles", []):
        candidate = profile_record(row)
        if candidate and compact(candidate["name"]) == compact(name):
            candidates[candidate["id"]] = candidate
    verified = []
    for candidate in candidates.values():
        other = api.author(candidate["id"], num=100, start=0)
        other_titles = {compact(row.get("title", "")) for row in other.get("articles", [])}
        if shared_titles & other_titles:
            verified.append(candidate)
    return verified[0] if len(verified) == 1 else None


def refresh(api, old, bibliography):
    profile, article_rows = api.articles()
    if not article_rows:
        raise RuntimeError("Scholar returned no publications. The previous snapshot was kept.")
    papers = scholarly_papers(api, article_rows)
    colleagues = api.author(view_op="list_colleagues")
    entries = [*profile.get("co_authors", []), *colleagues.get("co_authors", [])]
    profiles = [entry for row in entries if (entry := profile_record(row))]
    direct_profiles = exact_profiles(profiles)
    full_names = full_name_index([*bibliography, *papers], profiles)
    works_by_person = defaultdict(set)
    display_names = {}
    for paper in [*bibliography, *papers]:
        for listed_name in paper["authors"]:
            name = resolve_name(listed_name, full_names)
            if is_owner(name) or abbreviated(name):
                continue
            key = compact(name)
            display_names[key] = name
            works_by_person[key].add(compact(paper["title"]))
    now = dt.date.today()
    lookups = {}
    for key, name in sorted(display_names.items()):
        if key in direct_profiles:
            continue
        cached = old.get("lookups", {}).get(key, {})
        if cached and (cached.get("profile") or cached.get("retry_after", "") > now.isoformat()):
            lookups[key] = cached
            continue
        try:
            found = find_verified_profile(api, name, works_by_person[key])
        except RuntimeError as error:
            # The required publication sync remains usable if optional photo lookups fail.
            print(f"Optional profile lookup for {name} failed: {error}", file=sys.stderr)
            if cached:
                lookups[key] = cached
            continue
        lookups[key] = {"profile": found} if found else {
            "profile": None, "retry_after": (now + dt.timedelta(days=60)).isoformat()
        }
    saved_profiles = {**{key: value["profile"] for key, value in lookups.items() if value.get("profile")},
                      **direct_profiles}
    for key, prior in old.get("profiles", {}).items():
        if key in display_names and key not in saved_profiles:
            saved_profiles[key] = prior
    owner_photo = photo_url(profile.get("author", {}).get("thumbnail"), PROFILE_ID)
    return {"papers": sorted(papers, key=lambda paper: paper["citation_id"]),
            "profiles": saved_profiles, "owner_photo": owner_photo, "lookups": lookups}


def build_map(bibliography, snapshot):
    profiles = snapshot.get("profiles", {})
    online = snapshot.get("papers", [])
    names = full_name_index([*bibliography, *online], profiles.values())
    by_title = {}
    # Prefer bibliography years and anchor links for works already on the website.
    for paper in bibliography:
        by_title[compact(paper["title"])] = paper.copy()
    for paper in online:
        key = compact(paper["title"])
        previous = by_title.get(key)
        if previous is None:
            by_title[key] = paper.copy()
        elif not previous.get("bib_id") and len(paper["authors"]) > len(previous["authors"]):
            by_title[key] = paper.copy()
    ordered = sorted(by_title.values(), key=lambda paper: (-(paper["year"] or 0), paper["title"].casefold()))
    people = {}
    papers = []
    for paper in ordered:
        bib_id = paper.get("bib_id")
        url = f"#ref-{bib_id}" if bib_id else f"{SCHOLAR}?{urlencode({'user': PROFILE_ID, 'view_op': 'view_citation', 'citation_for_view': paper['citation_id']})}"
        work = {"title": paper["title"], "year": paper["year"], "url": url, "scholar_only": not bib_id}
        papers.append(work)
        for listed_name in paper["authors"]:
            name = resolve_name(listed_name, names)
            if not name or is_owner(name):
                continue
            key = compact(name)
            profile = profiles.get(key, {})
            person = people.setdefault(key, {"name": profile.get("name", name), "papers": [],
                                             "photo": profile.get("photo", ""),
                                             "profile": profile_url(profile["id"]) if profile.get("id") else ""})
            if work not in person["papers"]:
                person["papers"].append(work)
    return {
        "owner": {"name": PROFILE_NAME, "photo": snapshot.get("owner_photo") or "files/profile.png", "profile": profile_url(PROFILE_ID)},
        "people": sorted(people.values(), key=lambda person: (-len(person["papers"]), person["name"].casefold())),
        "additional_papers": [paper for paper in papers if paper["scholar_only"]],
        "paper_count": len(papers),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true", help="Fetch Scholar via SerpApi before generating the map.")
    args = parser.parse_args()
    snapshot = load_json(SNAPSHOT, {})
    bibliography = read_bibliography()
    if args.refresh:
        key = os.environ.get("SERPAPI_KEY", "").strip()
        if not key:
            raise RuntimeError("Set the SERPAPI_KEY repository secret before running a Scholar refresh.")
        api = ScholarAPI(key)
        snapshot = refresh(api, snapshot, bibliography)
        print(f"Retrieved {len(snapshot['papers'])} Scholar publications with {api.requests} API requests.")
    data = build_map(bibliography, snapshot)
    write_json(SITE_DATA, data)
    if args.refresh:
        write_json(SNAPSHOT, snapshot)
    print(f"Built the map for {len(data['people'])} coauthors across {data['paper_count']} works.")


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, ValueError, OSError, subprocess.SubprocessError) as error:
        print(f"Coauthorship update failed: {error}", file=sys.stderr)
        raise SystemExit(1) from None
