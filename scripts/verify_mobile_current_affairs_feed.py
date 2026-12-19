#!/usr/bin/env python3
"""Validate the generated public feed against the native reader contract."""
import argparse
import json
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit
from generate_mobile_current_affairs import cutoff

def text(value, limit):
    assert isinstance(value,str) and value.strip() and len(value.encode("utf-16-le"))//2 <= limit
def url(value):
    text(value,2048)
    parsed=urlsplit(value)
    assert parsed.scheme=="https" and parsed.hostname and parsed.username is None and parsed.password is None
def read(path, limit):
    value=path.read_text(encoding="utf-8")
    assert len(value.encode("utf-16-le"))//2<=limit
    result=json.loads(value)
    assert result["schemaVersion"]==1
    return result

def verify(folder):
    idx=read(folder/"index.json",65536)
    today=date.fromisoformat(idx["asOf"])
    start=date.fromisoformat(idx["retentionStart"])
    assert start==cutoff(today)
    assert 1<=len(idx["months"])<=13
    ids=set()
    files=set()
    total=0
    for meta in idx["months"]:
        month=meta["month"]
        assert len(month)==7 and date.fromisoformat(month+"-01")
        assert meta["file"]==month+".json" and meta["file"] not in files
        files.add(meta["file"])
        data=read(folder/meta["file"],16000000)
        assert data["month"]==month
        assert 1<=meta["count"]<=20000 and len(data["items"])==meta["count"]
        for row in data["items"]:
            assert set(row)=={"id","date","category","source","sourceUrl","automatic","languages","sourceLinks","title","summary"}
            text(row["id"],200)
            assert row["id"] not in ids
            ids.add(row["id"])
            day=date.fromisoformat(row["date"])
            assert start<=day<=today and day.isoformat()[:7]==month
            text(row["category"],100)
            text(row["source"],500)
            url(row["sourceUrl"])
            assert type(row["automatic"]) is bool
            langs=row["languages"]
            assert 1<=len(langs)<=2 and len(set(langs))==len(langs) and set(langs)<={"en","hi"}
            for key,limit in (("title",2000),("summary",12000)):
                assert set(row[key])==set(langs)
                for value in row[key].values(): text(value,limit)
            assert set(row["sourceLinks"])==set(langs)
            for value in row["sourceLinks"].values(): url(value)
            total+=1
    assert {p.name for p in folder.glob("*.json")}==files|{"index.json"}
    print(f"Verified {total} public current affairs items across {len(files)} monthly files; {start} to {today}")

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--feed",type=Path,required=True)
    verify(p.parse_args().feed)
