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
        self.article = []
        self.depth = 0
        self.stack = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        classes = (a.get("class") or "").lower()
        marker = classes + " " + (a.get("id") or "").lower()
        scoped = tag == "article" or any(x in marker for x in ("entry-content", "post-content", "article-content", "releasecontent", "pressrelease", "single-post", "news-content"))
        if tag not in ("img", "meta", "link", "br", "hr", "input", "source", "area", "wbr", "embed", "param", "col", "base"):
            self.stack.append((tag, scoped))
            self.depth += int(scoped)
        if tag == "meta" and (a.get("property") or a.get("name") or "").lower() in ("og:image", "og:image:secure_url", "twitter:image", "twitter:image:src"):
            self.meta.append(a.get("content") or "")
        if tag == "link" and (a.get("rel") or "").lower() == "image_src":
            self.meta.append(a.get("href") or "")
        if tag == "img":
            raw = [a.get(k) or "" for k in ("data-src", "data-lazy-src", "data-original", "src")]
            for attr in ("data-srcset", "srcset"):
                raw.extend(v.strip().split()[0] for v in (a.get(attr) or "").split(",") if v.strip())
            if any(x in classes for x in ("wp-post-image", "attachment-post-thumbnail", "featured-image", "post-thumbnail")):
                self.featured.extend(raw)
            elif self.depth or any("/uploads/" in v.lower() or "/writeReadData/".lower() in v.lower() for v in raw):
                self.article.extend(raw)
    def handle_endtag(self, tag):
        for i in range(len(self.stack)-1, -1, -1):
            if self.stack[i][0] == tag:
                self.depth -= sum(int(scoped) for _, scoped in self.stack[i:])
                del self.stack[i:]
                break

def image_candidates(html, article_url):
    parser = ArticleImages()
    parser.feed(html)
    seen = set()
    for raw in parser.featured + parser.meta + parser.article:
        if not raw:
            continue
        url = safe_url(raw, article_url)
        if not url or url in seen:
            continue
        path = urllib.parse.urlsplit(url).path.lower()
        if re.search(r"logo|placeholder|default|favicon|banner|social-share|site-icon|no-image|icon[-_]|loading|advertisement|qr-code", path):
            continue
        if re.search(r"\.(?:jpg|jpeg|png|webp)$", path):
            seen.add(url)
            yield url

def image_from_html(html, article_url):
    return next(image_candidates(html, article_url), None)

class OfficialRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not safe_url(newurl):
            raise ValueError("Non-official redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def fetch_image(row):
    source = safe_url(row.get("sourceUrl", ""))
    if not source:
        return None
    opener = urllib.request.build_opener(OfficialRedirect())
    def get(url, accept, limit=2_000_000):
        req = urllib.request.Request(url, headers={"User-Agent":"KSOL-Education/1.0", "Accept":accept})
        with opener.open(req, timeout=8) as response:
            if not safe_url(response.geturl()):
                raise ValueError("Unexpected host")
            data = response.read(limit+1)
            if len(data) > limit:
                raise ValueError("Oversized response")
            return data.decode(response.headers.get_content_charset() or "utf-8", errors="replace"), response.geturl()
    def check(image):
        try:
            req = urllib.request.Request(image, headers={"User-Agent":"KSOL-Education/1.0", "Accept":"image/*", "Range":"bytes=0-1023", "Referer":source})
            with opener.open(req, timeout=6) as response:
                if safe_url(response.geturl()) and response.headers.get_content_type() in ("image/jpeg","image/png","image/webp"):
                    return safe_url(response.geturl())
        except Exception:
            return None
        return None
    candidates = []
    try:
        html, final = get(source, "text/html")
        candidates.extend(image_candidates(html, final))
    except Exception as exc:
        print("Article fetch unavailable", row.get("id"), type(exc).__name__, flush=True)
    # Use the original WordPress post's featured media, matched by exact slug.
    parsed = urllib.parse.urlsplit(source)
    if parsed.hostname in ("newsonair.gov.in", "www.newsonair.gov.in"):
        slug = urllib.parse.unquote(parsed.path.rstrip("/").split("/")[-1])
        if slug:
            try:
                root = "https://" + parsed.hostname
                if parsed.path.startswith("/hi/"):
                    root += "/hi"
                endpoint = root + "/wp-json/wp/v2/posts?" + urllib.parse.urlencode({"slug":slug, "_embed":"wp:featuredmedia", "per_page":1})
                body, _ = get(endpoint, "application/json")
                for post in json.loads(body):
                    if post.get("slug") != slug:
                        continue
                    for media in post.get("_embedded", {}).get("wp:featuredmedia", []):
                        raw = safe_url(media.get("source_url", ""), source)
                        if raw and raw not in candidates:
                            candidates.insert(0, raw)
            except Exception as exc:
                print("Featured media lookup unavailable", row.get("id"), type(exc).__name__, flush=True)
    for image in list(dict.fromkeys(candidates))[:4]:
        if re.search(r"logo|placeholder|default|favicon|banner|no-image", urllib.parse.urlsplit(image).path, re.I):
            continue
        valid = check(image)
        if valid:
            return valid
    print("No verified publisher photo", row.get("id"), "candidates", len(candidates), flush=True)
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
    target.write_text(json.dumps({"editionDate": chosen[0]["date"] if chosen else None, "items":output, "imageCount":sum(bool(x["imageUrl"]) for x in output), "generatedAt":datetime.now(timezone.utc).isoformat()}, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Highlights: {len(output)}; available publisher photos: {sum(bool(x['imageUrl']) for x in output)}")

def self_test():
    assert image_from_html('<meta property="og:image" content="/wp-content/uploads/2026/12/news.jpg">', "https://newsonair.gov.in/story/") == "https://newsonair.gov.in/wp-content/uploads/2026/12/news.jpg"
    assert image_from_html('<meta property="og:image" content="https://evil.example/photo.jpg">', "https://newsonair.gov.in/story/") is None
    assert image_from_html('<meta property="og:image" content="/logo.png">', "https://newsonair.gov.in/story/") is None
    assert image_from_html('<img class="wp-post-image" src="/news.webp">', "https://newsonair.gov.in/story/") == "https://newsonair.gov.in/news.webp"
    assert image_from_html('<article><img data-lazy-src="/wp-content/uploads/story.jpg"></article>', "https://newsonair.gov.in/story/") == "https://newsonair.gov.in/wp-content/uploads/story.jpg"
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
