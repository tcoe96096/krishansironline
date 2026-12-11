#!/usr/bin/env python3
"""Add short, explicitly attributed excerpts from official dated releases.
Never generate or infer a factual summary from an unavailable source.
"""
import json
import re
import time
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
        # Long official paragraphs may contain no eligible standalone sentence.
        # Keep a clearly marked, verbatim short excerpt, never an inferred summary.
        if len(paragraph.split())>=12 and not re.search(r"https?://|www\.|click here|read more|copyright|visitor|^\W",paragraph,re.I):
            words=paragraph.split()[:25]
            while words and len(" ".join(words))>235: words.pop()
            snippet=" ".join(words)
            if len(words)>=10 and len(snippet)>=55:
                return LABEL[language]+snippet.rstrip(".,;:।")+"…"
    return None

def save(rows):
    tmp=OUTPUT.with_suffix(".excerpt.tmp")
    tmp.write_text(PREFIX+json.dumps(rows,ensure_ascii=False,indent=2)+";\n",encoding="utf-8")
    tmp.replace(OUTPUT)

def select_candidates(groups,now,limit=180):
    """Give recent releases priority, then rotate across month, language and topic."""
    if limit<=0: return []
    todo=sorted(groups,key=lambda k:(k[2],k[1],k[0]),reverse=True)
    recent=todo[:min(24,max(1,limit//3))]
    buckets={}
    for key in todo[len(recent):]:
        category=groups[key][0]["category"]
        buckets.setdefault((key[2][:7],key[1],category),[]).append(key)
    if not buckets: return recent
    slot=now.date().toordinal()*24+now.hour
    order=sorted(buckets)
    shift=slot%len(order)
    order=order[shift:]+order[:shift]
    # Rotate within each bucket too, so unparseable releases cannot block older records.
    for k in order:
        values=buckets[k]
        offset=slot%len(values)
        buckets[k]=values[offset:]+values[:offset]
    result=list(recent)
    for i in range(max(map(len,buckets.values()))):
        for k in order:
            if i<len(buckets[k]): result.append(buckets[k][i])
            if len(result)>=limit: return result[:limit]
    return result[:limit]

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
    if not groups: return
    candidates=select_candidates(groups,datetime.now(IST))
    print(f"Selected {len(candidates)} of {len(groups)} missing dated source excerpts.",flush=True)
    def read(key):
        url,lang,date=key
        source=official_url(url)
        if not source: return (None,"invalid_source")
        expected_id=source[0][4:]
        # Archive listing links often omit language and use the older desktop
        # template. Request the exact release ID on the explicit language page
        # already used by the daily collector; still verify date, ID and text.
        number=1 if lang=="en" else 2
        direct=f"https://www.pib.gov.in/PressReleseDetailm.aspx?PRID={expected_id}&lang={number}&reg=48"
        page=Release()
        page.feed(fetch_page(direct))
        result=excerpt(page,lang,date,expected_id)
        if result: return (result,"verified")
        alltext=plain(" ".join(page.parts))
        if posted_date(alltext)!=date: return (None,"date_mismatch_or_missing")
        ids=re.findall(r"(?:Release\s*ID|रिलीज़?\s*आईडी|विज्ञप्ति\s*आईडी)\s*[:：]\s*(\d+)",alltext,re.I)
        if expected_id not in ids: return (None,"release_id_missing")
        return (None,"no_eligible_sentence")
    count=0
    outcomes={}
    # Keep only three concurrent requests; checkpoint each small batch.
    # Leave headroom under the workflow's four-minute step timeout.
    deadline=time.monotonic()+170
    with ThreadPoolExecutor(max_workers=3) as pool:
        for start in range(0,len(candidates),9):
            if time.monotonic()>=deadline:
                print("Time budget reached; remaining sources deferred.",flush=True)
                break
            previous=count
            futures={pool.submit(read,key):key for key in candidates[start:start+9]}
            for future in as_completed(futures):
                key=futures[future]
                try:
                    result,reason=future.result()
                    outcomes[reason]=outcomes.get(reason,0)+1
                    if not result: continue
                    for item in groups[key]:
                        item["summary"][key[1]]=result
                        count+=1
                except Exception as exc:
                    outcomes["request_error"]=outcomes.get("request_error",0)+1
                    print(f"Excerpt skipped: {key[0]}: {exc}",flush=True)
            if count>previous: save(rows)
    print("Excerpt outcomes: "+json.dumps(outcomes,sort_keys=True),flush=True)
    print(f"Added {count} short official source excerpts.",flush=True)

def self_test():
    page=Release()
    page.feed("<h1>Official notice</h1><div>Posted On: 05 DEC 2026 7:00PM</div><p>The ministry announced a new public education programme for rural schools on Saturday.</p><div>(Release ID: 1234567)</div>")
    assert excerpt(page,"en","2026-12-05","1234567").startswith(LABEL["en"])
    assert excerpt(page,"en","2026-12-04","1234567") is None
    assert excerpt(page,"en","2026-12-05","9999999") is None
    sample={(f"https://www.pib.gov.in/{topic}/{i}",lang,f"2026-{month:02d}-05"):[{"category":topic}]
            for month in range(6,13) for lang in ("en","hi") for topic in ("National","Sports")
            for i in range(5)}
    selected=select_candidates(sample,datetime(2026,12,5,7),60)
    assert len(selected)==60 and len(set(selected))==60
    assert {k[2][:7] for k in selected}=={f"2026-{m:02d}" for m in range(6,13)}
    assert {k[1] for k in selected}=={"en","hi"}
    assert not select_candidates({},datetime(2026,12,5,7))
    assert select_candidates(sample,datetime(2026,12,5,7),1)==selected[:1]
    print("Official excerpt date, release ID, length and balanced archive selection checks passed.")
if __name__=="__main__":
    import sys
    if "--self-test" in sys.argv: self_test()
    else: main()
