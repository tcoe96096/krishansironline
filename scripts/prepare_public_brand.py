#!/usr/bin/env python3
"""Offline staging of owner-reviewed, already-published branding JPEGs.

Input: an independently verified published site_config_versions row exported by
the owner to a local file (id, version_number, status, published_at, config).
This tool does NOT query Supabase, write to GitHub, alter a config, or publish.
The supplied status is a guard, not independent proof of database status.
Review the ENTIRE public configuration snapshot and actual images, including embedded metadata and publicity rights,
BEFORE opting into permanent public copies; Git history cannot be unpublished.
Only enabled homepage slides, HTET poster and website logo are eligible.
No draft, archive, private material, user record or arbitrary URL is exported.
"""
import argparse
import copy
import base64
import hashlib
import json
import re
from pathlib import Path

MAX_INPUT_BYTES = 2_500_000
MAX_TOTAL_BYTES = 1_500_000
APPROVAL = "OWNER_APPROVED_PERMANENT_PUBLIC_COPY"
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
DATA_JPEG = re.compile(r"data:image/jpeg;base64,(/9j/[A-Za-z0-9+/]+={0,2})")

def decode_image(value, maximum):
    if not isinstance(value, str) or len(value) > maximum:
        raise ValueError("Invalid approved JPEG length")
    match = DATA_JPEG.fullmatch(value)
    if not match:
        raise ValueError("Only existing inline JPEGs are eligible")
    blob = base64.b64decode(match.group(1), validate=True)
    if base64.b64encode(blob).decode("ascii") != match.group(1):
        raise ValueError("Noncanonical JPEG encoding")
    if len(blob) < 4 or not blob.startswith(b"\xff\xd8\xff") or not blob.endswith(b"\xff\xd9"):
        raise ValueError("Invalid JPEG signature")
    return blob

def prepare(row):
    if not isinstance(row, dict) or row.get("status") != "published":
        raise ValueError("Only a verified published version is eligible")
    version = row.get("version_number")
    identifier = row.get("id")
    stamp = row.get("published_at")
    if not isinstance(identifier, str) or not UUID.fullmatch(identifier):
        raise ValueError("Invalid published version ID")
    if type(version) is not int or version < 1 or not isinstance(stamp, str) or not re.fullmatch(
        r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})", stamp
    ):
        raise ValueError("Invalid published version marker")
    config = row.get("config")
    if not isinstance(config, dict) or not isinstance(config.get("hero"), dict) or not isinstance(config.get("header"), dict):
        raise ValueError("Invalid configuration")
    config = copy.deepcopy(config)
    hero, header = config["hero"], config["header"]
    entries, files = [], {}
    def add(slot, value, cap):
        blob = decode_image(value, cap)
        digest = hashlib.sha256(blob).hexdigest()
        filename = digest + ".jpg"
        files[filename] = blob
        entries.append({"slot": slot, "file": filename, "bytes": len(blob), "sha256": digest})
    if header.get("logoImage"):
        add("logo", header["logoImage"], 120000)
        header["logoImage"] = "ksol-brand:logo"
    if hero.get("htetMissionPoster"):
        add("htet-poster", hero["htetMissionPoster"], 180000)
        hero["htetMissionPoster"] = "ksol-brand:htet-poster"
    raw = hero.get("sliderConfig")
    if raw:
        slider = json.loads(raw) if isinstance(raw, str) else raw
        if not isinstance(slider, dict) or not isinstance(slider.get("slides"), list) or len(slider["slides"]) > 9:
            raise ValueError("Invalid homepage slider")
        for index, slide in enumerate(slider["slides"]):
            if not isinstance(slide, dict):
                raise ValueError("Invalid slider entry")
            if slide.get("enabled") is False:
                slide["image"] = ""
                continue
            slot = "home-slide-" + str(index + 1)
            add(slot, slide.get("image"), 180000)
            slide["image"] = "ksol-brand:" + slot
        hero["sliderConfig"] = json.dumps(slider, ensure_ascii=False, separators=(",", ":"))
    if sum(len(blob) for blob in files.values()) > MAX_TOTAL_BYTES:
        raise ValueError("Public brand package exceeds local planning limit")
    if not entries:
        raise ValueError("No eligible public brand images")
    # No other inline image/data payloads are allowed in this optional snapshot.
    serialized = json.dumps(config, ensure_ascii=False, separators=(",", ":"))
    if len(serialized.encode("utf-8")) > 96_000 or re.search(r"data\s*:", serialized, re.I):
        raise ValueError("Review other inline data or oversized public config; keep the live fallback")
    manifest = {"schemaVersion": 2, "source": {"id": identifier, "version": version, "publishedAt": stamp},
                "items": entries, "config": config}
    return manifest, files

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Local owner-reviewed published row JSON")
    parser.add_argument("--output", type=Path, help="New offline staging directory, NOT a live public directory")
    parser.add_argument("--approval", default="", help="Explicit permanent public-copy approval")
    args = parser.parse_args()
    if args.input.is_symlink() or not args.input.is_file() or args.input.stat().st_size > MAX_INPUT_BYTES:
        raise ValueError("Invalid local input")
    manifest, files = prepare(json.loads(args.input.read_text(encoding="utf-8")))
    print("Eligible slots:", len(manifest["items"]), "unique JPEGs:", len(files),
          "bytes:", sum(len(blob) for blob in files.values()))
    if args.output is None:
        print("Dry run only. No files written.")
        return
    if args.approval != APPROVAL:
        raise ValueError("Review every image and explicitly approve permanent public copies first")
    output = args.output.resolve()
    if "public" in output.parts or "dist" in output.parts or ".git" in output.parts:
        raise ValueError("Use a separate offline staging directory")
    output.mkdir(parents=False, exist_ok=False)
    manifest["releaseApproval"] = APPROVAL
    for filename, blob in files.items():
        with (output / filename).open("xb") as target:
            target.write(blob)
        if hashlib.sha256((output / filename).read_bytes()).hexdigest() != filename[:-4]:
            raise ValueError("Staged file checksum mismatch")
    with (output / "index.json").open("x", encoding="utf-8") as target:
        json.dump(manifest, target, indent=2)
        target.write("\n")
    print("Offline package prepared. Independently verify and approve before any Git commit.")

if __name__ == "__main__":
    main()
