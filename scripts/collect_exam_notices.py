"""Collect selected official exam notice links; never infer publication dates."""
import json, re, urllib.request, urllib.parse
from html.parser import HTMLParser
from datetime import datetime, timezone
from pathlib import Path

PATH = Path("public/data/exam-notices.json")
SOURCES = [
    ("ctet", "CBSE", "https://ctet.nic.in/category/latest-news/", r"\bCTET\b"),
    ("ugc-net", "NTA", "https://ugcnet.nta.nic.in/document-category/public-notices/", r"UGC[\s-]*NET"),
]
KEYWORDS = re.compile(r"admit card|answer key|application|correction|exam(?:ination)? date|schedule|result|public notice|press release|city intimation", re.I)

class Links(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.href = None
        self.parts = []
        self.rows = []
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.href = dict(attrs).get("href")
            self.parts = []
    def handle_data(self, data):
        if self.href:
            self.parts.append(data)
    def handle_endtag(self, tag):
        if tag == "a" and self.href:
            self.rows.append((self.href, " ".join(" ".join(self.parts).split())))
            self.href = None

def main():
    data = json.loads(PATH.read_text(encoding="utf-8"))
    previous = data.get("items", [])
    rows = {(x["exam"], x["url"]): x for x in previous}
    now = datetime.now(timezone.utc)
    year = str(now.year)
    status = {}
    for exam, authority, source, pattern in SOURCES:
        try:
            req = urllib.request.Request(source, headers={"User-Agent": "KSOL-Exam-Notice-Reader/1.0"})
            with urllib.request.urlopen(req, timeout=25) as response:
                if urllib.parse.urlsplit(response.geturl()).hostname != urllib.parse.urlsplit(source).hostname:
                    raise ValueError("Unexpected host")
                content = response.read(3_000_001)
                if len(content)>3_000_000:
                    raise ValueError("Source too large")
                parser = Links()
                parser.feed(content.decode("utf-8", errors="replace"))
            found = []
            for href, title in parser.rows:
                url = urllib.parse.urljoin(source, href)
                parts = urllib.parse.urlsplit(url)
                if parts.scheme != "https" or parts.hostname != urllib.parse.urlsplit(source).hostname or parts.username or parts.password:
                    continue
                if not (15 <= len(title) <= 240 and year in title and re.search(pattern,title,re.I) and KEYWORDS.search(title)):
                    continue
                url = urllib.parse.urlunsplit((parts.scheme,parts.netloc,parts.path,parts.query,""))
                if url == source:
                    continue
                found.append(url)
                rows.setdefault((exam,url),{"exam":exam,"authority":authority,"url":url,"title":title,"hi":None,"date":None,"discoveredAt":now.date().isoformat()})
                if len(set(found))>=12:
                    break
            if not found:
                raise ValueError("No matching current-year notice links")
            status[exam] = "success"
        except Exception as exc:
            print(f"{exam}: {exc}")
            status[exam] = "unavailable"
    # Preserve curated entries and previously collected links if a source fails.
    ordered = sorted(rows.values(), key=lambda x: (x.get("date") or x.get("discoveredAt") or "", x["url"]), reverse=True)
    items = []
    for exam, *_ in SOURCES:
        group = [x for x in ordered if x["exam"] == exam]
        curated = [x for x in group if x.get("hi")]
        automatic = [x for x in group if not x.get("hi")][:30]
        items.extend(curated+automatic)
    data = {"checkedAt":now.isoformat(timespec="seconds"),"sources":status,"items":items}
    PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2)+"\n",encoding="utf-8")
    if all(s!="success" for s in status.values()):
        print("All sources unavailable; previously saved notices retained.")

if __name__ == "__main__":
    main()
