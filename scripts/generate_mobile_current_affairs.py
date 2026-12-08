#!/usr/bin/env python3
"""Generate a read-only monthly mobile feed; do not mutate the source archive."""
import argparse
import calendar
import json
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit

def load(path, symbol):
    raw = path.read_text(encoding="utf-8")
    marker = re.search(r"export const " + re.escape(symbol) + r": [^\n]+ =\s*", raw)
    if not marker:
        raise ValueError("Unknown archive format")
    rows = json.loads(raw[marker.end():].strip().removesuffix(";"))
    if not isinstance(rows, list):
        raise ValueError("Invalid archive")
    return rows

def cutoff(today):
    year = today.year - 1
    return today.replace(year=year, day=min(today.day, calendar.monthrange(year,today.month)[1]))

def link(value):
    url = urlsplit(value)
    if url.scheme != "https" or not url.hostname or url.username or url.password:
        raise ValueError("Invalid source link")
    return value

def build(reviewed, automatic, today):
    groups, ids, links = {}, set(), set()
    for rows, auto in ((reviewed, False),(automatic, True)):
        for row in rows:
            day = date.fromisoformat(row["date"])
            if not cutoff(today) <= day <= today:
                continue
            langs = list(dict.fromkeys(row["languages"] if auto else ["en","hi"]))
            if not langs or any(x not in ("en","hi") for x in langs):
                raise ValueError("Invalid language")
            source = link(row["sourceUrl"])
            language_links = {x: link(row.get("sourceLinks",{}).get(x,source)) for x in langs}
            keys = {x.rstrip("/") for x in [source,*language_links.values()]}
            if row["id"] in ids or keys & links:
                continue
            item = {k: row[k] for k in ("id","date","category","source")}
            item.update(sourceUrl=source, automatic=auto, languages=langs, sourceLinks=language_links)
            for field in ("title","summary"):
                item[field] = {x:row[field][x] for x in langs}
                if any(not isinstance(x,str) or not x.strip() for x in item[field].values()):
                    raise ValueError("Invalid text")
            ids.add(row["id"])
            links.update(keys)
            groups.setdefault(day.isoformat()[:7],[]).append(item)
    for rows in groups.values():
        rows.sort(key=lambda x:(x["date"],x["id"]), reverse=True)
    return groups

def write_feed(groups, output, today):
    output.mkdir(parents=True,exist_ok=True)
    index = {"schemaVersion":1,"asOf":today.isoformat(),"retentionStart":cutoff(today).isoformat(),"months":[]}
    def write(file, value):
        file.write_text(json.dumps(value,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
    for month, items in sorted(groups.items(),reverse=True):
        filename = month + ".json"
        write(output / filename,{"schemaVersion":1,"month":month,"items":items})
        index["months"].append({"month":month,"file":filename,"count":len(items)})
    for file in output.glob("*.json"):
        if re.fullmatch(r"\d{4}-\d{2}\.json",file.name) and file.stem not in groups:
            file.unlink()
    write(output / "index.json",index)

def self_test():
    import tempfile
    today = date(2027,12,7)
    def row(id, day, url):
        return dict(id=id,date=day,category="Economy",source="Fixture",sourceUrl=url,
                    title={"en":"Title","hi":"शीर्षक"},summary={"en":"Summary","hi":"सारांश"},image="excluded")
    reviewed = [row("old","2026-12-06","https://example.org/old"),
                row("boundary","2026-12-07","https://example.org/boundary"),
                row("today","2027-12-07","https://example.org/today"),
                row("future","2027-12-08","https://example.org/future")]
    auto = [dict(row("duplicate","2027-12-07","https://example.org/today/"),languages=["en"]),
            dict(row("auto","2027-12-07","https://example.org/auto"),languages=["en"])]
    groups = build(reviewed,auto,today)
    assert set(groups) == {"2026-12","2027-12"}
    assert {r["id"] for r in groups["2027-12"]} == {"today","auto"}
    assert all("image" not in r for r in groups["2027-12"])
    assert "hi" not in next(r for r in groups["2027-12"] if r["id"]=="auto")["title"]
    with tempfile.TemporaryDirectory() as d:
        out=Path(d)
        (out/"2025-01.json").write_text("{}")
        (out/"unrelated.json").write_text("{}")
        write_feed(groups,out,today)
        assert not (out/"2025-01.json").exists()
        assert (out/"unrelated.json").exists()
        assert json.loads((out/"index.json").read_text())["retentionStart"]=="2026-12-07"
    assert cutoff(date(2028,2,29))==date(2027,2,28)
    print("Mobile feed fixture tests passed")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--source",type=Path,default=Path("src/data"))
    parser.add_argument("--output",type=Path)
    parser.add_argument("--self-test",action="store_true")
    args=parser.parse_args()
    if args.self_test:
        self_test()
    else:
        if args.output is None:
            parser.error("--output required")
        today=datetime.now(timezone(timedelta(hours=5,minutes=30))).date()
        groups=build(load(args.source/"dailyCurrentAffairs.ts","DAILY_AFFAIRS"),
                     load(args.source/"automaticCurrentAffairs.ts","AUTOMATIC_AFFAIRS"),today)
        if not groups:
            raise ValueError("Refusing empty feed")
        write_feed(groups,args.output,today)
