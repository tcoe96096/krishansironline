#!/usr/bin/env python3
"""Publish five dated source-linked highlights and publisher-provided image URLs."""
import argparse
import json
import re
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOSTS = {"pib.gov.in", "www.pib.gov.in", "newsonair.gov.in", "www.newsonair.gov.in",
         "rbi.org.in", "www.rbi.org.in", "website.rbi.org.in", "rbidocs.rbi.org.in"}
IST = timezone(timedelta(hours=5, minutes=30))

def safe_url(raw, base=""):
    try:
        u = urllib.parse.urlsplit(urllib.parse.urljoin(base, raw))
        if u.scheme != "https" or u.hostname not in HOSTS or u.username or u.password or u.port not in (None, 443):
            return None
        return urllib.parse.urlunsplit(("https", u.hostname, u.path, u.query, ""))
    except (ValueError, TypeError):
        return None

class ArticleImages(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta = []
        self.featured = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta" and (a.get("property") or a.get("name") or "").lower() in ("og:image", "og:image:secure_url", "twitter:image", "twitter:image:src"):
            self.meta.append(a.get("content") or "")
        if tag == "img" and ("wp-post-image" in (a.get("class") or "").split() or "attachment-post-thumbnail" in (a.get("class") or "").split()):
            self.featured.append(a.get("data-src") or a.get("src") or "")

def image_from_html(html, article_url):
    parser = ArticleImages()
    parser.feed(html)
    for raw in parser.featured + parser.meta:
        url = safe_url(raw, article_url)
        if not url:
            continue
        path = urllib.parse.urlsplit(url).path.lower()
        if re.search(r"logo|placeholder|default|favicon|banner|social-share|site-icon|no-image", path):
            continue
        if re.search(r"\.(?:jpg|jpeg|png|webp)$", path):
            return url
    return None

class OfficialRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not safe_url(newurl):
            raise ValueError("Non-official redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def fetch_image(row):
    source = safe_url(row.get("sourceUrl", ""))
    if not source:
        return None
    try:
        opener = urllib.request.build_opener(OfficialRedirect())
        req = urllib.request.Request(source, headers={"User-Agent":"KSOL-Education/1.0", "Accept":"text/html"})
        with opener.open(req, timeout=9) as response:
            if not safe_url(response.geturl()):
                return None
            data = response.read(2_000_001)
            if len(data) > 2_000_000:
                return None
            html = data.decode(response.headers.get_content_charset() or "utf-8", errors="replace")
            image = image_from_html(html, response.geturl())
            if not image:
                return None
        # Check that the actual image is available; do not copy or rehost it.
        req = urllib.request.Request(image, headers={"User-Agent":"KSOL-Education/1.0", "Accept":"image/*", "Range":"bytes=0-1023"})
        with opener.open(req, timeout=8) as response:
            if not safe_url(response.geturl()) or response.headers.get_content_type() not in ("image/jpeg","image/png","image/webp"):
                return None
            return safe_url(response.geturl())
    except Exception as exc:
        print("Photo unavailable for", row.get("id"), type(exc).__name__, flush=True)
        return None

def rows(path, name):
    text = (ROOT / path).read_text(encoding="utf-8")
    match = re.search(r"export const " + name + r": [^\n]+ = (\[[\s\S]*\]);\s*$", text)
    if not match:
        raise ValueError("Unrecognized archive: " + path)
    return json.loads(match.group(1))

def select(reviewed, automatic, today):
    seen = set()
    titles = set()
    eligible = []
    for row in sorted(reviewed + automatic, key=lambda r:r["date"], reverse=True):
        source = safe_url(row.get("sourceUrl", ""))
        title_keys = {re.sub(r"\W+", "", v.casefold()) for v in row.get("title", {}).values() if v}
        if not source or row["date"] > today or source.rstrip("/") in seen or title_keys & titles:
            continue
        seen.add(source.rstrip("/"))
        titles.update(title_keys)
        eligible.append(row)
    if not eligible:
        return []
    latest = eligible[0]["date"]
    edition = [r for r in eligible if r["date"] == latest]
    selected = []
    categories = set()
    for row in edition:
        if row["category"] not in categories:
            selected.append(row)
            categories.add(row["category"])
        if len(selected) == 5:
            return selected
    for row in edition:
        if row not in selected:
            selected.append(row)
        if len(selected) == 5:
            break
    return selected

def main():
    today = datetime.now(IST).date().isoformat()
    chosen = select(rows("src/data/dailyCurrentAffairs.ts","DAILY_AFFAIRS"), rows("src/data/automaticCurrentAffairs.ts","AUTOMATIC_AFFAIRS"), today)
    with ThreadPoolExecutor(max_workers=5) as pool:
        images = list(pool.map(fetch_image, chosen))
    output = []
    for row, image in zip(chosen, images):
        item = {key:row[key] for key in ("id","date","category","title","summary","relevance","source","sourceUrl","languages","sourceLinks") if key in row}
        item["imageUrl"] = image
        item["imageCredit"] = row["source"].split(" — ")[0] if image else None
        output.append(item)
    target = ROOT / "dist/current-affairs-highlights.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps({"editionDate": chosen[0]["date"] if chosen else None, "items":output}, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Highlights: {len(output)}; available publisher photos: {sum(bool(x['imageUrl']) for x in output)}")

def self_test():
    assert image_from_html('<meta property="og:image" content="/wp-content/uploads/2026/12/news.jpg">', "https://newsonair.gov.in/story/") == "https://newsonair.gov.in/wp-content/uploads/2026/12/news.jpg"
    assert image_from_html('<meta property="og:image" content="https://evil.example/photo.jpg">', "https://newsonair.gov.in/story/") is None
    assert image_from_html('<meta property="og:image" content="/logo.png">', "https://newsonair.gov.in/story/") is None
    assert image_from_html('<img class="wp-post-image" src="/news.webp">', "https://newsonair.gov.in/story/") == "https://newsonair.gov.in/news.webp"
    row = {"id":"1","date":"2026-12-06","category":"National","sourceUrl":"https://newsonair.gov.in/story/","title":{"en":"News"}}
    assert select([row],[], "2026-12-06") == [row]
    assert not select([row],[], "2026-12-05")
    print("Highlight image and date checks passed.")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    else:
        main()
