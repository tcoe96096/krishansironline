"""Copy approved PNGs verbatim into native build resource paths."""
from pathlib import Path
import shutil
import struct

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

validate(launcher)
# Use the same approved artwork everywhere unless an explicit alternate badge is provided.
if badge.is_file():
    validate(badge)
else:
    badge = launcher
android = root / "android/app/src/main/res/drawable-nodpi"
shutil.copyfile(launcher, android / "ksol_approved_logo.png")
(android / "ksol_approved_logo.webp").unlink(missing_ok=True)
header = root / "android/shared/src/commonMain/composeResources/files/branding"
header.mkdir(parents=True, exist_ok=True)
shutil.copyfile(badge, header / "ksol-badge.png")
print("Approved launcher and header PNGs copied without redrawing.")
