#!/usr/bin/env python3
"""Private PPTX-to-PNG conversion on an isolated GitHub-hosted Linux runner."""
import datetime as dt
import json
import os
import pathlib
import re
import subprocess
import tempfile
import urllib.parse
import urllib.request
import zipfile

REF = os.environ.get("STUDY_PPT_PROJECT_REF", "")
URL = os.environ.get("STUDY_PPT_SUPABASE_URL", "").rstrip("/")
KEY = os.environ.get("STUDY_PPT_SERVICE_ROLE_KEY", "")
MAX_FILE = 50 * 1024 * 1024
if not re.fullmatch(r"[a-z0-9]{20}", REF) or URL != f"https://{REF}.supabase.co" or not KEY:
    raise SystemExit("Conversion worker configuration missing or invalid; no requests made.")

TABLE = "/rest/v1/ksol_presentations"
def request(path, method="GET", payload=None, mime=None, extra=None, limit=MAX_FILE):
    headers = {"apikey": KEY, "Authorization": "Bearer " + KEY}
    if mime:
        headers["Content-Type"] = mime
    headers.update(extra or {})
    req = urllib.request.Request(URL + path, data=payload, method=method, headers=headers)
    with urllib.request.urlopen(req, timeout=60) as response:
        result = response.read(limit + 1)
        if len(result) > limit:
            raise ValueError("Response limit exceeded")
        return result

def patch(filters, fields):
    query = urllib.parse.urlencode(filters)
    return json.loads(request(TABLE + "?" + query, "PATCH", json.dumps(fields).encode(),
                              "application/json", {"Prefer": "return=representation"}))

def now():
    return dt.datetime.now(dt.timezone.utc).isoformat()

def validate_office(source, format):
    with zipfile.ZipFile(source) as archive:
        files = archive.infolist()
        if len(files) > 10000 or sum(x.file_size for x in files) > 300 * 1024 * 1024:
            raise ValueError("Presentation exceeds safe unpacking limits")
        names = set(archive.namelist())
        required = "ppt/presentation.xml" if format == "pptx" else "word/document.xml"
        if required not in names or "[Content_Types].xml" not in names:
            raise ValueError("Invalid Office document")
        if any("vbaproject" in name.lower() or "/embeddings/" in name.lower() or "/activex/" in name.lower()
               for name in names):
            raise ValueError("Macros or embedded binary packages are not accepted")

def isolated(args, folder, timeout=120):
    cmd = ["sudo", "unshare", "--net", "--", "setpriv", "--reuid=65534", "--regid=65534",
           "--clear-groups", "env", "-i", "PATH=/usr/bin:/bin", "HOME=" + str(folder),
           "LANG=C.UTF-8", "TMPDIR=" + str(folder)] + args
    return subprocess.run(cmd, cwd=folder, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          check=True, timeout=timeout)

# Optimize rendered PNGs without changing dimensions, pixels, or existing storage paths.
# Run as the same network-isolated, unprivileged renderer. Originals remain
# available if the optional optimizer is missing, times out, or rejects a file.
PNG_OPTIMIZER = r"""
from pathlib import Path
from PIL import Image
Image.MAX_IMAGE_PIXELS = 8000000
for source in sorted(Path('.').glob('slide-*.png')):
    target = source.with_name('optimized-' + source.name)
    try:
        if source.is_symlink() or not 0 < source.stat().st_size <= 10*1024*1024:
            continue
        with Image.open(source) as im:
            if im.format != 'PNG' or im.width*im.height > 8000000 or im.mode not in ('RGB','RGBA') or set(im.info) - {'dpi'}:
                continue
            im.load()
            im.save(target, format='PNG', compress_level=9, **im.info)
            if target.stat().st_size >= source.stat().st_size:
                target.unlink()
                continue
            with Image.open(target) as check:
                if check.size != im.size or check.mode != im.mode or check.info != im.info or check.tobytes() != im.tobytes():
                    target.unlink()
    except Exception:
        if target.is_file() and not target.is_symlink():
            target.unlink()
"""

def optimized_slides(folder, images):
    try:
        isolated(["python3", "-c", PNG_OPTIMIZER], folder, 90)
    except Exception:
        print("Optional lossless PNG optimization unavailable; keeping rendered originals.")
        return images
    selected = []
    for image in images:
        candidate = folder / ("optimized-" + image.name)
        if candidate.is_file() and not candidate.is_symlink() and 0 < candidate.stat().st_size < image.stat().st_size:
            selected.append(candidate)
        else:
            selected.append(image)
    before = sum(x.stat().st_size for x in images)
    after = sum(x.stat().st_size for x in selected)
    print(f"LOSSLESS_SLIDE_BYTES_BEFORE={before} AFTER={after} SAVED={before-after}")
    return selected

