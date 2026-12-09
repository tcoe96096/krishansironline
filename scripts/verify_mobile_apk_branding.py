"""Validate both final approved logo assets inside the built Android APK."""
from pathlib import Path
from io import BytesIO
import sys
import zipfile
from PIL import Image, ImageChops

root = Path(__file__).resolve().parents[1]
launcher = root / "android/branding/launcher.png"
badge = root / "android/shared/src/commonMain/composeResources/files/branding/ksol-badge.png"

def check_pixels(expected, packaged, label):
    with Image.open(expected) as src, Image.open(BytesIO(packaged)) as dst:
        a, b = src.convert("RGBA"), dst.convert("RGBA")
        if a.size != b.size:
            raise SystemExit(f"{label}: wrong size {b.size}")
        # PNG optimizers may alter invisible RGB values under alpha=0; compare
        # appearance on both black and white backgrounds and the alpha channel.
        if ImageChops.difference(a.getchannel("A"), b.getchannel("A")).getbbox():
            raise SystemExit(f"{label}: alpha changed")
        for color in ((0,0,0,255),(255,255,255,255)):
            bg = Image.new("RGBA", a.size, color)
            aa = Image.alpha_composite(bg,a).convert("RGB")
            bb = Image.alpha_composite(bg,b).convert("RGB")
            if ImageChops.difference(aa,bb).getbbox():
                raise SystemExit(f"{label}: packaged artwork differs")
        print(f"{label}: approved packaged artwork verified ({a.width}x{a.height})")

with zipfile.ZipFile(sys.argv[1]) as apk:
    for name, original, label in [
        ("ksol_approved_logo.png", launcher, "Launcher"),
        ("ksol-badge.png", badge, "Header"),
    ]:
        paths = [p for p in apk.namelist() if p.rsplit("/",1)[-1] == name]
        if len(paths) != 1:
            raise SystemExit(f"{label}: expected exactly one packaged asset, found {paths}")
        check_pixels(original, apk.read(paths[0]), label)
