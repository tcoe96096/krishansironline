"""Collect notice links only from official exam authority pages."""
import json, re, urllib.request, urllib.parse
from html.parser import HTMLParser
from datetime import datetime, timezone
from pathlib import Path

PATH = Path("public/data/exam-notices.json")
# Official pages may link to the government's document CDN.
SOURCES = [
 ("ctet","CBSE","https://ctet.nic.in/category/latest-news/",r"\bCTET\b",{"ctet.nic.in","cdnbbsr.s3waas.gov.in"}),
 ("ugc-net","NTA","https://ugcnet.nta.nic.in/",r"UGC[\s-]*NET",{"ugcnet.nta.nic.in","cdnbbsr.s3waas.gov.in"}),
 ("htet","BSEH","https://bseh.org.in/recent-news",r"\bHTET\b|teacher eligibility",{"bseh.org.in","www.bseh.org.in"}),
 ("ssc","SSC","https://ssc.gov.in/home/notice-board",r"\bSSC\b|\bCGL\b|\bCHSL\b|\bMTS\b|\bCPO\b|\bGD\b|combined graduate|combined higher secondary|junior engineer|sub.inspector",{"ssc.gov.in"}),
 ("railways","RRB Chandigarh","https://www.rrbcdg.gov.in/",r"\bCEN\b|\bNTPC\b|\bALP\b|\bJE\b|group.d",{"www.rrbcdg.gov.in","rrbcdg.gov.in"}),
 ("haryana-cet","HSSC","https://www.hssc.gov.in/publicNotice",r"\bCET\b|common eligibility",{"www.hssc.gov.in","hssc.gov.in"}),
 ("state-pcs","HPSC","https://hpsc.gov.in/en-us/",r"\bHCS\b|civil services|allied services",{"hpsc.gov.in","www.hpsc.gov.in"}),
 ("teacher-recruitment","HPSC","https://hpsc.gov.in/en-us/",r"\bPGT\b|\bTGT\b|\bPRT\b|assistant professor|teacher",{"hpsc.gov.in","www.hpsc.gov.in"}),
 ("teacher-recruitment","HSSC","https://www.hssc.gov.in/publicNotice",r"\bPGT\b|\bTGT\b|\bPRT\b|teacher",{"www.hssc.gov.in","hssc.gov.in"}),
 ("upsc-hpsc","HPSC","https://hpsc.gov.in/en-us/",r"\bHCS\b|civil services|allied services",{"hpsc.gov.in","www.hpsc.gov.in"}),
 ("upsc-hpsc","UPSC","https://upsc.gov.in/",r"civil services|\bCSE\b",{"upsc.gov.in","www.upsc.gov.in"}),
 ("banking","IBPS","https://www.ibps.in/crp-updates/",r"\bCRP\b|recruitment",{"ibps.in","www.ibps.in"}),
]
KEYWORDS = re.compile(r"admit card|admission certificate|answer key|application|correction|corrigendum|exam(?:ination)? date|schedule|result|public notice|press release|city intimation|intimation of examination city|call letter|notification|recruitment|advertisement|certificate|scribe|notice|extension",re.I)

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
    rows = {(x["exam"],x["url"]):x for x in data.get("items",[])}
    now = datetime.now(timezone.utc)
    year = str(now.year)
    status = {}
    source_details = {}
    cache = {}
    for exam, authority, source, pattern, allowed in SOURCES:
        result = "unavailable"
        try:
            if source not in cache:
                req = urllib.request.Request(source,headers={"User-Agent":"KSOL-Exam-Notice-Reader/1.0"})
                with urllib.request.urlopen(req,timeout=18) as response:
                    host=urllib.parse.urlsplit(response.geturl()).hostname
                    if host not in allowed or host=="cdnbbsr.s3waas.gov.in":
                        raise ValueError("Unexpected source host")
                    content=response.read(3_000_001)
                    if len(content)>3_000_000:
                        raise ValueError("Source too large")
                    parser=Links()
                    parser.feed(content.decode("utf-8",errors="replace"))
                    cache[source]=(response.geturl(),parser.rows)
            base, links=cache[source]
            found=set()
            for href,title in links:
                url=urllib.parse.urljoin(base,href)
                parts=urllib.parse.urlsplit(url)
                if parts.scheme!="https" or parts.hostname not in allowed or parts.username or parts.password:
                    continue
                if parts.hostname=="cdnbbsr.s3waas.gov.in" and not parts.path.lower().endswith(".pdf"):
                    continue
                if not (15<=len(title)<=240 and year in title and re.search(pattern,title,re.I) and KEYWORDS.search(title)):
                    continue
                if re.search(r"tender|quotation|procurement",title,re.I):
                    continue
                url=urllib.parse.urlunsplit((parts.scheme,parts.netloc,parts.path,parts.query,""))
                if url.rstrip("/") in {source.rstrip("/"),base.rstrip("/")}:
                    continue
                found.add(url)
                rows.setdefault((exam,url),{"exam":exam,"authority":authority,"url":url,"title":title,"hi":None,"date":None,"discoveredAt":now.date().isoformat()})
                if len(found)>=15:
                    break
            if not found:
                raise ValueError("No matching current-year notice links")
            result="success"
        except Exception as exc:
            print(f"{exam}/{authority}: {exc}")
        source_details[exam+":"+authority]=result
        if status.get(exam)!="success":
            status[exam]=result
    ordered=sorted(rows.values(),key=lambda x:(x.get("date") or x.get("discoveredAt") or "",x["url"]),reverse=True)
    items=[]
    for exam in dict.fromkeys(s[0] for s in SOURCES):
        group=[x for x in ordered if x["exam"]==exam]
        items.extend([x for x in group if x.get("hi")]+[x for x in group if not x.get("hi")][:30])
    data={"checkedAt":now.isoformat(timespec="seconds"),"sources":status,"sourceDetails":source_details,"items":items}
    PATH.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(source_details))
if __name__=="__main__":
    main()