def convert(presentation_id, format="pptx"):
    if format not in ("pptx", "pdf", "docx"):
        raise ValueError("Unsupported study document format")
    if not re.fullmatch(r"[0-9a-f-]{36}", presentation_id):
        raise ValueError("Invalid presentation id")
    tmp = tempfile.mkdtemp(prefix="ksol-ppt-")
    try:
        folder = pathlib.Path(tmp)
        folder.chmod(0o777)
        source = folder / ("source." + format)
        source.write_bytes(request("/storage/v1/object/authenticated/ksol-ppt-originals/" + presentation_id + "/source." + format))
        source.chmod(0o644)
        if format == "pdf":
            with source.open("rb") as stream:
                if stream.read(5) != b"%PDF-":
                    raise ValueError("Invalid PDF document")
            pdf = source
        else:
            validate_office(source, format)
            isolated(["libreoffice", "-env:UserInstallation=" + (folder / "profile").as_uri(),
                      "--headless", "--nologo", "--nodefault", "--norestore", "--convert-to", "pdf",
                      "--outdir", str(folder), str(source)], folder, 150)
            pdf = folder / "source.pdf"
        if not pdf.is_file():
            raise ValueError("No rendered document")
        info = isolated(["pdfinfo", str(pdf)], folder).stdout.decode("utf-8", "replace")
        match = re.search(r"^Pages:\s+(\d+)", info, re.M)
        count = int(match.group(1)) if match else 0
        if not 1 <= count <= 200:
            raise ValueError("Slide count outside supported range")
        isolated(["pdftoppm", "-png", "-scale-to", "1600", str(pdf), str(folder / "slide")], folder, 180)
        images = sorted(folder.glob("slide-*.png"), key=lambda x: int(x.stem.split("-")[-1]))
        if len(images) != count or any(int(x.stem.split("-")[-1]) != i for i,x in enumerate(images,1)):
            raise ValueError("Slide conversion incomplete")
        images = optimized_slides(folder, images)
        for index, image in enumerate(images, 1):
            if not 0 < image.stat().st_size <= 10 * 1024 * 1024:
                raise ValueError("Rendered slide exceeds size limit")
            request("/storage/v1/object/ksol-ppt-slides/" + presentation_id + f"/slide-{index}.png",
                    "POST", image.read_bytes(), "image/png", {"x-upsert": "true", "cache-control": "no-cache"})
        # Optional small cover for the homepage; full 1600px slides and their
        # original private paths remain unchanged for the full-screen viewer.
        try:
            isolated(["pdftoppm", "-f", "1", "-l", "1", "-singlefile", "-png",
                      "-scale-to", "640", str(pdf), str(folder / "cover")], folder, 60)
            cover = folder / "cover.png"
            if 0 < cover.stat().st_size < min(images[0].stat().st_size, 512 * 1024):
                request("/storage/v1/object/ksol-ppt-slides/" + presentation_id + "/slide-1-cover.png",
                        "POST", cover.read_bytes(), "image/png",
                        {"x-upsert": "true", "cache-control": "no-cache"})
        except Exception:
            # Legacy cover download remains available if optional conversion fails.
            print("Optional homepage cover unavailable; full slide remains available.")
        return count
    finally:
        # LibreOffice runs as an unprivileged UID and creates private directories.
        # Remove only the unique worker-created temporary tree, without following links.
        subprocess.run(["sudo", "rm", "-rf", "--one-file-system", "--", tmp],
                       check=True, timeout=60)


def main():
    stale = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=45)).isoformat()
    patch({"status":"eq.processing","updated_at":"lt."+stale},
          {"status":"queued","published":False,"slide_count":0,"updated_at":now()})
    query = urllib.parse.urlencode({"status":"eq.queued","select":"id","order":"created_at.asc","limit":"2"})
    jobs = json.loads(request(TABLE+"?"+query))
    failures = 0
    for job in jobs:
        pid = job["id"]
        claimed = patch({"id":"eq."+pid,"status":"eq.queued"},{"status":"processing","updated_at":now()})
        if not claimed:
            continue
        try:
            count = convert(pid, claimed[0].get("source_format", "pptx"))
            # Only publish when the persisted, explicit admin opt-in is still true.
            # Conditional update consumes the intent atomically; cancellation wins
            # if committed before the publication update. Older schemas stay draft-only.
            filters = {"id":"eq."+pid,"status":"eq.processing"}
            fields = {"status":"ready","slide_count":count,"published":False,"updated_at":now()}
            if "auto_publish" in claimed[0]:
                result = patch({**filters,"auto_publish":"eq.true"},
                               {**fields,"published":True,"auto_publish":False,"allow_download":False})
                if not result:
                    result = patch({**filters,"auto_publish":"eq.false"}, fields)
            else:
                result = patch(filters, fields)
            if not result:
                raise ValueError("Claim lost")
            print("Presentation converted successfully.")
        except Exception:
            failures += 1
            patch({"id":"eq."+pid,"status":"eq.processing"},
                  {"status":"error","slide_count":0,"published":False,"updated_at":now()})
            print("Presentation conversion failed. Review the original and retry in Admin.")
    print(f"Conversion queue checked; {len(jobs)} queued item(s), {failures} failed.")
    if failures:
        raise SystemExit(1)

