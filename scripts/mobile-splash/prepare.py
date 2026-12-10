#!/usr/bin/env python3
"""Install the approved website-theme startup clip into both native debug resource locations."""
from pathlib import Path
import hashlib
import shutil

ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path(__file__).with_name("KSOL_Website_Theme_App.mp4")
SHA256 = "dda7e6e4ab1385b3523d9ea57116249830bba5a376e27376984cf6de971018f4"
TARGETS = (
    ROOT / "android/app/src/main/res/raw/ksol_classroom_intro.mp4",
    ROOT / "android/iosApp/ClassroomAssets/ksol_classroom_intro.mp4",
)

def main():
    if not SOURCE.is_file():
        print("::warning::Website-theme video not uploaded; this build contains only the logo fallback, not the selected animation.")
        return
    if hashlib.sha256(SOURCE.read_bytes()).hexdigest() != SHA256:
        raise SystemExit("Website-theme video does not match the approved asset checksum.")
    for target in TARGETS:
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(SOURCE, target)
    print("Approved website-theme startup video copied to both native resource folders.")

if __name__ == "__main__":
    main()
