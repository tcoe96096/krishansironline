#!/usr/bin/env python3
"""Link official language editions only when PIB itself links the matching release.
No guessed translations, fuzzy title matching, or paid services.
"""
import json
import re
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
    offset=(datetime.now(IST).date().toordinal()*48)%len(older) if older else 0
    candidates=recent+(older[offset:]+older[:offset])[:48]
    def check(item):
        page=Page()
        page.feed(fetch_page(item["sourceLinks"]["en"]))
        if posted_date(" ".join(page.text))!=item["date"]: return None
        links=linked_ids(page,"hi")
        eligible=[rows[k] for k in links if k in rows and k!=item["id"] and rows[k]["date"]==item["date"] and rows[k]["languages"]==["hi"]]
        if len(eligible)!=1: return None
        other=eligible[0]
        reverse=Page()
        reverse.feed(fetch_page(other["sourceLinks"]["hi"]))
        if posted_date(" ".join(reverse.text))!=item["date"] or item["id"] not in linked_ids(reverse,"en"): return None
        return item["id"],other["id"]
    paired=0
    # Workers only read an immutable snapshot. Commit verified pairs afterwards.
    confirmed=[]
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures={pool.submit(check,item):item["id"] for item in candidates}
        for future in as_completed(futures):
            try:
                pair=future.result()
                if pair: confirmed.append(pair)
            except Exception as exc:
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
    print(f"Confirmed {paired} new official bilingual pairs.",flush=True)

if __name__=="__main__": main()
