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

if __name__=="__main__":
    import argparse
    p=argparse.ArgumentParser()
    p.add_argument("root",type=Path)
    validate(p.parse_args().root)
