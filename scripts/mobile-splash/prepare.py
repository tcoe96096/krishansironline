#!/usr/bin/env python3
"""Install the approved Classroom clip into both native debug resource locations."""
from pathlib import Path
import hashlib
import shutil

ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path(__file__).with_name("ksol_classroom_intro.mp4")
SHA256 = "476da12d0bab2fa6ee4d167df59e1ed532a9961aec288df6eb9c59eec48fbb02"
TARGETS = (
    ROOT / "android/app/src/main/res/raw/ksol_classroom_intro.mp4",
    ROOT / "android/iosApp/ClassroomAssets/ksol_classroom_intro.mp4",
)

def main():
    if not SOURCE.is_file():
        print("Classroom clip not uploaded; native splash will use the logo fallback.")
        return
    if hashlib.sha256(SOURCE.read_bytes()).hexdigest() != SHA256:
        raise SystemExit("Classroom video does not match the approved asset checksum.")
    for target in TARGETS:
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(SOURCE, target)
    print("Approved Classroom video copied to both native resource folders.")

if __name__ == "__main__":
    main()
