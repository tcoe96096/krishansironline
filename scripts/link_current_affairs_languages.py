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
    # Prioritize recent records, then rotate historical batches by day.
    recent=singles[:8]
    older=singles[8:]
    if older:
        offset=(datetime.now(IST).date().toordinal()*16)%len(older)
        candidates=recent+(older[offset:]+older[:offset])[:16]
    else: candidates=recent
    paired=0
    for item in candidates:
        if len(item["languages"])!=1: continue
        try:
            page=Page()
            page.feed(fetch_page(item["sourceLinks"]["en"]))
            if posted_date(" ".join(page.text))!=item["date"]: continue
            links=linked_ids(page,"hi")
            eligible=[rows[k] for k in links if k in rows and k!=item["id"] and rows[k]["date"]==item["date"] and "hi" in rows[k]["languages"]]
            if len(eligible)!=1: continue
            other=eligible[0]
            # Confirm the reciprocal link, not just a similarly worded headline.
            reverse=Page()
            reverse.feed(fetch_page(other["sourceLinks"]["hi"]))
            if posted_date(" ".join(reverse.text))!=item["date"] or item["id"] not in linked_ids(reverse,"en"): continue
            title={"en":item["title"]["en"],"hi":other["title"]["hi"]}
            sources={"en":item["sourceLinks"]["en"],"hi":other["sourceLinks"]["hi"]}
            for record in (item,other):
                record["title"]=dict(title)
                record["sourceLinks"]=dict(sources)
                record["languages"]=["en","hi"]
            paired+=1
            save(rows)
            print(f"Official reciprocal pair: {item['id']} / {other['id']}",flush=True)
        except Exception as exc:
            print(f"Pair skipped {item['id']}: {exc}",flush=True)
    print(f"Confirmed {paired} new official bilingual pairs.",flush=True)

if __name__=="__main__": main()
