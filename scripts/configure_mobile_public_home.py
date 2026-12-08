"""Inject the same browser-public configuration as Pages, never a secret or service key."""
import os
import re
from pathlib import Path

url = os.environ.get("KSOL_PUBLIC_HOME_URL", "").strip()
key = os.environ.get("KSOL_PUBLIC_HOME_KEY", "").strip()
if not re.fullmatch(r"https://[a-z0-9]+\.supabase\.co", url) or not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key):
    print("Public website configuration unavailable; poster access remains disconnected.")
    raise SystemExit(0)

path = Path("android/shared/src/commonMain/kotlin/online/krishansir/shared/PublicHomeConfig.kt")
source = path.read_text(encoding="utf-8")
assert 'const val url = ""' in source and 'const val key = ""' in source
source = source.replace('const val url = ""', f'const val url = "{url}"').replace('const val key = ""', f'const val key = "{key}"')
# Only the debug workflow can supply this opt-in. Signed release keeps it off.
if os.environ.get("KSOL_STUDENT_PILOT", "") == "GO":
    assert "const val studentPilot = false" in source
    source = source.replace("const val studentPilot = false", "const val studentPilot = true")
    print("Student password sign-in pilot enabled; use authorized test accounts only.")
if os.environ.get("KSOL_STUDENT_PILOT", "") == "GO" and os.environ.get("KSOL_RESULT_PILOT", "") == "GO":
    assert "const val resultPilot = false" in source
    source = source.replace("const val resultPilot = false", "const val resultPilot = true")
    print("Authorized student result read/download pilot enabled; no result publishing.")
if os.environ.get("KSOL_STUDENT_PILOT", "") == "GO" and os.environ.get("KSOL_NOTICE_PILOT", "") == "GO":
    assert "const val noticePilot = false" in source
    source = source.replace("const val noticePilot = false", "const val noticePilot = true")
    print("Authorized student inbox and own read receipts pilot enabled.")
path.write_text(source, encoding="utf-8")
print("Browser-public website poster source configured.")
