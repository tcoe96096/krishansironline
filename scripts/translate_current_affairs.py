#!/usr/bin/env python3
"""Local CPU translation of official headlines. Inference never gets a write token."""
import json
import re
import sys
import unicodedata
from pathlib import Path
from collections import Counter
from collect_current_affairs import OUTPUT,load

ROOT=Path(__file__).resolve().parents[1]
TARGET=ROOT/"src/data/machineTranslatedAffairs.ts"
MARKER=r"export const AUTOMATIC_AFFAIRS: [^\n]+ ="
PREFIX="export type MachineTranslation = { original: string; language: 'en' | 'hi'; title: string };\nexport const MACHINE_TRANSLATIONS: Record<string, MachineTranslation> = "
MODELS={
 "en":("Helsinki-NLP/opus-mt-en-hi","75d7f7c9232b2891c7d65fe4ef635616c72be867"),
 "hi":("Helsinki-NLP/opus-mt-hi-en","a7d96a16729f812578bd55e7366147beda625d86"),
}
def translations():
    raw=TARGET.read_text(encoding="utf-8")
    if not raw.startswith(PREFIX): raise ValueError("Unexpected translation archive")
    return json.loads(raw[len(PREFIX):].strip().removesuffix(";"))

def digits(value):
    return Counter(unicodedata.decimal(c) for c in value if c.isdecimal())

def valid(original,translated,target):
    if not isinstance(translated,str) or not 12<=len(translated)<=600 or translated==original: return False
    if digits(original)!=digits(translated): return False
    if re.search(r"[\x00-\x1f<>]|https?://",translated): return False
    hi=len(re.findall(r"[\u0900-\u097f]",translated))
    en=len(re.findall(r"[A-Za-z]",translated))
    return hi>=8 if target=="hi" else en>=8 and hi==0

def generate(out):
    import torch
    from transformers import AutoTokenizer,AutoModelForSeq2SeqLM
    torch.set_num_threads(2)
    existing=translations()
    rows=load(OUTPUT,MARKER)
    result={}
    for lang,(model_id,revision) in MODELS.items():
        target="hi" if lang=="en" else "en"
        candidates=[r for r in rows if r["languages"]==[lang] and r["id"] not in existing and 15<=len(r["title"][lang])<=300 and not re.search(r"\.{3}|…",r["title"][lang])]
        if not candidates: continue
        tokenizer=AutoTokenizer.from_pretrained(model_id,revision=revision,trust_remote_code=False)
        model=AutoModelForSeq2SeqLM.from_pretrained(model_id,revision=revision,trust_remote_code=False).eval()
        for i in range(0,min(40,len(candidates)),8):
            batch=candidates[i:i+8]
            inputs=tokenizer([r["title"][lang] for r in batch],return_tensors="pt",padding=True,truncation=False)
            with torch.inference_mode():
                outputs=model.generate(**inputs,max_new_tokens=160,num_beams=2)
            for item,translated in zip(batch,tokenizer.batch_decode(outputs,skip_special_tokens=True)):
                original=item["title"][lang]
                translated=translated.strip()
                if valid(original,translated,target):
                    result[item["id"]]={"original":original,"language":target,"title":translated}
        del model,tokenizer
    Path(out).write_text(json.dumps(result,ensure_ascii=False),encoding="utf-8")
    print(f"Generated {len(result)} candidate machine translations.")

def publish(path):
    incoming=json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(incoming,dict) or len(incoming)>100: raise ValueError("Invalid candidate batch")
    existing=translations()
    rows={r["id"]:r for r in load(OUTPUT,MARKER)}
    accepted=0
    for key,value in incoming.items():
        row=rows.get(key)
        if not row or not isinstance(value,dict) or set(value)!={"original","language","title"}: continue
        target=value["language"]
        if target not in ("en","hi") or target in row["languages"] or len(row["languages"])!=1: continue
        original=row["title"][row["languages"][0]]
        if original!=value["original"] or not valid(original,value["title"],target): continue
        if key not in existing:
            existing[key]=value
            accepted+=1
    if accepted: TARGET.write_text(PREFIX+json.dumps(existing,ensure_ascii=False,indent=2)+";\n",encoding="utf-8")
    print(f"Accepted {accepted} labelled machine translations; total {len(existing)}.")

if __name__=="__main__":
    if sys.argv[1]=="generate": generate(sys.argv[2])
    elif sys.argv[1]=="publish": publish(sys.argv[2])
    else: raise ValueError("Unknown operation")
