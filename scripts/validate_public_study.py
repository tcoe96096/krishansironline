#!/usr/bin/env python3
"""Validate independently approved public PDFs before existing Pages deployment.
Never fetch Supabase, private files, credentials or external URLs.
"""
import hashlib
import json
import re
from pathlib import Path

def validate(root):
    root = Path(root)
    if root.is_symlink():
        raise ValueError("Public study directory must not be a symlink")
    manifest = root / "index.json"
    if manifest.is_symlink() or manifest.stat().st_size > 128_000:
        raise ValueError("Invalid public study manifest")
    data = json.loads(manifest.read_text(encoding="utf-8"))
    if set(data) != {"schemaVersion","items"} or data["schemaVersion"] != 1 or not isinstance(data["items"],list) or len(data["items"]) > 100:
        raise ValueError("Invalid public study catalogue")
    expected = {"index.json"}
    ids = set()
    total = 0
    for row in data["items"]:
        if not isinstance(row,dict) or set(row) != {"id","classLevel","subject","title","chapter","file","bytes","sha256","releaseApproval"}:
            raise ValueError("Unexpected public study fields")
        if row["releaseApproval"] != "OWNER_APPROVED_PERMANENT_PUBLIC_COPY":
            raise ValueError("Explicit permanent public release approval required")
        if not isinstance(row["id"],str) or not re.fullmatch(r"[a-z0-9-]{1,80}",row["id"]) or row["id"] in ids:
            raise ValueError("Invalid or duplicate ID")
        ids.add(row["id"])
        if row["classLevel"] not in ["6","7","8","9","10","11","12"]:
            raise ValueError("Invalid class")
        for key,maxlen in (("subject",100),("title",200),("chapter",150)):
            if not isinstance(row[key],str) or not 1 <= len(row[key].strip()) <= maxlen or re.search(r"[\x00-\x1f<>]",row[key]):
                raise ValueError("Invalid display label")
        digest=row["sha256"]
        if not isinstance(digest,str) or not re.fullmatch(r"[0-9a-f]{64}",digest) or row["file"] != digest+".pdf" or row["file"] in expected:
            raise ValueError("Invalid content-addressed filename")
        p=root/row["file"]
        if p.is_symlink() or not p.is_file() or type(row["bytes"]) is not int or not 1 <= row["bytes"] <= 10_000_000 or p.stat().st_size != row["bytes"]:
            raise ValueError("Invalid public PDF size")
        blob=p.read_bytes()
        if not blob.startswith(b"%PDF-") or hashlib.sha256(blob).hexdigest()!=digest:
            raise ValueError("Public PDF signature or checksum mismatch")
        total+=len(blob)
        expected.add(row["file"])
    if total>100_000_000 or {p.name for p in root.iterdir()} != expected:
        raise ValueError("Unapproved files or public study storage limit exceeded")
    print(f"Validated {len(ids)} explicitly approved public PDFs, {total} bytes")
    return len(ids),total

