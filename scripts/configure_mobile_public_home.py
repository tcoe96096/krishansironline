"""Inject the same browser-public configuration as Pages, never a secret or service key."""
import os
import re
from pathlib import Path

url = os.environ.get("KSOL_PUBLIC_HOME_URL", "").strip()
key = os.environ.get("KSOL_PUBLIC_HOME_KEY", "").strip()
if not re.fullmatch(r"https://[a-z0-9]+\.supabase\.co", url) or not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key):
    if os.environ.get("KSOL_REQUIRE_PUBLIC_CONFIG") == "GO":
        raise SystemExit("Required browser-public configuration unavailable; refusing disconnected debug build.")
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
if os.environ.get("KSOL_STUDENT_PILOT", "") == "GO" and os.environ.get("KSOL_GOOGLE_OAUTH_PILOT", "") == "GO":
    assert "const val googleOAuthPilot = false" in source
    source = source.replace("const val googleOAuthPilot = false", "const val googleOAuthPilot = true")
    print("Google OAuth PKCE pilot enabled; verified App Links/AASA and redirect allowlist required.")
if os.environ.get("KSOL_STUDENT_PILOT", "") == "GO" and os.environ.get("KSOL_RESULT_PILOT", "") == "GO":
    assert "const val resultPilot = false" in source
    source = source.replace("const val resultPilot = false", "const val resultPilot = true")
    print("Authorized student result read/download pilot enabled; no result publishing.")
if os.environ.get("KSOL_STUDENT_PILOT", "") == "GO" and os.environ.get("KSOL_NOTICE_PILOT", "") == "GO":
    assert "const val noticePilot = false" in source
    source = source.replace("const val noticePilot = false", "const val noticePilot = true")
    print("Authorized student inbox and own read receipts pilot enabled.")
# Native exams have independent gates; neither is available to signed releases.
if os.environ.get("KSOL_EXAM_START", "") == "GO" and os.environ.get("KSOL_EXAM_RESUME", "") != "GO":
    raise SystemExit("Native start requires the resume gate.")
if os.environ.get("KSOL_EXAM_RESUME", "") == "GO":
    if os.environ.get("KSOL_STUDENT_PILOT", "") != "GO":
        raise SystemExit("Native exams require verified student sign-in.")
    assert "const val officialExamResume = false" in source
    source = source.replace("const val officialExamResume = false", "const val officialExamResume = true")
    print("Native resume enabled for authorized debug validation only.")
    if os.environ.get("KSOL_EXAM_START", "") == "GO":
        assert "const val officialExamStart = false" in source
        source = source.replace("const val officialExamStart = false", "const val officialExamStart = true")
        print("Native start enabled for authorized debug validation only.")
path.write_text(source, encoding="utf-8")
print("Browser-public website poster source configured.")
