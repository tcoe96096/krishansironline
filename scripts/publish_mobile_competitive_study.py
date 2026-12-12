"""Export only already-public, bilingual competitive course material for native readers."""
import argparse
import hashlib
import json
import re
from pathlib import Path


def encode(data):
    return (json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")


def load_chapters(source):
    text = source.read_text(encoding="utf-8")
    marker = re.search(r"const\s+politicalTheoryChapters\s*:\s*DetailedChapter\[\]\s*=\s*", text)
    if not marker:
        raise ValueError("Published Political Science array not found")
    rows, _ = json.JSONDecoder().raw_decode(text[marker.end():])
    if not isinstance(rows, list) or not 1 <= len(rows) <= 1000:
        raise ValueError("Invalid chapter count")
    units = {}
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("Invalid chapter")
        for key in ("unit", "unitHi", "title", "hi"):
            if not isinstance(row.get(key), str) or not 1 <= len(row[key]) <= 500:
                raise ValueError("Invalid chapter label: " + key)
        match = re.match(r"^Unit (10|[1-9])\s", row["unit"])
        if not match:
            raise ValueError("Unknown unit")
        unit = int(match.group(1))
        clean = {key: row[key] for key in ("unit", "unitHi", "title", "hi")}
        for key, columns in (("sections", 4), ("questions", 4), ("refs", 2)):
            values = row.get(key)
            if not isinstance(values, list) or not 1 <= len(values) <= 100:
                raise ValueError("Invalid chapter rows: " + key)
            for value in values:
                if not isinstance(value, list) or len(value) != columns or any(not isinstance(x, str) or not 1 <= len(x) <= 20000 for x in value):
                    raise ValueError("Invalid text row: " + key)
                if key == "refs" and not value[1].startswith("https://"):
                    raise ValueError("Non-HTTPS reference")
            clean[key] = values
        group = units.setdefault(unit, [])
        if group and (group[0]["unit"] != clean["unit"] or group[0]["unitHi"] != clean["unitHi"]):
            raise ValueError("Inconsistent unit labels")
        if any(x["title"] == clean["title"] for x in group):
            raise ValueError("Duplicate chapter")
        group.append(clean)
    if set(units) != set(range(1, 11)):
        raise ValueError("Expected all ten syllabus units")
    return units


def publish(source, output):
    units = load_chapters(source)
    output.mkdir(parents=True, exist_ok=True)
    manifest = []
    for unit, chapters in sorted(units.items()):
        raw = encode(chapters)
        if len(raw) > 800000 or len(chapters) > 100:
            raise ValueError("Unit exceeds mobile resource limits")
        digest = hashlib.sha256(raw).hexdigest()
        filename = f"unit-{unit}-{digest}.json"
        (output / filename).write_bytes(raw)
        manifest.append({"id": unit, "en": chapters[0]["unit"], "hi": chapters[0]["unitHi"],
                         "count": len(chapters), "file": filename})
    (output / "index.json").write_bytes(encode({"schemaVersion": 1, "units": manifest}))
    print(f"Published {sum(x['count'] for x in manifest)} chapters in {len(manifest)} units")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, default=Path("src/components/CompetitiveExamPage.tsx"))
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    publish(args.source, args.output)