def validate_brand(root):
    """Validate only independently approved, staged public brand copies.
    No live DB reads. An absent directory deliberately means delivery is disabled.
    This checks packaging integrity, not privacy review or current DB status.
    """
    root = Path(root)
    if root.is_symlink():
        raise ValueError("Public brand directory must not be a symlink")
    if not root.exists():
        print("Public branding delivery inactive: no approved package")
        return 0, 0
    if not root.is_dir():
        raise ValueError("Invalid public brand directory")
    manifest = root / "index.json"
    if manifest.is_symlink() or not manifest.is_file() or manifest.stat().st_size > 128_000:
        raise ValueError("Invalid public brand manifest")
    data = json.loads(manifest.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or set(data) != {"schemaVersion","source","items","releaseApproval","config"} or type(data["schemaVersion"]) is not int or data["schemaVersion"] != 2:
        raise ValueError("Invalid public brand schema")
    if data["releaseApproval"] != "OWNER_APPROVED_PERMANENT_PUBLIC_COPY":
        raise ValueError("Explicit permanent public brand approval required")
    source = data["source"]
    if not isinstance(source, dict) or set(source) != {"id","version","publishedAt"}:
        raise ValueError("Invalid source version marker")
    if not isinstance(source["id"], str) or not re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", source["id"]):
        raise ValueError("Invalid source version ID")
    if type(source["version"]) is not int or not 1 <= source["version"] <= 9007199254740991:
        raise ValueError("Invalid source version number")
    stamp = source["publishedAt"]
    if not isinstance(stamp, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})", stamp):
        raise ValueError("Invalid source publication timestamp")
    from datetime import datetime
    datetime.fromisoformat(stamp.replace("Z", "+00:00"))
    items = data["items"]
    if not isinstance(items, list) or not 1 <= len(items) <= 11:
        raise ValueError("Invalid public brand slot count")
    slots, expected, seen = set(), {"index.json"}, {}
    total = 0
    for row in items:
        if not isinstance(row, dict) or set(row) != {"slot","file","bytes","sha256"}:
            raise ValueError("Unexpected public brand fields")
        slot = row["slot"]
        if not isinstance(slot, str) or not re.fullmatch(r"logo|htet-poster|home-slide-[1-9]", slot) or slot in slots:
            raise ValueError("Invalid or duplicate public brand slot")
        slots.add(slot)
        digest = row["sha256"]
        if not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest) or row["file"] != digest + ".jpg":
            raise ValueError("Invalid content-addressed brand filename")
        size = row["bytes"]
        limit = 90_000 if slot == "logo" else 135_000
        if type(size) is not int or not 4 <= size <= limit:
            raise ValueError("Invalid public brand file size")
        if digest in seen:
            if seen[digest] != size:
                raise ValueError("Inconsistent duplicate image size")
            continue
        p = root / row["file"]
        if p.is_symlink() or not p.is_file() or p.stat().st_size != size:
            raise ValueError("Missing or invalid approved brand file")
        blob = p.read_bytes()
        if not blob.startswith(b"\xff\xd8\xff") or not blob.endswith(b"\xff\xd9") or hashlib.sha256(blob).hexdigest() != digest:
            raise ValueError("Public brand JPEG signature or checksum mismatch")
        seen[digest] = size
        expected.add(row["file"])
        total += size
    config = data["config"]
    if not isinstance(config, dict) or not isinstance(config.get("hero"), dict) or not isinstance(config.get("header"), dict) or not isinstance(config.get("sections"), dict) or not isinstance(config.get("palette"), str):
        raise ValueError("Invalid public config snapshot")
    serialized = json.dumps(config, ensure_ascii=False, separators=(",", ":"))
    if len(serialized.encode("utf-8")) > 96_000 or re.search(r"data\s*:", serialized, re.I):
        raise ValueError("Unexpected inline data in public snapshot")
    required = set()
    def check(value, slot):
        if value not in (None, ""):
            if value != "ksol-brand:" + slot:
                raise ValueError("Invalid brand slot reference")
            required.add(slot)
    check(config["header"].get("logoImage"), "logo")
    check(config["hero"].get("htetMissionPoster"), "htet-poster")
    raw = config["hero"].get("sliderConfig")
    if raw:
        if not isinstance(raw, str):
            raise ValueError("Invalid slider config")
        slider = json.loads(raw)
        if not isinstance(slider, dict) or not isinstance(slider.get("slides"), list) or len(slider["slides"]) > 9:
            raise ValueError("Invalid slider slots")
        for index, slide in enumerate(slider["slides"]):
            if not isinstance(slide, dict):
                raise ValueError("Invalid slider entry")
            if slide.get("enabled") is False:
                if slide.get("image") != "":
                    raise ValueError("Disabled slide image must be omitted")
            else:
                slot = "home-slide-" + str(index+1)
                check(slide.get("image"), slot)
                if slot not in required:
                    raise ValueError("Missing enabled image")
    if required != slots:
        raise ValueError("Brand slots do not match config")
    if total > 1_500_000 or {p.name for p in root.iterdir()} != expected:
        raise ValueError("Unapproved brand files or package limit exceeded")
    print(f"Validated {len(slots)} approved brand slots, {len(seen)} unique JPEGs, {total} bytes")
    return len(slots), total

if __name__=="__main__":
    import argparse
    p=argparse.ArgumentParser()
    p.add_argument("root",type=Path)
    args=p.parse_args()
    validate(args.root)
    # Existing Pages pre-build step also gates the optional public-brand package.
    validate_brand(args.root.parent / "public-brand")
