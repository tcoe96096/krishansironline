#!/usr/bin/env python3
"""Validate the collector-owned archive independently of TypeScript inference."""
import sys
from datetime import date
from pathlib import Path
from collect_current_affairs import OUTPUT, load

MARKER = r"export const AUTOMATIC_AFFAIRS: [^\n]+ ="
CATEGORIES = {"National", "Haryana State", "Constitution & Polity", "Education & Science", "International", "Economy", "Environment", "Sports", "Culture", "Important Days", "Awards & Honours", "Appointments & Obituaries", "Government Schemes", "Reports & Indices"}

def validate(path):
    rows = load(path, MARKER)
    if not rows:
        raise ValueError("Automatic archive is empty")
    seen = set()
    for i, row in enumerate(rows):
        def require(ok, field):
            if not ok:
                raise ValueError(f"Invalid archive row {i}: {field}")
        for field in ("id", "date", "source", "sourceUrl"):
            require(isinstance(row.get(field), str) and bool(row[field].strip()), field)
        require(row["id"] not in seen, "duplicate id")
        seen.add(row["id"])
        require(date.fromisoformat(row["date"]).isoformat() == row["date"], "date")
        require(row.get("category") in CATEGORIES, "category")
        require(row.get("automatic") is True, "automatic")
        langs = row.get("languages")
        require(isinstance(langs, list) and bool(langs) and all(l in ("en", "hi") for l in langs), "languages")
        links = row.get("sourceLinks")
        require(isinstance(links, dict) and all(isinstance(links.get(l), str) and bool(links[l].strip()) for l in langs), "sourceLinks")
        for field in ("title", "summary", "relevance"):
            value = row.get(field)
            require(isinstance(value, dict) and all(isinstance(value.get(l), str) for l in ("en", "hi")), field)
    print(f"Validated {len(rows)} unique automatic current affairs records.")
    return len(rows)

if __name__ == "__main__":
    validate(Path(sys.argv[1]) if len(sys.argv) > 1 else OUTPUT)