def backfill_covers():
    """Bounded, additive cover creation; never re-convert or edit a material."""
    if REF != "vsqwlkqqsxcehvdsdbna" or os.environ.get("STUDY_PPT_COVER_BACKFILL_ACK") != "CREATE_MISSING_PUBLIC_COVERS":
        raise SystemExit("Production cover backfill requires explicit acknowledgment.")
    for bucket in ("ksol-ppt-originals", "ksol-ppt-slides"):
        if json.loads(request("/storage/v1/bucket/" + bucket)).get("public") is not False:
            raise SystemExit("Private bucket check failed.")
    query = urllib.parse.urlencode({"published":"eq.true","status":"eq.ready","select":"id,updated_at","order":"created_at.desc","limit":"8"})
    rows = json.loads(request(TABLE + "?" + query))
    created = skipped = failures = used = 0
    for row in rows:
        pid = row["id"]
        if not re.fullmatch(r"[0-9a-f-]{36}", pid):
            raise ValueError("Invalid material identity")
        try:
            listed = json.loads(request("/storage/v1/object/list/ksol-ppt-slides", "POST",
                json.dumps({"prefix":pid,"search":"slide-1","limit":20}).encode(),"application/json"))
            if not isinstance(listed,list):
                raise ValueError("Unexpected object inventory")
            objects = {x["name"]:x for x in listed}
            if "slide-1-cover.png" in objects:
                skipped += 1
                continue
            source_info = objects.get("slide-1.png")
            size = int((source_info or {}).get("metadata",{}).get("size",0))
            if not 0 < size <= 4*1024*1024 or used+size > 16*1024*1024:
                skipped += 1
                continue
            used += size
            current_query = urllib.parse.urlencode({"id":"eq."+pid,"published":"eq.true","status":"eq.ready","select":"id,updated_at"})
            if json.loads(request(TABLE+"?"+current_query)) != [row]:
                skipped += 1
                continue
            payload = request("/storage/v1/object/authenticated/ksol-ppt-slides/"+pid+"/slide-1.png",limit=size)
            if len(payload) != size or not payload.startswith(b"\x89PNG\r\n\x1a\n"):
                raise ValueError("Source slide changed")
            with tempfile.TemporaryDirectory(prefix="ksol-cover-") as tmp:
                folder = pathlib.Path(tmp)
                folder.chmod(0o777)
                source = folder/"source.png"
                source.write_bytes(payload)
                source.chmod(0o644)
                code = "from PIL import Image; Image.MAX_IMAGE_PIXELS=8000000; im=Image.open('source.png'); assert im.format=='PNG' and im.width*im.height<=8000000; im.thumbnail((640,640),Image.Resampling.LANCZOS); im.convert('RGB').save('cover.png',optimize=True)"
                isolated(["/usr/bin/python3","-I","-c",code],folder,45)
                cover = (folder/"cover.png").read_bytes()
                if not 0 < len(cover) < min(size,512*1024):
                    skipped += 1
                    continue
            if json.loads(request(TABLE+"?"+current_query)) != [row]:
                skipped += 1
                continue
            latest = json.loads(request("/storage/v1/object/list/ksol-ppt-slides","POST",
                json.dumps({"prefix":pid,"search":"slide-1","limit":20}).encode(),"application/json"))
            current = {x["name"]:x for x in latest}
            latest_source = current.get("slide-1.png")
            if (not latest_source or any(latest_source.get(k) != source_info.get(k) for k in ("id","updated_at","metadata"))
                    or "slide-1-cover.png" in current):
                skipped += 1
                continue
            request("/storage/v1/object/ksol-ppt-slides/"+pid+"/slide-1-cover.png",
                "POST",cover,"image/png",{"x-upsert":"false","cache-control":"no-cache"})
            created += 1
        except Exception:
            failures += 1
    print(f"COVER_BACKFILL_CREATED={created} SKIPPED={skipped} FAILED={failures} SOURCE_BYTES_BOUND={used}")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["--backfill-covers"]:
        backfill_covers()
    elif not sys.argv[1:]:
        main()
    else:
        raise SystemExit("Unknown worker mode.")
