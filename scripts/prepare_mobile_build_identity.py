"""Stamp a native build with its checked-out commit and approved build label."""
import argparse
from pathlib import Path
import re
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument("--sha", required=True)
parser.add_argument("--label", required=True)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
if not re.fullmatch(r"[a-f0-9]{40}", args.sha):
    parser.error("Invalid commit SHA")
if not re.fullmatch(r"(debug-[0-9]+-[0-9]+|signed-[0-9]+)", args.label):
    parser.error("Invalid build label")
if subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip() != args.sha:
    parser.error("Build identity does not match checked-out commit")
target = root / "android/shared/src/commonMain/kotlin/online/krishansir/shared/MobileBuildIdentity.kt"
target.write_text(
    'package online.krishansir.shared\n\n'
    'internal object MobileBuildIdentity {\n'
    f'    const val sha = "{args.sha}"\n'
    f'    const val label = "{args.label}"\n'
    '}\n', encoding="utf-8")
print(f"Build identity: {args.label} / {args.sha}")
