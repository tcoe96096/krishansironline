#!/usr/bin/env python3
"""Link official language editions only when PIB itself links the matching release.
No guessed translations, fuzzy title matching, or paid services.
"""
import json
import re
import time
from datetime import datetime
from collect_current_affairs import OUTPUT, PREFIX, IST, Page, fetch_page, official_url, posted_date, plain, load

MARKER=r"export const AUTOMATIC_AFFAIRS: [^\n]+ ="
LANG_LABELS={"en":{"english"},"hi":{"hindi","हिन्दी","हिंदी","हिन्‍दी"}}

def linked_ids(page,language):
    matches=set()
    for href,label in page.links:
        if plain(label).casefold() not in LANG_LABELS[language]: continue
        link=official_url(href)
        if link: matches.add(link[0])
    return matches

def save(rows):
    temp=OUTPUT.with_suffix(".pair.tmp")
    temp.write_text(PREFIX+json.dumps(sorted(rows.values(),key=lambda x:(x["date"],x["id"]),reverse=True),ensure_ascii=False,indent=2)+";\n",encoding="utf-8")
    temp.replace(OUTPUT)

def main():
    records=load(OUTPUT,MARKER)
    rows={x["id"]:x for x in records}
    singles=[x for x in records if x["languages"]==["en"]]
    from concurrent.futures import ThreadPoolExecutor, as_completed
    # Prioritize recent headlines while rotating through historical releases.
    recent=singles[:12]
    older=singles[12:]
    now=datetime.now(IST)
    offset=((now.date().toordinal()*24+now.hour)*108)%len(older) if older else 0
    candidates=recent+(older[offset:]+older[:offset])[:108]
    print(f"Selected {len(candidates)} official releases for bilingual verification.",flush=True)
    def verified_page(item,lang):
        source=official_url(item["sourceLinks"][lang])
        if not source or source[0]!=item["id"]: return None
        number=1 if lang=="en" else 2
        url=f"https://www.pib.gov.in/PressReleseDetailm.aspx?PRID={source[0][4:]}&lang={number}&reg=48"
        page=Page()
        page.feed(fetch_page(url))
        body=plain(" ".join(page.text))
        ids=re.findall(r"(?:Release\s*ID|रिलीज़?\s*आईडी|विज्ञप्ति\s*आईडी)\s*[:：]\s*(\d+)",body,re.I)
        if posted_date(body)!=item["date"] or source[0][4:] not in ids: return None
        return page
    def check(item):
        page=verified_page(item,"en")
        if page is None: return None,"source_date_or_id_unverified"
        links=linked_ids(page,"hi")
        eligible=[rows[k] for k in links if k in rows and k!=item["id"] and rows[k]["date"]==item["date"] and rows[k]["languages"]==["hi"]]
        if len(eligible)!=1: return None,"no_unique_archived_counterpart"
        other=eligible[0]
        reverse=verified_page(other,"hi")
        if reverse is None or item["id"] not in linked_ids(reverse,"en"): return None,"reciprocal_link_unverified"
        return (item["id"],other["id"]),"verified_pair"
    paired=0
    # Workers only read an immutable snapshot. Commit verified pairs afterwards.
    confirmed=[]
    outcomes={}
    # Each check may fetch two pages. Bound submission batches and stop
    # before the four-minute workflow timeout; retain all confirmed matches.
    deadline=time.monotonic()+155
    with ThreadPoolExecutor(max_workers=3) as pool:
        for start in range(0,len(candidates),6):
            if time.monotonic()>=deadline:
                print("Bilingual time budget reached; remaining sources deferred.",flush=True)
                break
            futures={pool.submit(check,item):item["id"] for item in candidates[start:start+6]}
            for future in as_completed(futures):
                try:
                    pair,reason=future.result()
                    outcomes[reason]=outcomes.get(reason,0)+1
                    if pair: confirmed.append(pair)
                except Exception as exc:
                    outcomes["request_error"]=outcomes.get("request_error",0)+1
                    print(f"Pair skipped {futures[future]}: {exc}",flush=True)
    for en_id,hi_id in confirmed:
        item,other=rows[en_id],rows[hi_id]
        if item["languages"]!=["en"] or other["languages"]!=["hi"]: continue
        title={"en":item["title"]["en"],"hi":other["title"]["hi"]}
        sources={"en":item["sourceLinks"]["en"],"hi":other["sourceLinks"]["hi"]}
        summaries={"en":item["summary"]["en"],"hi":other["summary"]["hi"]}
        for record in (item,other):
            record["title"]=dict(title)
            record["sourceLinks"]=dict(sources)
            record["summary"]=dict(summaries)
            record["languages"]=["en","hi"]
        paired+=1
        print(f"Official reciprocal pair: {en_id} / {hi_id}",flush=True)
    if paired: save(rows)
    print("Bilingual matching outcomes: "+json.dumps(outcomes,sort_keys=True),flush=True)
    print(f"Confirmed {paired} new official bilingual pairs.",flush=True)

if __name__=="__main__": main()
