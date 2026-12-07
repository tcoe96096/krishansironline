#!/usr/bin/env python3
"""Backfill dated official PIB archive listings, with bounded, repeatable batches."""
import calendar
import argparse
import http.cookiejar
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import date, datetime
from html.parser import HTMLParser
from collect_current_affairs import OUTPUT,CURATED,PREFIX,IST,official_url,plain,posted_date,category,norm
from retain_current_affairs_year import cutoff, months_in_window

class ArchivePage(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.hidden={}
        self.selects={}
        self.select=None
        self.option=None
        self.option_text=[]
        self.li=[]
        self.href=None
        self.anchor=[]
        self.entries=[]
        self.text=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=="input" and a.get("type","").lower()=="hidden" and a.get("name"):
            self.hidden[a["name"]]=a.get("value","")
        if tag=="select" and a.get("name"):
            self.select=a["name"]
            self.selects[self.select]={"options":[],"change":a.get("onchange","")}
        if tag=="option" and self.select:
            self.option=a
            self.option_text=[]
        if tag=="li": self.li.append({"text":[],"links":[]})
        if tag=="a":
            self.href=a.get("href")
            self.anchor=[]
    def handle_data(self,data):
        self.text.append(data)
        if self.option is not None: self.option_text.append(data)
        if self.href: self.anchor.append(data)
        if self.li: self.li[-1]["text"].append(data)
    def handle_endtag(self,tag):
        if tag=="option" and self.select and self.option is not None:
            label=plain(" ".join(self.option_text))
            self.selects[self.select]["options"].append((self.option.get("value",label),label,"selected" in self.option))
            self.option=None
        if tag=="select": self.select=None
        if tag=="a" and self.href:
            link=official_url(self.href)
            if link and self.li:
                self.li[-1]["links"].append((link,plain(" ".join(self.anchor))))
            self.href=None
        if tag=="li" and self.li:
            entry=self.li.pop()
            self.entries.append(entry)

def fetch(opener,url,fields=None):
    req=urllib.request.Request(url,data=urllib.parse.urlencode(fields).encode() if fields is not None else None,
        headers={"User-Agent":"KSOL-Education-Archive/1.0","Accept":"text/html"})
    with opener.open(req,timeout=25) as response:
        if urllib.parse.urlsplit(response.geturl()).hostname not in ("pib.gov.in","www.pib.gov.in"):
            raise ValueError("Unexpected archive host")
        raw=response.read(5_000_001)
        if len(raw)>5_000_000: raise ValueError("Archive page exceeds size limit")
        page=ArchivePage()
        page.feed(raw.decode(response.headers.get_content_charset() or "utf-8",errors="replace"))
        return page

def choose_month(page,month):
    names={calendar.month_name[month].casefold(),calendar.month_abbr[month].casefold()}
    hindi=["","जनवरी","फरवरी","मार्च","अप्रैल","मई","जून","जुलाई","अगस्त","सितंबर","अक्टूबर","नवंबर","दिसंबर"]
    names.add(hindi[month])
    for name,info in page.selects.items():
        opts=info["options"]
        labels={label.casefold() for _,label,_ in opts}
        english=sum(calendar.month_name[m].casefold() in labels or calendar.month_abbr[m].casefold() in labels for m in range(1,13))
        hindi_count=sum(v in labels for v in hindi[1:])
        if "month" not in name.lower() and max(english,hindi_count)<8: continue
        for val,label,_ in opts:
            if label.casefold() in names or (label.isdigit() and int(label)==month):
                return name,val
    raise ValueError("Month selector not found; selectors: "+", ".join(page.selects))

def select_year(page,year):
    for name,info in page.selects.items():
        opts=info["options"]
        labels={label for _,label,_ in opts}
        if "year" not in name.lower() and not any(re.fullmatch(r"20\d{2}",v) for v in labels):
            continue
        for val,label,selected in opts:
            if label==str(year): return name,val,selected
    raise ValueError("Year selector not found; refusing to assume historical year")

def post_selection(opener,url,page,name,value):
    fields=dict(page.hidden)
    for field,info in page.selects.items():
        opts=info["options"]
        if opts: fields[field]=next((v for v,_,selected in opts if selected),opts[0][0])
    fields[name]=value
    change=page.selects[name]["change"]
    target=re.search(r"__doPostBack\(['\"]([^'\"]+)",change)
    fields["__EVENTTARGET"]=target.group(1) if target else name
    fields["__EVENTARGUMENT"]=""
    return fetch(opener,url,fields)

def post_month(opener,url,page,month):
    name,value=choose_month(page,month)
    fields=dict(page.hidden)
    for field,info in page.selects.items():
        opts=info["options"]
        if opts:
            fields[field]=next((v for v,_,selected in opts if selected),opts[0][0])
    fields[name]=value
    change=page.selects[name]["change"]
    target=re.search(r"__doPostBack\(['\"]([^'\"]+)",change)
    fields["__EVENTTARGET"]=target.group(1) if target else name
    fields["__EVENTARGUMENT"]=""
    return fetch(opener,url,fields)

def dated_rows(page,lang,month,today):
    rows={}
    start=cutoff(today).isoformat()
    end=today.isoformat()
    for entry in page.entries:
        if len(entry["links"])!=1: continue
        day=posted_date(" ".join(entry["text"]))
        if not day or not day.startswith(month+"-") or not start<=day<=end: continue
        (key,url),title=entry["links"][0]
        if not 15<=len(title)<=500 or re.search(r"\.{3}|…",title): continue
        if lang=="hi" and not re.search(r"[\u0900-\u097f]",title): continue
        if lang=="en" and not re.search(r"[A-Za-z]",title): continue
        rows[key]={"id":key,"date":day,"category":category(title),"title":{"en":title,"hi":title},
            "summary":{"en":"Read the original official release for details.","hi":"विस्तार के लिए मूल सरकारी विज्ञप्ति पढ़ें।"},
            "relevance":{"en":"Official historical headline; rule-based topic classification.","hi":"मूल सरकारी ऐतिहासिक शीर्षक; नियम आधारित विषय वर्गीकरण।"},
            "source":"PIB — official archive","sourceUrl":url,"automatic":True,
            "languages":[lang],"sourceLinks":{lang:url}}
    return rows

def load(path):
    m=re.search(r"=\s*(\[[\s\S]*\]);\s*$",path.read_text(encoding="utf-8"))
    if not m: raise ValueError("Archive data format changed")
    return json.loads(m.group(1))

def main():
    old=load(OUTPUT)
    known={x["id"] for x in old+load(CURATED)}
    rows={x["id"]:x for x in old}
    titles={(x["date"],lang,norm(x["title"][lang])) for x in old for lang in x["languages"]}
    # Use rolling monthly coverage goals rather than a fixed six-month campaign.
    # Bound network work; repeated daily runs gradually fill sparse months.
    import os
    from collections import Counter
    today=datetime.now(IST).date()
    expand=os.environ.get("KSOL_EXPAND_HISTORICAL_ARCHIVE","").lower()=="true"
    counts=Counter((row["date"][:7],lang) for row in old if cutoff(today).isoformat()<=row["date"]<=today.isoformat() for lang in row["languages"])
    months=months_in_window(today)
    # A rotating tie-breaker avoids permanently retrying a single unavailable month.
    rotation=today.toordinal()%len(months)
    rotated=months[rotation:]+months[:rotation]
    target=600
    added=0
    # Persist each completed batch before the next network operation.
    def checkpoint():
        temp=OUTPUT.with_suffix(".backfill.tmp")
        temp.write_text(PREFIX+json.dumps(sorted(rows.values(),key=lambda x:(x["date"],x["id"]),reverse=True),ensure_ascii=False,indent=2)+";\n",encoding="utf-8")
        temp.replace(OUTPUT)
    for lang,n in (("en",1),("hi",2)):
        eligible=[(year,month) for year,month in rotated if (year,month)!=(today.year,today.month) and (expand or counts[(f"{year}-{month:02d}",lang)]<target)]
        # Choose at most three months, rotate fairly across daily runs.
        for year,month in eligible[:3]:
            url=f"https://www.pib.gov.in/AllRelease.aspx?lang={n}&reg=3"
            key=f"{year}-{month:02d}"
            try:
                opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
                page=fetch(opener,url)
                if year!=today.year:
                    year_name,year_value,selected=select_year(page,year)
                    if not selected: page=post_selection(opener,url,page,year_name,year_value)
                page=post_month(opener,url,page,month)
                candidates=dated_rows(page,lang,key,today)
                print(f"{key} {lang}: {len(candidates)} matching dated official entries",flush=True)
                if not candidates:
                    print(f"WARNING: {key} {lang} archive not confirmed",file=sys.stderr)
                    continue
                count=0
                # Spread the batch across dates and categories instead of exhausting one ministry.
                buckets={}
                for row in candidates.values():
                    buckets.setdefault((row["date"],row["category"]),[]).append(row)
                for i in range(max(map(len,buckets.values()))):
                    for bucket in buckets.values():
                        if i>=len(bucket): continue
                        row=bucket[i]
                        signature=(row["date"],lang,norm(row["title"][lang]))
                        if row["id"] in known or signature in titles: continue
                        rows[row["id"]]=row
                        known.add(row["id"])
                        titles.add(signature)
                        count+=1
                        added+=1
                        if count>=100: break
                    if count>=100: break
                if count: checkpoint()
                print(f"{key} {lang}: added {count}",flush=True)
                time.sleep(1)
            except Exception as exc:
                print(f"WARNING: {key} {lang}: {exc}",file=sys.stderr,flush=True)
    if added: checkpoint()
    print(f"Backfill added {added}; total automatic records {len(rows)}.",flush=True)
    if not added: print("No new dated records. Inspect month coverage and warnings.")
def self_test():
    page=ArchivePage()
    page.feed('<select name="month"><option value="6">June</option><option value="12" selected>December</option></select><select name="year"><option value="2026" selected>2026</option><option value="2027">2027</option></select><ul><li><a href="/PressReleasePage.aspx?PRID=1234567">National science education announcement</a> Posted on: 05 Jun 2026</li><li><a href="/PressReleasePage.aspx?PRID=1234568">Old science education announcement</a> Posted on: 04 Jun 2026</li></ul>')
    assert choose_month(page,6)==("month","6")
    assert select_year(page,2026)==("year","2026",True)
    assert list(dated_rows(page,"en","2026-06",date(2027,6,5)))==["pib-1234567"]
    assert not dated_rows(page,"en","2026-07",date(2027,6,5))
    assert not dated_rows(page,"en","2026-06",date(2027,6,6))
    print("Archive month, year and rolling one-year date checks passed.")
if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--self-test",action="store_true")
    args=parser.parse_args()
    if args.self_test: self_test()
    else: main()
