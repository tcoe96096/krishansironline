#!/usr/bin/env python3
"""Publish ten dated source-linked highlights and publisher-provided image URLs."""
import argparse
import hashlib
from collections import Counter
import json
import re
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOSTS = {"www.pmindia.gov.in", "pib.gov.in", "www.pib.gov.in", "static.pib.gov.in", "newsonair.gov.in", "www.newsonair.gov.in",
         "rbi.org.in", "www.rbi.org.in", "website.rbi.org.in", "rbidocs.rbi.org.in"}
IST = timezone(timedelta(hours=5, minutes=30))
HOME_HIGHLIGHT_LIMIT = 10
PHOTO_CANDIDATE_LIMIT = 36

def safe_url(raw, base=""):
    try:
        u = urllib.parse.urlsplit(urllib.parse.urljoin(base, raw))
        if u.scheme != "https" or u.hostname not in HOSTS or u.username or u.password or u.port not in (None, 443):
            return None
        return urllib.parse.urlunsplit(("https", u.hostname, u.path, u.query, ""))
    except (ValueError, TypeError):
        return None

# Generic station branding is not an editorial photograph.
def branding(raw):
    path = urllib.parse.unquote(urllib.parse.urlsplit(raw).path).lower()
    name = path.rsplit("/", 1)[-1]
    name = re.sub(r"[-_]\d+x\d+(?=\.)", "", name)
    return bool(re.search(r"logo|placeholder|default|favicon|banner|social.share|site.icon|no.image|icon[-_]|loading|advertisement|qr.code|branding|masthead|watermark|emblem", path)
                or re.fullmatch(r"(?:air|airnews|all[-_ ]?india[-_ ]?radio|akashvani|aakashvani|news[-_ ]?on[-_ ]?air|newsonair|pib|rbi|prasarbharati|prasar[-_ ]?bharati)(?:[-_ ]?\d+)?\.(?:jpg|jpeg|png|webp)", name))

