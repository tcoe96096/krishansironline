#!/usr/bin/env python3
"""Bundle the approved website-theme clip for native mobile builds."""
from pathlib import Path
import hashlib
import shutil
import subprocess
import tempfile
import sys

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
APP = HERE / "KSOL_Website_Theme_App.mp4"
UPLOADED = HERE / "KSOL_Gemini_Startup_Final.mp4"
APP_SHA = "dda7e6e4ab1385b3523d9ea57116249830bba5a376e27376984cf6de971018f4"
DEMO_SHA = "728c46ae75457dd6b06e10bfe172810d1cb4267b09ef362087fa3e56d6c02676"
TARGETS = (
    ROOT / "android/app/src/main/res/raw/ksol_classroom_intro.mp4",
    ROOT / "android/iosApp/ClassroomAssets/ksol_classroom_intro.mp4",
)

def verify(path, expected):
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise SystemExit(f"Unapproved startup video checksum: {path.name}")

def install(source):
    for target in TARGETS:
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        if hashlib.sha256(target.read_bytes()).digest() != hashlib.sha256(source.read_bytes()).digest():
            raise SystemExit(f"Video copy verification failed: {target}")
    print("Approved startup clip bundled for Android and iOS; copies verified.")
    if "--android-motion" in sys.argv:
        from PIL import Image
        motion = TARGETS[0].with_name("ksol_classroom_motion.webp")
        subprocess.run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin",
            "-i", str(source), "-an", "-vf", "fps=20,scale=360:-2:flags=lanczos",
            "-c:v", "libwebp_anim", "-quality", "76", "-compression_level", "4",
            "-loop", "0", "-y", str(motion)
        ], check=True)
        with Image.open(motion) as img:
            if not img.is_animated or img.n_frames < 150:
                raise SystemExit("Startup motion backup has insufficient frames")
            print(f"Startup motion backup: {img.n_frames} frames, {img.size}")

def main():
    if APP.is_file():
        verify(APP, APP_SHA)
        install(APP)
        return
    if not UPLOADED.is_file():
        raise SystemExit("Approved startup video is required for this build")
    verify(UPLOADED, DEMO_SHA)
    # Uploaded preview is byte-identical to the approved website-theme demo.
    # Remove its baked progress line/percentage only, preserving the full canvas,
    # 60fps playback and all branding. Native readiness owns the visible bar.
    with tempfile.TemporaryDirectory(prefix="ksol-startup-") as tmp:
        cleaned = Path(tmp) / "startup.mp4"
        subprocess.run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin",
            "-threads", "2", "-filter_threads", "2", "-i", str(UPLOADED),
            "-map", "0:v:0", "-vf", "delogo=x=100:y=1437:w=520:h=76:show=0",
            "-an", "-c:v", "libx264", "-threads", "2", "-preset", "veryfast",
            "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            "-y", str(cleaned)
        ], check=True)
        if not cleaned.is_file() or cleaned.stat().st_size < 10000:
            raise SystemExit("Cleaned startup clip invalid")
        install(cleaned)

if __name__ == "__main__":
    main()
