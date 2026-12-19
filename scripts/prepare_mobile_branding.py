"""Verify exact approved artwork; decode the legacy WebP badge losslessly for native resources."""
from pathlib import Path
import shutil
import struct
import hashlib

root = Path(__file__).resolve().parents[1]
source = root / "android" / "branding"
launcher, badge = source / "launcher.png", source / "badge.png"
if not launcher.is_file() and not badge.is_file():
    print("Approved logo assets not uploaded; retain existing launcher and omit new header image.")
    raise SystemExit(0)

def validate(path):
    data = path.read_bytes()
    assert len(data) <= 5_000_000 and data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR", f"Invalid PNG: {path.name}"
    w, h = struct.unpack(">II", data[16:24])
    assert w == h and 512 <= w <= 2048, f"Invalid square logo: {path.name}"

# The square launcher and round header are distinct, separately approved assets.
validate(launcher)
for asset, expected in (
    (launcher, "90fdc82b9b13bddbff7715ec98c22de1cc3f269fded459808e6f92b47466fe69"),
    (badge, "db55ee98fe512d29298c1e3f8c682aa7350957283472bff1c5bcbde4a8c458d3"),
):
    assert hashlib.sha256(asset.read_bytes()).hexdigest() == expected, f"Incorrect approved artwork: {asset.name}"
android = root / "android/app/src/main/res/drawable-nodpi"
shutil.copyfile(launcher, android / "ksol_approved_logo.png")
(android / "ksol_approved_logo.webp").unlink(missing_ok=True)
header = root / "android/shared/src/commonMain/composeResources/files/branding"
header.mkdir(parents=True, exist_ok=True)
# The approved badge source has a legacy .png filename but contains WebP bytes.
# Verify the original hash above, decode without resizing, and retain its color profile.
from PIL import Image
with Image.open(badge) as original:
    assert original.format in ("WEBP", "PNG") and original.width == original.height and 512 <= original.width <= 2048, "Invalid approved badge"
    assert getattr(original, "n_frames", 1) == 1, "Animated badge not allowed"
    original.load()
    pixels = original.convert("RGBA")
    output = header / "ksol-badge.png"
    pixels.save(output, format="PNG", icc_profile=original.info.get("icc_profile"))
    validate(output)
    with Image.open(output) as converted:
        assert converted.convert("RGBA").tobytes() == pixels.tobytes(), "Badge pixels changed"
print("Approved launcher copied and badge decoded without redrawing or pixel changes.")