class ArticleImages(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.featured = []
        self.article = []
        self.brand = []
        self.stack = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        classes = (a.get("class") or "").lower()
        marker = classes + " " + (a.get("id") or "").lower()
        scoped = tag == "article" or any(x in marker for x in ("entry-content", "post-content", "article-content", "releasecontent", "pressrelease", "release-content", "release_content", "press-release", "press_release", "div_main", "news-content", "single-news", "news-detail"))
        chrome = tag in ("header", "footer", "nav", "aside") or bool(re.search(r"site-header|site-footer|sidebar|related-post|related-news|site-brand|logo|breadcrumb|advertisement", marker))
        if tag not in ("img","meta","link","br","hr","input","source","area","wbr","embed","param","col","base"):
            self.stack.append((tag, scoped, chrome))
        if tag != "img":
            return
        raw = [a.get(k) or "" for k in ("data-src","data-lazy-src","data-original","src")]
        for attr in ("data-srcset","srcset"):
            raw.extend(v.strip().split()[0] for v in (a.get(attr) or "").split(",") if v.strip())
        if chrome or any(x[2] for x in self.stack) or re.search(r"\blogo\b|site branding|station logo", (a.get("alt") or "").lower()):
            self.brand.extend(raw)
        elif any(x in classes for x in ("wp-post-image","attachment-post-thumbnail","featured-image","post-thumbnail")):
            self.featured.extend(raw)
        elif any(x[1] for x in self.stack):
            self.article.extend(raw)
    def handle_endtag(self, tag):
        for i in range(len(self.stack)-1,-1,-1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break

class PIBReleasePhotos(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.photos = []
    def handle_starttag(self, tag, attrs):
        if tag != "img":
            return
        a = dict(attrs)
        for key in ("src", "data-src", "data-original"):
            raw = a.get(key) or ""
            url = safe_url(raw, "https://www.pib.gov.in/")
            if not url:
                continue
            u = urllib.parse.urlsplit(url)
            if u.hostname == "static.pib.gov.in" and re.match(r"^/WriteReadData/userfiles/image/", u.path, re.I) and not branding(url):
                self.photos.append(url)

def image_key(url):
    u = urllib.parse.urlsplit(url)
    path = re.sub(r"[-_]\d+x\d+(?=\.)", "", urllib.parse.unquote(u.path).lower())
    return (u.hostname or "").removeprefix("www.") + path

def image_candidates(html, article_url):
    parser = ArticleImages()
    parser.feed(html)
    blocked = {image_key(u) for raw in parser.brand if (u := safe_url(raw, article_url))}
    seen = set()
    # og:image alone can be the station logo. Only article-scoped or explicitly
    # featured media are accepted; no arbitrary uploads, page banners or metadata.
    # PIB serves its release photographs on a separate official static host.
    # Some releases use legacy markup without semantic article containers.
    pib_release = urllib.parse.urlsplit(article_url).hostname in ("pib.gov.in", "www.pib.gov.in") and bool(urllib.parse.parse_qs(urllib.parse.urlsplit(article_url).query).get("PRID"))
    if pib_release:
        legacy = PIBReleasePhotos()
        legacy.feed(html)
        parser.article.extend(legacy.photos)
    for raw in parser.featured + parser.article:
        if not raw:
            continue
        url = safe_url(raw, article_url)
        if not url or branding(url) or image_key(url) in blocked or image_key(url) in seen:
            continue
        if re.search(r"\.(?:jpg|jpeg|png|webp)$", urllib.parse.urlsplit(url).path, re.I):
            seen.add(image_key(url))
            yield url

def image_from_html(html, article_url):
    return next(image_candidates(html, article_url), None)

class OfficialRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not safe_url(newurl):
            raise ValueError("Non-official redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def valid_image_bytes(data, mime):
    if mime == "image/jpeg":
        return data.startswith(b"\xff\xd8\xff") and data.endswith(b"\xff\xd9")
    if mime == "image/png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if mime == "image/webp":
        return data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return False

def fetch_images(row):
    # Prefer the original release, then its verified bilingual counterpart if needed.
    sources = list(dict.fromkeys(u for raw in [row.get("sourceUrl", ""), *list((row.get("sourceLinks") or {}).values())] if (u := safe_url(raw))))
    if sources and urllib.parse.urlsplit(sources[0]).hostname == "newsonair.gov.in":
        sources.append(sources[0].replace("https://newsonair.gov.in/", "https://www.newsonair.gov.in/"))
    for source in sources[:3]:
        images = fetch_source_images(row, source)
        if images:
            return images
    return []

def fetch_source_images(row, source):
    if not source:
        return []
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
            req = urllib.request.Request(image, headers={"User-Agent":"Mozilla/5.0 (compatible; KSOL-Education/1.0)", "Accept":"image/webp,image/png,image/jpeg,image/*;q=0.8"})
            with opener.open(req, timeout=6) as response:
                final = safe_url(response.geturl())
                if not final or branding(final) or response.headers.get_content_type() not in ("image/jpeg","image/png","image/webp"):
                    return None
                # Homepage photos are limited to 768 KiB; do not download huge originals in the browser.
                data = response.read(786433)
                if not 4000 <= len(data) <= 786432 or not valid_image_bytes(data, response.headers.get_content_type()):
                    return None
                return (final, hashlib.sha256(data).hexdigest())
        except Exception:
            return None
    if row.get("id","").startswith("gallery-"):
        from collect_current_affairs import GALLERIES
        if not any(re.fullmatch(pattern,source,re.I) for _,_,pattern in GALLERIES):
            return []
        choices=[source]
        if source.startswith("https://static.pib.gov.in/"):
            choices.insert(0,source.replace("/T","/H"))
        for url in dict.fromkeys(choices):
            photo=check(url)
            if photo:
                return [photo]
        return []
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
                        sizes = media.get("media_details", {}).get("sizes", {})
                        preferred = [sizes.get(name, {}).get("source_url", "") for name in ("medium_large", "medium", "large")]
                        preferred.append(media.get("source_url", ""))
                        ordered = [u for raw in preferred if (u := safe_url(raw, source)) and not branding(u)]
                        candidates = list(dict.fromkeys(ordered + candidates))
            except Exception as exc:
                print("Featured media lookup unavailable", row.get("id"), type(exc).__name__, flush=True)
    verified = []
    for image in list(dict.fromkeys(candidates))[:5]:
        if branding(image):
            continue
        valid = check(image)
        if valid:
            verified.append(valid)
    print("Article photo candidates", row.get("id"), len(verified), flush=True)
    return verified

def distinct_images(groups):
    # Reject all copies of repeated publisher artwork, including renamed or resized URLs.
    url_counts = Counter(key for group in groups for key in {image_key(url) for url, _ in group})
    hash_counts = Counter(digest for group in groups for digest in {digest for _, digest in group})
    return [next((url for url, digest in group if url_counts[image_key(url)] == 1 and hash_counts[digest] == 1), None) for group in groups]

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
        if len(selected) == HOME_HIGHLIGHT_LIMIT:
            return selected
    for row in edition:
        if row not in selected:
            selected.append(row)
        if len(selected) == HOME_HIGHLIGHT_LIMIT:
            break
    return selected

def photo_pool(chosen, reviewed, automatic):
    if not chosen:
        return []
    # Keep all original highlights as candidates. Probe other reports of the
    # same edition, prioritizing official news articles over text-only notices.
    edition = chosen[0]["date"]
    candidates = list(chosen)
    ids = {r["id"] for r in chosen}
    urls = {r["sourceUrl"].rstrip("/") for r in chosen}
    titles = {re.sub(r"\W+", "", v.casefold()) for r in chosen for v in r.get("title", {}).values() if v}
    alternatives = [r for r in reviewed + automatic if r["date"] == edition and safe_url(r.get("sourceUrl", ""))]
    alternatives.sort(key=lambda r: 0 if urllib.parse.urlsplit(r["sourceUrl"]).hostname in ("newsonair.gov.in", "www.newsonair.gov.in") else 1)
    for row in alternatives:
        title_keys = {re.sub(r"\W+", "", v.casefold()) for v in row.get("title", {}).values() if v}
        if row["id"] in ids or row["sourceUrl"].rstrip("/") in urls or titles & title_keys:
            continue
        candidates.append(row)
        ids.add(row["id"])
        urls.add(row["sourceUrl"].rstrip("/"))
        titles.update(title_keys)
        if len(candidates) >= PHOTO_CANDIDATE_LIMIT:
            break
    return candidates

def photo_selection(pool, images, chosen):
    # Preserve current-day reporting, maximize unique real photos, and prefer
    # diverse subjects. Never attach an image from a different story.
    pairs = list(zip(pool, images))
    selected = []
    categories = set()
    for row, image in pairs:
        if image and row["category"] not in categories:
            selected.append((row, image))
            categories.add(row["category"])
            if len(selected) == HOME_HIGHLIGHT_LIMIT:
                return selected
    for row, image in pairs:
        if image and not any(r["id"] == row["id"] for r, _ in selected):
            selected.append((row, image))
            if len(selected) == HOME_HIGHLIGHT_LIMIT:
                return selected
    for row in chosen:
        if not any(r["id"] == row["id"] for r, _ in selected):
            selected.append((row, None))
            if len(selected) == HOME_HIGHLIGHT_LIMIT:
                break
    return selected

def compact_recent(reviewed, automatic, today):
    # Prioritize publication date, then exam relevance and verified detail within each day.
    start = (datetime.fromisoformat(today) - timedelta(days=6)).date().isoformat()
    preferred = {"Haryana State","Constitution & Polity","International","Economy","Education & Science","Government Schemes","Reports & Indices","Appointments & Obituaries","Awards & Honours","Environment","Sports","Important Days"}
    weighted = []
    for records, curated in ((reviewed, True), (automatic, False)):
        for row in records:
            if not start <= row["date"] <= today or not safe_url(row.get("sourceUrl", "")) or not any(row.get("title", {}).values()):
                continue
            title = " ".join(row.get("title", {}).values())
            routine = bool(re.search(r"auction results?|underwriting auction|money market operations|government stock|extension of period|cut.off yield|नीलामी परिणाम", title, re.I))
            details = curated or any(v.startswith(("Official source excerpt: ", "मूल सरकारी विज्ञप्ति का अंश: ")) for v in row.get("summary", {}).values())
            score = (3 if row["category"] in preferred else 0) + (2 if details else 0) + (1 if curated else 0) - (5 if routine else 0)
            weighted.append((score, row))
    weighted.sort(key=lambda pair: pair[1]["id"])
    weighted.sort(key=lambda pair: (pair[1]["date"], pair[0]), reverse=True)
    # Retain the top candidates for each day and category, so today's tab and
    # category diversity survive even when the weekly archive is very large.
    seen = set()
    counts = Counter()
    result = []
    for _, row in weighted:
        key = (row["date"], row["category"])
        if row["id"] in seen or counts[key] >= 8:
            continue
        counts[key] += 1
        seen.add(row["id"])
        result.append({key:row[key] for key in ("id","date","category","title","summary","relevance","source","sourceUrl","languages","sourceLinks") if key in row})
    return result

def retain_published_photos(candidates, images, today):
    # Never reuse a photo across articles or dates, even when the publisher times out.
    try:
        with urllib.request.urlopen("https://krishansir.online/current-affairs-highlights.json",timeout=8) as response:
            if urllib.parse.urlsplit(response.geturl()).netloc != "krishansir.online":
                return
            previous = json.loads(response.read(1500000))
        verified = {(x["id"],x["date"],x["sourceUrl"]):x.get("imageUrl") for x in previous["items"] if x["date"]==today}
        seen = {image_key(u) for u in images if u}
        for i,row in enumerate(candidates):
            if images[i] or row["date"]!=today:
                continue
            url=safe_url(verified.get((row["id"],today,row["sourceUrl"])) or "")
            if url and not branding(url) and image_key(url) not in seen:
                images[i]=url
                seen.add(image_key(url))
                print("Retained same-day published photo", row["id"])
    except Exception as exc:
        print("Previous edition unavailable:",type(exc).__name__)

def main():
    today = datetime.now(IST).date().isoformat()
    reviewed = rows("src/data/dailyCurrentAffairs.ts","DAILY_AFFAIRS")
    automatic = rows("src/data/automaticCurrentAffairs.ts","AUTOMATIC_AFFAIRS")
    from collect_current_affairs import gallery_reports
    dated = [r for r in automatic if r["date"] == today and r["id"].startswith("gallery-")]
    if not dated:
        automatic = list(gallery_reports(datetime.fromisoformat(today).date()).values()) + automatic
    automatic.sort(key=lambda r: not r["id"].startswith("gallery-"))
    chosen = select(reviewed, automatic, today)
    recent = compact_recent(reviewed, automatic, today)
    candidates = photo_pool(chosen, reviewed, automatic)
    # Fill short editions with dated reports from the last week only.
    if len(candidates) < HOME_HIGHLIGHT_LIMIT:
        for day in sorted({r["date"] for r in recent}, reverse=True):
            if chosen and day >= chosen[0]["date"]:
                continue
            older = select([r for r in recent if r["date"] == day], [], day)
            for row in sorted(older, key=lambda r: "newsonair.gov.in" not in r["sourceUrl"]):
                if any(row["id"] == other["id"] or row["sourceUrl"].rstrip("/") == other["sourceUrl"].rstrip("/") or
                       set(row["title"].values()).intersection(other["title"].values()) - {None, ""}
                       for other in candidates):
                    continue
                candidates.append(row)
                if len(candidates) >= PHOTO_CANDIDATE_LIMIT:
                    break
            if len(candidates) >= PHOTO_CANDIDATE_LIMIT:
                break
    with ThreadPoolExecutor(max_workers=5) as pool:
        groups = list(pool.map(fetch_images, candidates))
    images = distinct_images(groups)
    retain_published_photos(candidates,images,today)
    output = []
    picks = []
    for day in sorted({r["date"] for r in candidates}, reverse=True):
        group = [(r, img) for r, img in zip(candidates, images) if r["date"] == day]
        daily = [r for r, _ in group]
        for row, image in photo_selection(daily, [img for _, img in group], daily):
            picks.append((row, image))
        if len(picks) >= HOME_HIGHLIGHT_LIMIT:
            break
    picks = picks[:HOME_HIGHLIGHT_LIMIT]
    print("Selected photo credits:", Counter(r["source"].split(" — ")[0] for r,img in picks if img))
    print("Homepage dates and verified photos:", [(r["date"], bool(img)) for r, img in picks])
    for row, image in picks:
        item = {key:row[key] for key in ("id","date","category","title","summary","relevance","source","sourceUrl","languages","sourceLinks") if key in row}
        item["imageUrl"] = image
        item["imageCredit"] = row["source"].split(" — ")[0] if image else None
        output.append(item)
    # Publish additional verified photos for the compact newsroom list, not only the five homepage highlights.
    photo_items = [
        {"id": row["id"], "date": row["date"], "imageUrl": image,
         "imageCredit": row["source"].split(" — ")[0]}
        for row, image in zip(candidates, images) if image
    ]
    target = ROOT / "dist/current-affairs-highlights.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps({"editionDate": chosen[0]["date"] if chosen else None, "items":output, "photoItems":photo_items, "importantItems":recent, "imageCount":sum(bool(x["imageUrl"]) for x in output), "generatedAt":datetime.now(timezone.utc).isoformat()}, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Highlights: {len(output)}; available publisher photos: {sum(bool(x['imageUrl']) for x in output)}; newsroom photos: {len(photo_items)}")

def self_test():
    assert valid_image_bytes(b"\xff\xd8\xffexample\xff\xd9", "image/jpeg")
    assert valid_image_bytes(b"\x89PNG\r\n\x1a\nexample", "image/png")
    assert not valid_image_bytes(b"<html>access denied</html>", "image/jpeg")
    base = "https://newsonair.gov.in/story/"
    assert image_from_html('<meta property="og:image" content="/wp-content/uploads/2026/12/news.jpg">', base) is None
    assert image_from_html('<img class="wp-post-image" src="/news.webp">', base) == "https://newsonair.gov.in/news.webp"
    assert image_from_html('<article><img data-lazy-src="/wp-content/uploads/story.jpg"></article>', base) == "https://newsonair.gov.in/wp-content/uploads/story.jpg"
    assert image_from_html('<article><img src="/Akashvani.png"></article>', base) is None
    assert image_from_html('<header><img src="/station.png"></header><article><img src="/station.png"></article>', base) is None
    assert image_from_html('<article><img src="https://evil.example/photo.jpg"></article>', base) is None
    pib = "https://www.pib.gov.in/PressReleasePage.aspx?PRID=123"
    photo = "https://static.pib.gov.in/WriteReadData/userfiles/image/PIC123.JPG"
    assert image_from_html('<div><p><img src="'+photo+'"></p></div>', pib) == photo
    assert image_from_html('<div><img src="'+photo+'"></div>', base) is None
    assert image_from_html('<header><img src="'+photo+'"></header>', pib) is None
    one = "https://newsonair.gov.in/station.jpg"
    two = "https://newsonair.gov.in/event.jpg"
    assert distinct_images([[(one,"same"),(two,"unique")],[(one,"same")]]) == [two,None]
    row = {"id":"1","date":"2026-12-06","category":"National","sourceUrl":"https://newsonair.gov.in/story/","title":{"en":"News"}}
    assert select([row],[], "2026-12-06") == [row]
    assert not select([row],[], "2026-12-05")
    assert compact_recent([row], [], "2026-12-06") == [row]
    assert not compact_recent([row], [], "2026-12-13")
    newer = dict(row, id="new", date="2026-12-11", title={"en":"New official announcement"}, sourceUrl="https://newsonair.gov.in/new/")
    assert [r["id"] for r in compact_recent([row], [newer], "2026-12-11")] == ["new", "1"]
    extra = dict(row, id="2", title={"en":"Another report"}, sourceUrl="https://newsonair.gov.in/another/")
    assert photo_pool([row], [row, extra], []) == [row, extra]
    assert photo_selection([row, extra], [None, two], [row]) == [(extra, two), (row, None)]
    assert photo_selection([row, extra], [None, None], [row]) == [(row, None)]
    samples = [dict(row, id=str(i), title={"en":f"Distinct report {i}"}, sourceUrl=f"https://newsonair.gov.in/report-{i}/") for i in range(12)]
    assert len(select(samples, [], "2026-12-06")) == HOME_HIGHLIGHT_LIMIT
    assert len(photo_selection(samples, [f"https://newsonair.gov.in/photo-{i}.jpg" for i in range(12)], samples[:10])) == HOME_HIGHLIGHT_LIMIT
    from unittest.mock import patch
    import io
    previous = dict(row,imageUrl=two)
    for field, value, expected in [("id","1",two),("id","other",None),("date","2026-12-05",None),("sourceUrl","https://newsonair.gov.in/other/",None)]:
        payload=io.BytesIO(json.dumps({"items":[previous]}).encode())
        payload.geturl=lambda: "https://krishansir.online/current-affairs-highlights.json"
        with patch("urllib.request.urlopen",return_value=payload):
            photos=[None]
            retain_published_photos([dict(row,**{field:value})], photos, row["date"])
            assert photos == [expected]
    print("Highlight image and date checks passed.")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    else:
        main()
