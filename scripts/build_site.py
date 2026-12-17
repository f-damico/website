"""Build the static site without network access. Run from any working directory."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import unquote, urlsplit
from tempfile import TemporaryDirectory
import re
import shutil
import json

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
PUBLIC = ROOT / "public"


def read(path):
    return path.read_text(encoding="utf-8")


def assemble():
    """Only {{section}} lines in the shell are replaced. No templating dependency."""
    def insert(match):
        name = match.group(1)
        return read(SITE / "sections" / (name + ".html"))
    return re.sub(r"\{\{([a-z]+)\}\}", insert, read(SITE / "index.html"))


def redirect(default, aliases):
    """Serve old Quarto bookmarks entirely under the repository's subpath."""
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Francesco D'Amico - personal website</title>
<meta property="og:title" content="Francesco D'Amico - personal website">
<meta property="og:type" content="website">
<meta property="og:url" content="https://f-damico.github.io/website/">
<meta name="twitter:title" content="Francesco D'Amico - personal website">
<meta name="description" content="">
<meta property="og:description" content="">
<meta name="twitter:description" content="">
<script>
const known = {json.dumps(aliases)};
const key = location.hash.slice(1);
const url = key.startsWith("ref-") ? "index.html#" + encodeURIComponent(key) :
 Object.prototype.hasOwnProperty.call(known,key) ? known[key] : "{default}";
location.replace(url);
</script>
<noscript><meta http-equiv="refresh" content="0;url={default}"></noscript>
</head><body><a href="{default}">Continue to the website</a></body></html>"""


def render(out):
    (out / "index.html").write_text(assemble(), encoding="utf-8")
    (out / ".nojekyll").touch()
    shutil.copyfile(SITE / "directory.html", out / "directory.html")
    shutil.copytree(SITE / "assets", out / "assets")
    for folder in ("files/talks", "docs", "assets/coauthors"):
        shutil.copytree(ROOT / folder, out / folder,
                        ignore=shutil.ignore_patterns(".*", "Thumbs.db"))
    # Keep historic direct download links. Never copy the whole repository.
    media = ["images/logo_no_borders.png", "files/profile.png"]
    media += [str(p.relative_to(ROOT)) for p in (ROOT / "files/projects").glob("*.pdf")]
    for item in media:
        target = out / item
        target.parent.mkdir(exist_ok=True, parents=True)
        shutil.copy2(ROOT / item, target)
    routes = {
        "about": ("index.html", {"research-interests": "index.html#research",
                                "academic-background": "index.html#career",
                                "download-cv": "index.html#career",
                                "contact": "index.html#research"}),
        "publications": ("index.html#publications", {"collaborators": "directory.html"}),
        "talks": ("index.html#talks", {str(y): f"index.html#talks-{y}" for y in range(2024,2027)}),
        "tutoring": ("index.html#teaching", {}),
        "projects": ("index.html#career", {}),
    }
    for old, (target, aliases) in routes.items():
        (out / (old + ".html")).write_text(redirect(target, aliases), encoding="utf-8")


class Check(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.urls = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        ident = attributes.get("id")
        if ident:
            if ident in self.ids:
                raise ValueError(f"Duplicate ID {ident}")
            self.ids.add(ident)
        for key in ("href", "src", "data-src"):
            if key in attributes:
                self.urls.append(attributes[key])


def validate(out):
    for page in sorted(out.glob("*.html")):
        check = Check()
        text = read(page)
        if "{{" in text:
            raise ValueError(f"Unresolved section in {page.name}")
        check.feed(text)
        for link in check.urls:
            url = urlsplit(link)
            if url.scheme in ("https", "mailto"):
                continue
            if url.netloc or url.scheme or url.path.startswith("/"):
                raise ValueError(f"Use a relative URL or HTTPS for {link}")
            if url.path and not (out / unquote(url.path)).is_file():
                raise FileNotFoundError(f"{page.name} links to missing {link}")
            if not url.path and url.fragment and url.fragment not in check.ids:
                raise ValueError(f"{page.name} links to unknown {link}")
        if page.name == "index.html":
            required = {"welcome","spins","order","memory","depth","generation","feedback","intelligence",
                        "research","publications","career","talks","teaching"}
            if required - check.ids:
                raise ValueError(f"Missing anchors {required-check.ids}")
        print(f"Checked {page.name}, {len(check.urls)} links and resources")
    data = json.loads(read(out / "assets/coauthors/data.json"))
    if "people" not in data:
        raise ValueError("Invalid directory data")
    for p in out.rglob("*"):
        if p.is_symlink() or (p.is_file() and p.stat().st_size == 0 and p.name != ".nojekyll"):
            raise ValueError(f"Invalid deployment file {p}")


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as temp:
        output = Path(temp)
        render(output)
        validate(output)
        if PUBLIC.is_symlink() or (PUBLIC.exists() and not (PUBLIC / ".nojekyll").is_file()):
            raise RuntimeError("public/ already exists and is not the generated site")
        if PUBLIC.exists():
            shutil.rmtree(PUBLIC)
        shutil.copytree(output, PUBLIC)
    print("Ready. To preview, run python -m http.server 8000 --bind 127.0.0.1 --directory public")
