#!/usr/bin/env python3
"""Merge an independently collected archive into the latest checked-out main."""
import json
import sys
from pathlib import Path
from collect_current_affairs import PREFIX, load

MARKER=r"export const AUTOMATIC_AFFAIRS: [^\n]+ ="
DEFAULTS={"en":"Read the original official release for details.","hi":"विस्तार के लिए मूल सरकारी विज्ञप्ति पढ़ें।"}
LABELS={"en":"Official source excerpt: ","hi":"मूल सरकारी विज्ञप्ति का अंश: "}

def synchronize_excerpts(rows):
    """Share only identical dated official source URLs; reject conflicting excerpts."""
    candidates={}
    for item in rows.values():
        for lang in item["languages"]:
            url=item["sourceLinks"].get(lang)
            value=item["summary"].get(lang,"")
            if url and value.startswith(LABELS[lang]):
                candidates.setdefault((item["date"],lang,url),set()).add(value)
    copied=0
    for item in rows.values():
        for lang in item["languages"]:
            url=item["sourceLinks"].get(lang)
            values=candidates.get((item["date"],lang,url),set())
            if url and len(values)==1 and item["summary"].get(lang)==DEFAULTS[lang]:
                item["summary"][lang]=next(iter(values))
                copied+=1
    return copied

def merge(candidate, target):
    old=load(target,MARKER)
    new=load(candidate,MARKER)
    rows={x["id"]:x for x in old}
    for item in new:
        prior=rows.get(item["id"])
        if not prior:
            rows[item["id"]]=item
            continue
        if prior["date"]!=item["date"]:
            continue
        # Preserve all existing official languages and add missing ones only.
        result=dict(prior)
        result["title"]=dict(prior["title"])
        result["sourceLinks"]=dict(prior["sourceLinks"])
        for lang in item["languages"]:
            if lang not in prior["languages"]:
                result["title"][lang]=item["title"][lang]
                result["sourceLinks"][lang]=item["sourceLinks"][lang]
        result["summary"]=dict(prior["summary"])
        for lang in item["languages"]:
            candidate=item["summary"].get(lang,"")
            if result["summary"].get(lang)==DEFAULTS[lang] and candidate.startswith(LABELS[lang]) and result["sourceLinks"].get(lang)==item["sourceLinks"].get(lang):
                result["summary"][lang]=candidate
        result["languages"]=sorted(set(prior["languages"])|set(item["languages"]))
        rows[item["id"]]=result
    # Keep the old snapshot untouched so synchronization-only changes publish.
    rows={key:{**item,"summary":dict(item["summary"])} for key,item in rows.items()}
    copied=synchronize_excerpts(rows)
    print(f"Synchronized {copied} missing source excerpts across identical dated language sources.")
    result=sorted(rows.values(),key=lambda x:(x["date"],x["id"]),reverse=True)
    if result!=old:
        target.write_text(PREFIX+json.dumps(result,ensure_ascii=False,indent=2)+";\n",encoding="utf-8")
    print(f"Merged {len(new)} candidate entries into {len(old)} existing entries; archive now {len(result)}.")
if __name__=="__main__":
    merge(Path(sys.argv[1]),Path(sys.argv[2]))
