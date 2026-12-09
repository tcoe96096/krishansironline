#!/usr/bin/env python3
"""Prepare the approved V2 splash in a debug build checkout, not in production."""
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[2]
BUNDLE = Path(__file__).with_name("KSOL_Splash_Integration_v2.zip")
SHA256 = "de3b8966ca16614d3766a1539ba8bde4e297b3f163fc9221105bdc655d17fb70"
REL = Path("android/shared/src/commonMain/kotlin/online/krishansir/shared")
DRAW = Path("android/shared/src/commonMain/composeResources/drawable")
ENTRY = ROOT / REL / "KsolApp.kt"
ANCHOR = "    KsolContent(onExternalBack, backRequest, studentSession = null, pdfRenderer = renderer, pdfExporter = exporter, pushStore = pushStore)"
REPLACEMENT = """    // The unconfigured debug shell is ready after its first real layout.
    // No artificial minimum playback duration and no live-service activation.
    var laidOut by remember { mutableStateOf(false) }
    var ready by remember { mutableStateOf(false) }
    LaunchedEffect(laidOut) {
        if (laidOut) {
            withFrameNanos { }
            ready = true
        }
    }
    Box(Modifier.fillMaxSize()) {
        Box(Modifier.fillMaxSize().onGloballyPositioned { laidOut = true }) {
            KsolContent(onExternalBack, backRequest, studentSession = null, pdfRenderer = renderer, pdfExporter = exporter, pushStore = pushStore)
        }
        AnimatedVisibility(visible = !ready, exit = fadeOut(tween(220)), modifier = Modifier.fillMaxSize()) {
            StartupSplash(ready)
        }
    }"""
IMPORTS = """import androidx.compose.runtime.*
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeOut
import androidx.compose.animation.core.tween
import androidx.compose.ui.layout.onGloballyPositioned
"""

def main():
    if not BUNDLE.is_file():
        print("Approved splash bundle not present; existing debug build is unchanged.")
        return
    if hashlib.sha256(BUNDLE.read_bytes()).hexdigest() != SHA256:
        raise SystemExit("Splash ZIP does not match the approved V2 checksum.")
    entry = ENTRY.read_text()
    if entry.count(ANCHOR) != 1 or entry.count("import androidx.compose.runtime.*\n") != 1:
        raise SystemExit("Native startup entry changed; reconcile before enabling splash.")
    required = ["apply_splash.py", str(REL / "StartupSplash.kt")]
    required += [str(DRAW / f"ksol_splash_{i}.png") for i in range(7)]
    with TemporaryDirectory(prefix="ksol-approved-splash-") as tmp:
        staging = Path(tmp)
        with zipfile.ZipFile(BUNDLE) as z:
            if z.testzip() is not None:
                raise SystemExit("Splash ZIP is corrupt.")
            for name in required:
                if z.namelist().count(name) != 1:
                    raise SystemExit(f"Missing or duplicate approved resource: {name}")
                target = staging / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(z.read(name))
        # The installer itself is covered by the exact approved archive checksum.
        installer = [sys.executable, str(staging / "apply_splash.py"), str(ROOT)]
        subprocess.run(installer + ["--check"], check=True)
        subprocess.run(installer, check=True)
        ENTRY.write_text(entry.replace(ANCHOR, REPLACEMENT).replace(
            "import androidx.compose.runtime.*\n", IMPORTS))
    print("Approved V2 splash prepared for Android and iOS debug compilation; no release.")

if __name__ == "__main__":
    main()
