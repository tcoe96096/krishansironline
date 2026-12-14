#!/usr/bin/env python3
"""Collect official PIB RSS headlines, never invent facts or translations."""
import argparse
import html
import json
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "src/data/automaticCurrentAffairs.ts"
CURATED = ROOT / "src/data/dailyCurrentAffairs.ts"
PREFIX = "import type { DailyAffair } from './dailyCurrentAffairs';\n\nexport const AUTOMATIC_AFFAIRS: (DailyAffair & { automatic: true; languages: ('en' | 'hi')[]; sourceLinks: { en?: string; hi?: string } })[] = "
IST = timezone(timedelta(hours=5, minutes=30))
FEEDS = {lang: f"https://pib.gov.in/RssMain.aspx?ModId=6&Lang={number}&Regid=3" for lang, number in (("en",1),("hi",2))}
RULES = [
 ("Haryana State", r"\bharyana\b|\bkurukshetra\b|\bchandigarh\b|हरियाणा|कुरुक्षेत्र"),
 ("Awards & Honours", r"\baward(s)?\b|\bhonou?r(s|ed)?\b|पुरस्कार|सम्मान"),
 ("Appointments & Obituaries", r"\bappointed\b|\bappointment\b|\bpasses away\b|\bcondolences\b|नियुक्ति|निधन"),
 ("Reports & Indices", r"\bindex\b|\branking\b|\breport\b|\bsurvey\b|सूचकांक|रिपोर्ट|सर्वेक्षण"),
 ("Government Schemes", r"\bscheme\b|\byojana\b|\bmission\b|योजना|मिशन"),
 ("Sports", r"\bsport(s)?\b|\bchampionship\b|\bmedal(s)?\b|\bolympic(s)?\b|खेल|पदक|चैंपियनशिप"),
 ("Important Days", r"\bworld .{1,35} day\b|\binternational .{1,35} day\b|विश्व.{1,35}दिवस|अंतरराष्ट्रीय.{1,35}दिवस"),
 ("Environment", r"\bclimate\b|\benvironment\b|\bbiodiversity\b|\bforest\b|\bwildlife\b|जलवायु|पर्यावरण|वन्यजीव"),
 ("Culture", r"\bheritage\b|\bculture\b|\bfestival\b|\bunesco\b|विरासत|संस्कृति|महोत्सव"),
 ("Economy", r"\beconomy\b|\bbank(ing)?\b|\bgdp\b|\bbudget\b|\btrade\b|\bfinance\b|अर्थव्यवस्था|बैंक|बजट|व्यापार"),
 ("Education & Science", r"\beducation\b|\bscience\b|\btechnology\b|\bisro\b|\bresearch\b|शिक्षा|विज्ञान|प्रौद्योगिकी|इसरो"),
 ("Constitution & Polity", r"\bconstitution\b|\bparliament\b|\belection\b|\bsupreme court\b|संविधान|संसद|निर्वाचन"),
 ("International", r"\bbilateral\b|\binternational\b|\bforeign\b|\bunited nations\b|द्विपक्षीय|अंतरराष्ट्रीय|विदेश"),
]
def plain(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", " ", s or ""))).strip()

def official_url(raw):
    u = urllib.parse.urlsplit(urllib.parse.urljoin("https://www.pib.gov.in/", html.unescape(raw.strip())))
    if u.scheme not in ("https","http") or u.hostname not in ("pib.gov.in","www.pib.gov.in") or u.username or u.password or u.port not in (None,443,80):
        return None
    q = urllib.parse.parse_qs(u.query)
    prids = [v for k, values in q.items() if k.lower()=="prid" for v in values]
    if len(prids)!=1 or not re.fullmatch(r"\d{4,12}",prids[0]):
        return None
    return "pib-"+prids[0], urllib.parse.urlunsplit(("https",u.hostname,u.path,u.query,""))

def day(raw):
    try:
        dt=parsedate_to_datetime(raw)
    except (ValueError,TypeError,OverflowError):
        try: dt=datetime.fromisoformat(raw.replace("Z","+00:00"))
        except (ValueError,TypeError): return None
    if not dt: return None
    if dt.tzinfo is None: dt=dt.replace(tzinfo=IST)
    return dt.astimezone(IST).date().isoformat()

def parse(data,lang,now):
    root=ET.fromstring(data)
    for node in root.iter():
        node.tag=node.tag.rsplit("}",1)[-1]
    result={}
    entries=root.findall(".//item")
    print(f"{lang} RSS items: {len(entries)}")
    for item in entries:
        title=plain(item.findtext("title"))
        link=official_url(item.findtext("link") or "")
        date=day(item.findtext("pubDate") or item.findtext("date") or item.findtext("published") or "")
        if not title or len(title)>500 or not link or not date or not (now-timedelta(days=7)).isoformat() <= date <= now.isoformat():
            continue
        if lang=="hi" and not re.search(r"[\u0900-\u097f]",title): continue
        if lang=="en" and not re.search(r"[A-Za-z]",title): continue
        key,url=link
        result[key]={"date":date,"title":title,"url":url}
    return result

def load(path,marker):
    text=path.read_text(encoding="utf-8")
    match=re.search(marker+r"\s*(\[[\s\S]*\]);\s*$",text)
    if not match: raise ValueError("Unexpected archive format: "+str(path))
    rows=json.loads(match.group(1))
    if not isinstance(rows,list) or any(not isinstance(x,dict) or not x.get("id") for x in rows): raise ValueError("Invalid archive")
    return rows

def norm(s):
    return re.sub(r"[\W_]+","",unicodedata.normalize("NFKC",s).casefold())

def category(titles):
    for name,pattern in RULES:
        if re.search(pattern,titles,re.IGNORECASE): return name
    return "National"

class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.text=[]
        self.links=[]
        self.href=None
        self.anchor=[]
        self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in ("script","style"): self.skip+=1
        if tag=="a":
            self.href=dict(attrs).get("href")
            self.anchor=[]
    def handle_endtag(self,tag):
        if tag in ("script","style") and self.skip: self.skip-=1
        if tag=="a" and self.href:
            self.links.append((self.href,plain(" ".join(self.anchor))))
            self.href=None
    def handle_data(self,data):
        if self.skip: return
        self.text.append(data)
        if self.href: self.anchor.append(data)

def fetch_page(url):
    req=urllib.request.Request(url,headers={"User-Agent":"KSOL-Education-RSS/1.0","Accept":"text/html"})
    with urllib.request.urlopen(req,timeout=12) as response:
        if urllib.parse.urlsplit(response.geturl()).hostname not in ("pib.gov.in","www.pib.gov.in"):
            raise ValueError("Unexpected official page host")
        data=response.read(3_000_001)
        if len(data)>3_000_000: raise ValueError("Oversized official page")
        return data.decode(response.headers.get_content_charset() or "utf-8",errors="replace")

def posted_date(text):
    text=plain(text)
    match=re.search(r"(?:Posted\s+On|प्रविष्टि\s+तिथि|प्रकाशन\s+तिथि|जारी\s+करने\s+की\s+तिथि)\s*[:：]?\s*(\d{1,2})[\s/-]+([A-Za-z]+|\d{1,2})[\s/-]+(\d{4})",text,re.I)
    if not match: return None
    for fmt in ("%d %b %Y","%d %B %Y","%d %m %Y"):
        try: return datetime.strptime(" ".join(match.groups()),fmt).date().isoformat()
        except ValueError: pass
    return None

def list_fallback(lang,today):
    number=1 if lang=="en" else 2
    page=Page()
    page.feed(fetch_page(f"https://www.pib.gov.in/allRel.aspx?reg=48&lang={number}"))
    candidates={}
    for href,title in page.links:
        link=official_url(href)
        if not link or not (12<=len(title)<=500): continue
        if lang=="hi" and not re.search(r"[\u0900-\u097f]",title): continue
        if lang=="en" and not re.search(r"[A-Za-z]",title): continue
        candidates.setdefault(link[0],(link[1],title))
    result={}
    print(f"{lang} listing candidates: {len(candidates)}")
    for key,(url,title) in list(candidates.items())[:30]:
        try:
            direct=f"https://www.pib.gov.in/PressReleseDetailm.aspx?PRID={key[4:]}&lang={number}&reg=48"
            article=Page()
            article.feed(fetch_page(direct))
            date=posted_date(" ".join(article.text))
            if not date or not (today-timedelta(days=7)).isoformat()<=date<=today.isoformat(): continue
            result[key]={"date":date,"title":title,"url":direct}
        except Exception as exc:
            print(f"Release {key} skipped: {exc}",file=sys.stderr)
    print(f"{lang} official list: {len(result)} dated releases")
    return result

def archive_entries(page,lang,today):
    result={}
    for entry in page.entries:
        if len(entry["links"])!=1: continue
        date=posted_date(" ".join(entry["text"]))
        if not date or not (today-timedelta(days=7)).isoformat()<=date<=today.isoformat(): continue
        (key,url),title=entry["links"][0]
        if not 15<=len(title)<=500 or re.search(r"\.{3}|…",title): continue
        if lang=="hi" and not re.search(r"[\u0900-\u097f]",title): continue
        if lang=="en" and not re.search(r"[A-Za-z]",title): continue
        result[key]={"date":date,"title":title,"url":url}
    return result

def archive_fallback(lang,today):
    # Reuse the working official monthly archive parser, without its fixed
    # historical campaign date limits. Do not manufacture today's headlines.
    import http.cookiejar
    from backfill_current_affairs import fetch, select_year, post_selection, post_month, choose_month
    n=1 if lang=="en" else 2
    url=f"https://www.pib.gov.in/AllRelease.aspx?lang={n}&reg=3"
    result={}
    months=sorted({(today.year,today.month),((today-timedelta(days=7)).year,(today-timedelta(days=7)).month)},reverse=True)
    for year,month in months:
        try:
            opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
            page=fetch(opener,url)
            name,value,selected=select_year(page,year)
            if not selected: page=post_selection(opener,url,page,name,value)
            name,value=choose_month(page,month)
            if not any(v==value and selected for v,_,selected in page.selects[name]["options"]):
                page=post_month(opener,url,page,month)
            rows=archive_entries(page,lang,today)
            print(f"{lang} official archive {year}-{month:02d}: {len(rows)} eligible releases",flush=True)
            result.update(rows)
        except Exception as exc:
            print(f"{lang} official archive {year}-{month:02d} unavailable: {exc}",file=sys.stderr)
    return result

# Additional independent sources. Only date-validated, source-linked headlines;
# no inferred translations and no copied full articles.
EXTRA_FEEDS=(
    ("rbi","en","https://rbi.org.in/pressreleases_rss.xml",{"rbi.org.in","www.rbi.org.in","website.rbi.org.in","rbidocs.rbi.org.in"},"RBI — official press releases"),
    ("air","en","https://newsonair.gov.in/feed/",{"newsonair.gov.in","www.newsonair.gov.in"},"Akashvani — official news"),
    ("air","hi","https://newsonair.gov.in/hi/feed/",{"newsonair.gov.in","www.newsonair.gov.in"},"Akashvani — official news"),
)
def extra_url(raw,hosts):
    u=urllib.parse.urlsplit(raw.strip())
    if u.scheme!="https" or u.hostname not in hosts or u.username or u.password or u.port not in (None,443): return None
    if u.path in ("","/","/hi/","/feed/","/hi/feed/"): return None
    return urllib.parse.urlunsplit(("https",u.hostname,u.path,u.query,""))

def clean_extra_title(title):
    return re.sub(r"\s+\d+\s+(?:minutes?|hours?|days?)\s+ago(?:\s+\d[\d,]*)?\s*$", "", plain(title), flags=re.I).strip()

def extra_excerpt(raw, lang, title):
    # Small attributed extract, not an inferred article or a copied full story.
    text=plain(raw)
    if not text or re.search(r"read more|click here|the post .* appeared first",text,re.I): return None
    if norm(text)==norm(title): return None
    if lang=="hi" and not re.search(r"[\u0900-\u097f]",text): return None
    if lang=="en" and (not re.search(r"[A-Za-z]",text) or re.search(r"[\u0900-\u097f]",text)): return None
    for sentence in re.split(r"(?<=[.!?।])\s+",text):
        words=sentence.split()
        if len(words)<10 or norm(sentence)==norm(title): continue
        clip=" ".join(words[:25])
        if len(clip)<55: continue
        if len(words)>25: clip=clip.rstrip(".,;:।")+"…"
        return ("Official source excerpt: " if lang=="en" else "मूल सरकारी विज्ञप्ति का अंश: ")+clip
    return None

def parse_extra(data,source,lang,hosts,label,today):
    import hashlib
    root=ET.fromstring(data)
    for node in root.iter(): node.tag=node.tag.rsplit("}",1)[-1]
    rows={}
    for item in root.findall(".//item"):
        title=clean_extra_title(item.findtext("title"))
        url=extra_url(item.findtext("link") or "",hosts)
        date=day(item.findtext("pubDate") or item.findtext("date") or item.findtext("published") or "")
        if not url or not 5<=len(title)<=500 or not date or not (today-timedelta(days=7)).isoformat()<=date<=today.isoformat(): continue
        if lang=="hi" and not re.search(r"[\u0900-\u097f]",title): continue
        if lang=="en" and (not re.search(r"[A-Za-z]",title) or re.search(r"[\u0900-\u097f]",title)): continue
        key=source+"-"+lang+"-"+hashlib.sha256(url.encode()).hexdigest()[:24]
        rows[key]={"id":key,"date":date,"category":"Economy" if source=="rbi" else category(title),
            "title":{"en":title,"hi":title},"summary":{"en":"Read the original official release for details.","hi":"विस्तार के लिए मूल सरकारी विज्ञप्ति पढ़ें।"},
            "relevance":{"en":"Automatically collected official headline; topic classification is rule-based.","hi":"स्वतः संग्रहित सरकारी शीर्षक; विषय वर्गीकरण नियम आधारित है।"},
            "source":label,"sourceUrl":url,"automatic":True,"languages":[lang],"sourceLinks":{lang:url}}
        excerpt=extra_excerpt(item.findtext("description") or item.findtext("encoded") or "",lang,title)
        if excerpt: rows[key]["summary"][lang]=excerpt
    return rows

def air_html_fallback(lang,today,hosts,label):
    # RSS may be unavailable while the public news pages are reachable.
    # Validate dates on the article itself, never use the crawl date.
    from concurrent.futures import ThreadPoolExecutor
    import hashlib
    def read_page(url):
        req=urllib.request.Request(url,headers={"User-Agent":"KSOL-Education/1.0","Accept":"text/html"})
        with urllib.request.urlopen(req,timeout=12) as response:
            if urllib.parse.urlsplit(response.geturl()).hostname not in hosts: raise ValueError("Unexpected source host")
            data=response.read(3_000_001)
            if len(data)>3_000_000: raise ValueError("Oversized article")
            page=Page()
            page.feed(data.decode(response.headers.get_content_charset() or "utf-8",errors="replace"))
            return page
    root="https://www.newsonair.gov.in/"+("hi/" if lang=="hi" else "")
    try:
        listing=read_page(root)
    except Exception as exc:
        print(f"WARNING: Akashvani {lang} HTML listing unavailable: {exc}",file=sys.stderr)
        try:
            root=root.replace("https://www.newsonair.gov.in/", "https://newsonair.gov.in/")
            listing=read_page(root)
        except Exception as err:
            print(f"WARNING: Akashvani {lang} alternate listing unavailable: {err}",file=sys.stderr)
            return {}
    candidates={}
    for raw,title in listing.links:
        title=clean_extra_title(title)
        url=extra_url(urllib.parse.urljoin(root,raw),hosts)
        if not url or not 5<=len(title)<=250 or title.endswith(("…","...")): continue
        p=urllib.parse.urlsplit(url)
        if p.query or p.path.startswith(("/category/","/tag/","/wp-","/author/")): continue
        if "-" not in p.path.rstrip("/").split("/")[-1]: continue
        if lang=="hi" and not re.search(r"[\u0900-\u097f]",title): continue
        if lang=="en" and (not re.search(r"[A-Za-z]",title) or re.search(r"[\u0900-\u097f]",title)): continue
        candidates.setdefault(url,title)
    def get(item):
        url,title=item
        try:
            page=read_page(url)
            body=plain(" ".join(page.text))
            # Require an explicit publication timestamp adjacent to publisher label.
            m=re.search(r"News\s+On\s+AIR\s*\|\s*([A-Za-z]+\s+\d{1,2},\s*\d{4})\s+\d{1,2}:\d{2}\s*(?:AM|PM)",body,re.I)
            if not m: return None
            date=datetime.strptime(m.group(1),"%B %d, %Y").date().isoformat()
            if not (today-timedelta(days=7)).isoformat()<=date<=today.isoformat(): return None
            key="air-"+lang+"-"+hashlib.sha256(url.encode()).hexdigest()[:24]
            result={"id":key,"date":date,"category":category(title),"title":{"en":title,"hi":title},
                "summary":{"en":"Read the original official release for details.","hi":"विस्तार के लिए मूल सरकारी विज्ञप्ति पढ़ें।"},
                "relevance":{"en":"Automatically collected official headline; topic classification is rule-based.","hi":"स्वतः संग्रहित सरकारी शीर्षक; विषय वर्गीकरण नियम आधारित है।"},
                "source":label,"sourceUrl":url,"automatic":True,"languages":[lang],"sourceLinks":{lang:url}}
            # Read the exact WordPress post, not the listing or unrelated news.
            slug=urllib.parse.unquote(urllib.parse.urlsplit(url).path.rstrip("/").split("/")[-1])
            endpoint=root+"wp-json/wp/v2/posts?"+urllib.parse.urlencode({"slug":slug,"per_page":1,"_fields":"slug,date,title,excerpt,content,link"})
            try:
                req=urllib.request.Request(endpoint,headers={"User-Agent":"KSOL-Education/1.0","Accept":"application/json"})
                with urllib.request.urlopen(req,timeout=8) as response:
                    if urllib.parse.urlsplit(response.geturl()).hostname not in hosts: raise ValueError("Unexpected source host")
                    data=response.read(1_000_001)
                    if len(data)>1_000_000: raise ValueError("Oversized response")
                for post in json.loads(data):
                    if post.get("slug")!=slug or str(post.get("date",""))[:10]!=date: continue
                    post_link=extra_url(post.get("link",""),hosts)
                    if not post_link or urllib.parse.urlsplit(post_link).path.rstrip("/")!=urllib.parse.urlsplit(url).path.rstrip("/"): continue
                    actual=clean_extra_title(post.get("title",{}).get("rendered",""))
                    if actual and len(actual)<=500:
                        result["title"]={"en":actual,"hi":actual}
                        result["category"]=category(actual)
                    detail=extra_excerpt(post.get("excerpt",{}).get("rendered",""),lang,actual) or extra_excerpt(post.get("content",{}).get("rendered",""),lang,actual)
                    if detail: result["summary"][lang]=detail
                    break
            except Exception: pass
            return result
        except Exception: return None
    with ThreadPoolExecutor(max_workers=4) as pool:
        rows={row["id"]:row for row in pool.map(get,list(candidates.items())[:16]) if row}
    print(f"Akashvani HTML {lang}: {len(rows)} eligible dated articles",flush=True)
    return rows

GALLERIES = (
    ("PIB", "https://www.pib.gov.in/PhotoCategories.aspx?MenuId=8&lang=1&reg=3",
     r"https://static\.pib\.gov\.in/WriteReadData/Gallery/PhotoGallery/\d{4}/[a-z]+/[TH]\d+\.jpe?g"),
    ("PM India", "https://www.pmindia.gov.in/en/image-gallery/",
     r"https://www\.pmindia\.gov\.in/wp-content/uploads/\d{4}/\d{2}/[\w.-]+\.jpe?g"),
)

class GalleryCaptions(HTMLParser):
    def __init__(self, pattern, today):
        super().__init__()
        self.pattern, self.today, self.entries = pattern, today, {}
    def handle_starttag(self, tag, attrs):
        if tag != "img": return
        a=dict(attrs)
        url=a.get("src") or ""
        if not re.fullmatch(self.pattern,url,re.I): return
        title=plain(a.get("alt") or a.get("title") or "").replace("\x92","’")
        if not 25<=len(title)<=400 or re.search(r"©|copyright|courtesy|photo credit|third.party|reuters|associated press|PTI photo",title,re.I): return
        matches=re.findall(r"\b[A-Z][a-z]+ \d{1,2}, \d{4}\b",title)
        if len(matches)!=1: return
        try: day=datetime.strptime(matches[0],"%B %d, %Y").date()
        except ValueError: return
        if day!=self.today: return
        self.entries.setdefault(norm(title),(title,url))

def gallery_reports(today):
    import hashlib
    from concurrent.futures import ThreadPoolExecutor
    def read(spec):
        name,url,pattern=spec
        try:
            req=urllib.request.Request(url,headers={"User-Agent":"KSOL-Education/1.0","Accept":"text/html"})
            with urllib.request.urlopen(req,timeout=18) as response:
                final=urllib.parse.urlsplit(response.geturl())
                if final.scheme!="https" or final.hostname!=urllib.parse.urlsplit(url).hostname: return {}
                body=response.read(3000001)
                if len(body)>3000000: return {}
            parser=GalleryCaptions(pattern,today)
            parser.feed(body.decode("utf8","replace"))
            print("Official gallery",name,"dated captions",len(parser.entries),flush=True)
            return {k:(name,*v) for k,v in parser.entries.items()}
        except Exception as exc:
            print("Gallery unavailable",name,type(exc).__name__,flush=True)
            return {}
    rows={}
    with ThreadPoolExecutor(max_workers=2) as pool:
        for entries in pool.map(read,GALLERIES):
            for normalized,(name,title,url) in entries.items():
                key="gallery-"+hashlib.sha256((today.isoformat()+normalized).encode()).hexdigest()[:24]
                rows.setdefault(key,dict(id=key,date=today.isoformat(),category=category(title),
                    title={"en":title,"hi":title},languages=["en"],automatic=True,
                    summary={"en":"Official photograph from "+name+".","hi":name+" का आधिकारिक चित्र।"},
                    relevance={"en":"Dated official photo report.","hi":"दिनांक सहित आधिकारिक फोटो समाचार।"},
                    source=name+" — official photo gallery",sourceUrl=url,sourceLinks={"en":url}))
    return rows

def collect_extra(today):
    rows={}
    for source,lang,url,hosts,label in EXTRA_FEEDS:
        items={}
        urls=[url]
        if source=="air":
            urls.append(url.replace("https://newsonair.gov.in/", "https://www.newsonair.gov.in/"))
        for feed_url in urls:
            if sum(row["date"] == today.isoformat() for row in items.values()) >= 12:
                break
            try:
                req=urllib.request.Request(feed_url,headers={"User-Agent":"KSOL-Education-RSS/1.0","Accept":"application/rss+xml,application/xml,text/xml"})
                with urllib.request.urlopen(req,timeout=15) as response:
                    if urllib.parse.urlsplit(response.geturl()).hostname not in hosts: raise ValueError("Unexpected source host")
                    data=response.read(3_000_001)
                if len(data)>3_000_000 or b"<!DOCTYPE" in data.upper() or b"<!ENTITY" in data.upper(): raise ValueError("Unsafe or oversized XML")
                items.update(parse_extra(data,source,lang,hosts,label,today))
                print(f"{label} {lang}: {len(items)} eligible releases",flush=True)
                if not items: print(f"WARNING: {source} {lang}: no eligible dated records",file=sys.stderr)
                rows.update(items)
            except Exception as exc:
                print(f"WARNING: {source} {lang} unavailable: {exc}",file=sys.stderr,flush=True)
        if source=="air" and sum(row["date"] == today.isoformat() for row in items.values()) < 12:
            # A reachable RSS feed can still contain only yesterday's news.
            for key, row in air_html_fallback(lang,today,hosts,label).items():
                rows.setdefault(key,row)
    return rows

def collect():
    today=datetime.now(IST).date()
    feeds={}
    for lang,url in FEEDS.items():
        try:
            req=urllib.request.Request(url,headers={"User-Agent":"KSOL-Education-RSS/1.0","Accept":"application/rss+xml,application/xml,text/xml"})
            with urllib.request.urlopen(req,timeout=30) as response:
                if urllib.parse.urlsplit(response.geturl()).hostname not in ("pib.gov.in","www.pib.gov.in"): raise ValueError("Unexpected feed host")
                data=response.read(3_000_001)
            if len(data)>3_000_000 or b"<!DOCTYPE" in data.upper() or b"<!ENTITY" in data.upper(): raise ValueError("Unsafe or oversized XML")
            feeds[lang]=parse(data,lang,today)
            if not feeds[lang]: raise ValueError("No eligible dated entries")
            print(f"{lang}: {len(feeds[lang])} eligible releases")
        except Exception as exc:
            print(f"{lang} feed unavailable: {exc}",file=sys.stderr)
            feeds[lang]={}
        if sum(row["date"] == today.isoformat() for row in feeds[lang].values()) < 12:
            for key, row in archive_fallback(lang,today).items():
                feeds[lang].setdefault(key,row)
        if sum(row["date"] == today.isoformat() for row in feeds[lang].values()) < 12:
            try:
                for key, row in list_fallback(lang,today).items():
                    feeds[lang].setdefault(key,row)
            except Exception as exc: print(f"{lang} official listing unavailable: {exc}",file=sys.stderr)
    extra=collect_extra(today)
    extra.update(gallery_reports(today))
    if not any(feeds.values()) and not extra: raise RuntimeError("No eligible official source releases; existing archive unchanged")
    if not any(feeds.values()): print("WARNING: PIB unavailable; using independent sources",file=sys.stderr)
    old=load(OUTPUT,r"export const AUTOMATIC_AFFAIRS: [^\n]+ =")
    curated=load(CURATED,r"export const DAILY_AFFAIRS: DailyAffair\[\] =")
    curated_ids={x["id"] for x in curated}
    for x in curated:
        link=official_url(x.get("sourceUrl",""))
        if link: curated_ids.add(link[0])
    curated_titles={norm(v) for x in curated for v in x.get("title",{}).values()}
    rows={x["id"]:x for x in old}
    changed=0
    for key in sorted(set(feeds["en"])|set(feeds["hi"])):
        if key in curated_ids: continue
        pair={lang:feed[key] for lang,feed in feeds.items() if key in feed}
        if any(norm(x["title"]) in curated_titles for x in pair.values()): continue
        prior=rows.get(key)
        if prior:
            for lang in prior["languages"]:
                if lang not in pair:
                    pair[lang]={"date":prior["date"],"title":prior["title"][lang],"url":prior["sourceLinks"][lang]}
        if len({x["date"] for x in pair.values()})!=1:
            print("Conflicting source dates; skipping",key)
            continue
        first=pair.get("en") or pair["hi"]
        title={lang:(pair[lang]["title"] if lang in pair else first["title"]) for lang in FEEDS}
        row={"id":key,"date":first["date"],"category":category(" ".join(x["title"] for x in pair.values())),
             "title":title,"summary":{"en":"Read the original official release for details.","hi":"विस्तार के लिए मूल सरकारी विज्ञप्ति पढ़ें।"},
             "relevance":{"en":"Automatically collected official headline; topic classification is rule-based.","hi":"स्वतः संग्रहित सरकारी शीर्षक; विषय वर्गीकरण नियम आधारित है।"},
             "source":"PIB — official RSS","sourceUrl":first["url"],"automatic":True,
             "languages":sorted(pair),"sourceLinks":{lang:pair[lang]["url"] for lang in sorted(pair)}}
        if prior:
            # The daily feed may use a different URL for the same release.
            # Preserve verified language pair and source excerpts, rather than
            # replacing historical metadata with the initial headline defaults.
            if prior["date"]!=row["date"]:
                print("Conflicting archived date; skipping",key)
                continue
            for lang in prior["languages"]:
                row["title"][lang]=prior["title"][lang]
                row["sourceLinks"][lang]=prior["sourceLinks"][lang]
                row["summary"][lang]=prior["summary"][lang]
            row["languages"]=sorted(set(prior["languages"])|set(row["languages"]))
            row["sourceUrl"]=prior["sourceUrl"]
            row["source"]=prior["source"]
            row["category"]=prior["category"]
            row["relevance"]=prior["relevance"]
        if prior!=row:
            rows[key]=row
            changed+=1
    for key,row in extra.items():
        lang=row["languages"][0]
        if norm(row["title"][lang]) in curated_titles: continue
        prior=rows.get(key)
        if prior:
            if prior["date"]!=row["date"] or prior["sourceUrl"]!=row["sourceUrl"]: continue
            revised=dict(prior, title={k:clean_extra_title(v) for k,v in row["title"].items()}, summary=dict(prior["summary"]),category=row["category"])
            if row["summary"][lang].startswith(("Official source excerpt: ","मूल सरकारी विज्ञप्ति का अंश: ")):
                revised["summary"][lang]=row["summary"][lang]
            if revised!=prior: rows[key]=revised;changed+=1
            continue
        rows[key]=row
        changed+=1
    # Clean historical Akashvani listing suffixes as well.
    for key,row in list(rows.items()):
        if not key.startswith("air-"): continue
        title={k:clean_extra_title(v) for k,v in row["title"].items()}
        if title!=row["title"]:
            rows[key]=dict(row,title=title,category=category(title[row["languages"][0]]))
            changed+=1
    allrows=sorted(rows.values(),key=lambda x:(x["date"],x["id"]),reverse=True)
    if changed:
        temp=OUTPUT.with_suffix(".tmp")
        temp.write_text(PREFIX+json.dumps(allrows,ensure_ascii=False,indent=2)+";\n",encoding="utf-8")
        temp.replace(OUTPUT)
    print(f"Changed {changed}; archive contains {len(allrows)} automatic headlines; curated archive untouched.")
    return changed

def self_test():
    from datetime import date
    fixture=b'<rss><channel><item><title>Science award</title><link>https://pib.gov.in/PressReleasePage.aspx?PRID=1234567</link><pubDate>Sat, 05 Dec 2026 07:00:00 +0530</pubDate></item><item><title>Bad</title><link>https://example.com/?PRID=1234568</link><pubDate>Sat, 05 Dec 2026 07:00:00 +0530</pubDate></item></channel></rss>'
    rows=parse(fixture,"en",date(2026,12,5))
    assert list(rows)==["pib-1234567"]
    assert rows["pib-1234567"]["date"]=="2026-12-05"
    assert category("Science award")=="Awards & Honours"
    assert not parse(fixture,"hi",date(2026,12,5))
    assert not parse(fixture,"en",date(2026,12,4))
    assert official_url("https://pib.gov.in.evil.example/?PRID=1234567") is None
    assert official_url("https://pib.gov.in/?PRID=1234567&PRID=1234568") is None
    assert posted_date("Posted On: 05 DEC 2026 5:30PM by PIB Delhi")=="2026-12-05"
    assert posted_date("प्रविष्टि तिथि: 05 DEC 2026")=="2026-12-05"
    from types import SimpleNamespace
    fixture=SimpleNamespace(entries=[
        {"links":[(("pib-1234567","https://pib.gov.in/?PRID=1234567"),"National science education announcement")],"text":["Posted On: 06 DEC 2026"]},
        {"links":[(("pib-1234568","https://pib.gov.in/?PRID=1234568"),"Future science education announcement")],"text":["Posted On: 07 DEC 2026"]},
        {"links":[(("pib-1234569","https://pib.gov.in/?PRID=1234569"),"Stale science education announcement")],"text":["Posted On: 28 NOV 2026"]}])
    assert list(archive_entries(fixture,"en",date(2026,12,6)))==["pib-1234567"]
    assert not archive_entries(fixture,"hi",date(2026,12,6))
    extra_fixture=b'<rss><channel><item><title>Monetary policy statement published</title><link>https://rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=123</link><pubDate>Sun, 06 Dec 2026 07:00:00 +0530</pubDate></item><item><title>Untrusted headline must be rejected</title><link>https://example.com/news</link><pubDate>Sun, 06 Dec 2026 07:00:00 +0530</pubDate></item></channel></rss>'
    extra_test=parse_extra(extra_fixture,"rbi","en",{"rbi.org.in"},"RBI",date(2026,12,6))
    assert len(extra_test)==1 and next(iter(extra_test.values()))["languages"]==["en"]
    assert not parse_extra(extra_fixture,"rbi","en",{"rbi.org.in"},"RBI",date(2026,12,5))
    assert clean_extra_title("Oil prices down 3 hours ago 865")=="Oil prices down"
    assert clean_extra_title("Inflation falls to 3 percent")=="Inflation falls to 3 percent"
    assert extra_excerpt("The central bank published the latest official monetary policy statement on Sunday.","en","Monetary policy").startswith("Official source excerpt: ")
    print("RSS parser, live archive dates, multi-source validation and classification tests passed.")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--self-test",action="store_true")
    args=parser.parse_args()
    if args.self_test: self_test()
    else: collect()
