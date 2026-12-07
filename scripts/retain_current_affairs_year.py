#!/usr/bin/env python3
"""Keep only the trailing calendar year of current-affairs records (IST)."""
import argparse
import calendar
import json
from datetime import date, datetime
from pathlib import Path
from collect_current_affairs import OUTPUT, CURATED, IST, PREFIX, load

AUTO_MARKER = r"export const AUTOMATIC_AFFAIRS: [^\n]+ ="
REVIEWED_MARKER = r"export const DAILY_AFFAIRS: DailyAffair\[\] ="
TRANSLATIONS = OUTPUT.with_name("machineTranslatedAffairs.ts")
TRANSLATION_PREFIX = "export type MachineTranslation = { original: string; language: 'en' | 'hi'; title: string };\nexport const MACHINE_TRANSLATIONS: Record<string, MachineTranslation> = "

def cutoff(today):
    year = today.year - 1
    return today.replace(year=year, day=min(today.day, calendar.monthrange(year, today.month)[1]))

def retain(rows, today):
    # Inclusive anniversary boundary; never remove a current record based on category or language.
    start = cutoff(today)
    return [row for row in rows if date.fromisoformat(row["date"]) >= start]

def months_in_window(today):
    start = cutoff(today).replace(day=1)
    month = today.replace(day=1)
    result = []
    while month >= start:
        result.append((month.year, month.month))
        month = date(month.year - (month.month == 1), 12 if month.month == 1 else month.month - 1, 1)
    return result

def run(today):
    automatic = load(OUTPUT, AUTO_MARKER)
    reviewed = load(CURATED, REVIEWED_MARKER)
    kept_auto, kept_reviewed = retain(automatic, today), retain(reviewed, today)
    if automatic and not kept_auto:
        raise ValueError("Refusing to empty the entire automatic archive; check source availability and date.")
    raw = TRANSLATIONS.read_text(encoding="utf-8")
    if not raw.startswith(TRANSLATION_PREFIX):
        raise ValueError("Unknown translation format")
    translations = json.loads(raw[len(TRANSLATION_PREFIX):].strip().removesuffix(";"))
    if not isinstance(translations, dict):
        raise ValueError("Invalid translation archive")
    active_ids = {row["id"] for row in kept_auto}
    kept_translations = {key: value for key, value in translations.items() if key in active_ids}
    # Validate every input before changing any file. The existing publisher commits
    # the three files together and retries against fresh main on concurrent updates.
    if automatic != kept_auto:
        OUTPUT.write_text(PREFIX + json.dumps(kept_auto, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    if reviewed != kept_reviewed:
        text = CURATED.read_text(encoding="utf-8")
        marker = "export const DAILY_AFFAIRS: DailyAffair[] = "
        prefix = text[:text.index(marker)] + marker
        CURATED.write_text(prefix + json.dumps(kept_reviewed, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    if translations != kept_translations:
        TRANSLATIONS.write_text(TRANSLATION_PREFIX + json.dumps(kept_translations, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    print(f"Rolling year starts {cutoff(today)}: retained {len(kept_auto)} automatic, {len(kept_reviewed)} reviewed; removed {len(automatic)-len(kept_auto)} automatic, {len(reviewed)-len(kept_reviewed)} reviewed, {len(translations)-len(kept_translations)} obsolete translations.")

def self_test():
    today = date(2027, 12, 7)
    rows = [{"id":"old","date":"2026-12-06"},{"id":"boundary","date":"2026-12-07"},{"id":"new","date":"2027-12-07"}]
    assert [r["id"] for r in retain(rows, today)] == ["boundary","new"]
    assert cutoff(date(2028,2,29)) == date(2027,2,28)
    assert months_in_window(date(2027,1,1))[0] == (2027,1)
    assert months_in_window(date(2027,1,1))[-1] == (2026,1)
    assert len(months_in_window(today)) == 13
    print("Rolling-year retention, leap day and year rollover checks passed.")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    else:
        run(datetime.now(IST).date())
