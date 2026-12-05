#!/usr/bin/env python3
"""Add short, explicitly attributed excerpts from official dated releases.
Never generate or infer a factual summary from an unavailable source.
"""
import json
import re
from html.parser import HTMLParser
from datetime import datetime
from collect_current_affairs import OUTPUT,PREFIX,IST,fetch_page,posted_date,plain,load

MARKER=r"export const AUTOMATIC_AFFAIRS: [^\n]+ ="
DEFAULT={"en":"Read the original official release for details.","hi":"विस्तार के लिए मूल सरकारी विज्ञप्ति पढ़ें।"}
LABEL={"en":"Official source excerpt: ","hi":"मूल सरकारी विज्ञप्ति का अंश: "}

class Release(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts=[]
        self.paragraphs=[]
        self.current=None
        self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in ("script","style","noscript"): self.skip+=1
        if tag=="p" and not self.skip: self.current=[]
    def handle_data(self,data):
        if self.skip: return
        self.parts.append(data)
        if self.current is not None: self.current.append(data)
    def handle_endtag(self,tag):
        if tag in ("script","style","noscript") and self.skip: self.skip-=1
        if tag=="p" and self.current is not None:
            self.paragraphs.append((len(self.parts),plain(" ".join(self.current))))
            self.current=None

def excerpt(page,language,expected_date,expected_id):
    alltext=plain(" ".join(page.parts))
    if posted_date(alltext)!=expected_date: return None
    ids=re.findall(r"(?:Release\s*ID|रिलीज़?\s*आईडी|विज्ञप्ति\s*आईडी)\s*[:：]\s*(\d+)",alltext,re.I)
    if expected_id not in ids: return None
    posted=False
    for end,paragraph in page.paragraphs:
        before=plain(" ".join(page.parts[:end]))
        if not posted_date(before): continue
        if re.search(r"Release\s*ID|Visitor\s*Counter|Read this release in|रिलीज़?\s*आईडी",before,re.I): break
        if posted_date(paragraph): continue
        if language=="hi" and not re.search(r"[\u0900-\u097f]",paragraph): continue
        if language=="en" and re.search(r"[\u0900-\u097f]",paragraph): continue
        for sentence in re.split(r"(?<=[.!?।])\s+",paragraph):
            sentence=sentence.strip()
            if not 10<=len(sentence.split())<=25 or not 55<=len(sentence)<=240: continue
            if not sentence.endswith((".","।","!","?")): continue
            if re.search(r"https?://|www\.|click here|read more|copyright|visitor|^\W|^[*]",sentence,re.I): continue
            return LABEL[language]+sentence
    return None

def save(rows):
    tmp=OUTPUT.with_suffix(".excerpt.tmp")
    tmp.write_text(PREFIX+json.dumps(rows,ensure_ascii=False,indent=2)+";\n",encoding="utf-8")
    tmp.replace(OUTPUT)

def main():
    rows=load(OUTPUT,MARKER)
    from concurrent.futures import ThreadPoolExecutor, as_completed
    from collect_current_affairs import official_url
    # Group by original source URL and language; reuse only the same verified
    # release and date for both records of an official bilingual pair.
    groups={}
    for item in rows:
        for lang in item["languages"]:
            url=item["sourceLinks"].get(lang)
            if not url or item["summary"][lang]!=DEFAULT[lang]: continue
            groups.setdefault((url,lang,item["date"]),[]).append(item)
    todo=list(groups)
    if not todo: return
    offset=(datetime.now(IST).date().toordinal()*48)%len(todo)
    candidates=list(dict.fromkeys(todo[:12]+(todo[offset:]+todo[:offset])[:48]))
    def read(key):
        url,lang,date=key
        source=official_url(url)
        if not source: return None
        page=Release()
        page.feed(fetch_page(url))
        return excerpt(page,lang,date,source[0][4:])
    count=0
    # Only three simultaneous public source requests; writes stay serial.
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures={pool.submit(read,key):key for key in candidates}
        for future in as_completed(futures):
            key=futures[future]
            try:
                result=future.result()
                if not result: continue
                for item in groups[key]:
                    item["summary"][key[1]]=result
                    count+=1
                save(rows)
            except Exception as exc:
                print(f"Excerpt skipped: {key[0]}: {exc}",flush=True)
    print(f"Added {count} short official source excerpts.",flush=True)

def self_test():
    page=Release()
    page.feed("<h1>Official notice</h1><div>Posted On: 05 DEC 2026 7:00PM</div><p>The ministry announced a new public education programme for rural schools on Saturday.</p><div>(Release ID: 1234567)</div>")
    assert excerpt(page,"en","2026-12-05","1234567").startswith(LABEL["en"])
    assert excerpt(page,"en","2026-12-04","1234567") is None
    assert excerpt(page,"en","2026-12-05","9999999") is None
    print("Official excerpt date, release ID and length validation passed.")
if __name__=="__main__":
    import sys
    if "--self-test" in sys.argv: self_test()
    else: main()
