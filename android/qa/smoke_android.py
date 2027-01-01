"""Guest-only smoke check on the disposable Android emulator used by mobile CI."""
from pathlib import Path
import json
import re
import subprocess
import time
import xml.etree.ElementTree as ET

APP = "online.krishansir.app"
SHOTS = Path("android-launch")
SHOTS.mkdir(exist_ok=True)


def adb(*args, timeout=30):
    return subprocess.check_output(["adb", *args], timeout=timeout)


def shell(*args):
    return adb("shell", *args).decode().strip()


def screenshot(name):
    data = adb("exec-out", "screencap", "-p")
    assert data.startswith(b"\x89PNG"), "Emulator screenshot unavailable"
    (SHOTS / (name + ".png")).write_bytes(data)


def screen():
    path = "/sdcard/ksol-screen.xml"
    shell("rm", "-f", path)
    shell("uiautomator", "dump", path)
    return ET.fromstring(adb("exec-out", "cat", path))


def find(tree, label):
    for node in tree.iter("node"):
        if node.get("package") != APP:
            continue
        if label in (node.get("text"), node.get("content-desc")):
            return node
    return None


def swipe_content_up():
    sizes = re.findall(r"(\d+)x(\d+)", shell("wm", "size"))
    assert sizes, "Unable to read emulator display size"
    width, height = map(int, sizes[-1])
    x = str(width * 38 // 100)
    # Keep the gesture within the scrollable page or drawer, away from fixed bars.
    shell("input", "swipe", x, str(height * 76 // 100), x, str(height * 39 // 100), "450")


def expect(label, timeout=35, scroll=False):
    until = time.monotonic() + timeout
    misses = 0
    swipes = 0
    while time.monotonic() < until:
        try:
            tree = screen()
        except (subprocess.CalledProcessError, ET.ParseError):
            time.sleep(1)
            continue
        if find(tree, label) is not None:
            print("Visible:", label, flush=True)
            return tree
        misses += 1
        # Scroll only where the test explicitly expects a vertically scrollable
        # control. Never replace an assertion with an assumed successful action.
        if scroll and misses >= 2 and swipes < 5:
            swipe_content_up()
            swipes += 1
        time.sleep(1)
    raise AssertionError(f"Missing app control: {label}")


def tap(tree, label):
    node = find(tree, label)
    assert node is not None, f"Missing app control: {label}"
    x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", node.get("bounds")))
    assert x2 > x1 and y2 > y1, f"Empty bounds: {label}"
    shell("input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))


def main():
    shell("am", "start", "-W", "-a", "android.intent.action.MAIN",
          "-c", "android.intent.category.LAUNCHER", "-f", "0x10200000",
          "-n", APP + "/.MainActivity")
    time.sleep(22)  # Wait past the intro and motion fallback.
    pid = shell("pidof", APP)
    assert pid, "App exited during startup"
    search = "Search learning content"
    home = expect(search)
    # The guest panel is optional, not an authentication form. Explicitly
    # exercise its primary action before testing the underlying home content.
    guest = expect("Continue as guest")
    expect("Student login")
    expect("New learner registration")
    assert find(guest, "Email or mobile number") is None, "Guest home requested personal credentials"
    screenshot("01-home-en")
    tap(guest, "Continue as guest")
    home = expect("Quick access", scroll=True)
    assert find(home, "Continue as guest") is None, "Guest prompt was not dismissed"
    screenshot("01b-guest-home")
    tap(home, search)
    results = expect("Close")
    fields = [n for n in results.iter("node") if n.get("class") == "android.widget.EditText"]
    assert len(fields) == 1, "Header search should show exactly one search field"
    screenshot("02-search")
    shell("input", "keyevent", "KEYCODE_BACK")
    home = expect("Quick access", scroll=True)
    assert find(home, "Close") is None, "Back did not close search"
    tap(home, "भाषा हिंदी में बदलें")
    hindi = expect("अध्ययन सामग्री खोजें")
    screenshot("03-home-hi")
    tap(hindi, "Switch language to English")
    home = expect(search)
    tap(home, "Profile")
    profile = expect("Student portal")
    screenshot("04-profile")
    tap(profile, "Student portal")
    login = expect("Email or mobile number")
    assert find(login, "Password") is not None, "Native password field missing"
    assert find(login, "Sign in") is not None, "Native sign-in button missing"
    assert find(login, "Forgot password?") is not None, "Native Forgot password? button missing"
    assert find(login, "Create account") is not None, "Native Create account button missing"
    assert find(login, "Sign in on KSOL website ↗") is None, "Unexpected website redirect on native login"
    assert find(login, "Open student registration") is None, "Unexpected website registration redirect on native student portal"
    screenshot("04b-native-student-login")
    # Verify Forgot password? opens native in-app Email OTP recovery dialog
    tap(login, "Forgot password?")
    recovery = expect("Registered email")
    assert find(recovery, "Send email OTP") is not None, "Native email OTP button missing"
    screenshot("04c-native-forgot-password")
    tap(recovery, "Close")
    login = expect("Email or mobile number")
    # Verify Create account opens Universal Registration (NOT school-only legacy form)
    tap(login, "Create account")
    reg = expect("Create Your Account")
    assert find(reg, "Full name *") is not None, "Universal full name field missing"
    assert find(reg, "School Student") is not None, "School Student category missing"
    assert find(reg, "Competitive Exams") is not None, "Competitive Exams category missing"
    assert find(reg, "College / University") is not None, "College / University category missing"
    assert find(reg, "General Learner") is not None, "General Learner category missing"
    screenshot("04d-universal-registration-school")
    # Switch to Competitive Exams (includes teaching exams HTET/CTET) — must NOT show school fields
    tap(reg, "Competitive Exams")
    comp = expect("Target examinations *")
    assert find(comp, "HTET") is not None, "Teaching exam HTET missing in competitive category"
    assert find(comp, "CTET") is not None, "Teaching exam CTET missing in competitive category"
    assert find(comp, "School (optional)") is None, "School field leaked into Competitive Exams category"
    assert find(comp, "Roll number (optional)") is None, "Roll number leaked into Competitive Exams category"
    screenshot("04e-universal-registration-competitive")
    # Switch to College / University — must show Course * and NO school fields
    tap(comp, "College / University")
    higher = expect("Course *")
    assert find(higher, "School (optional)") is None, "School field leaked into College / University category"
    screenshot("04f-universal-registration-higher")
    # Switch to General Learner — must show Learning interest (optional) and NO school fields
    tap(higher, "General Learner")
    general = expect("Learning interest (optional)")
    assert find(general, "School (optional)") is None, "School field leaked into General Learner category"
    tap(general, "Close")
    expect("Email or mobile number")
    shell("input", "keyevent", "KEYCODE_BACK")
    expect("Student portal")
    shell("input", "keyevent", "KEYCODE_BACK")
    expect("Quick access", scroll=True)

    # Use a foreground pressure signal while the app is visibly resumed.
    # Android may still classify the process as foreground just after Home.
    response = shell("am", "send-trim-memory", APP, "RUNNING_CRITICAL")
    assert "Error" not in response, response
    expect("Quick access", scroll=True)
    assert shell("pidof", APP) == pid, "App restarted under memory pressure"
    print("Foreground memory pressure passed.")
    shell("input", "keyevent", "KEYCODE_HOME")
    time.sleep(3)
    shell("am", "start", "-W", "-a", "android.intent.action.MAIN",
          "-c", "android.intent.category.LAUNCHER", "-f", "0x10200000",
          "-n", APP + "/.MainActivity")
    home = expect(search)
    assert shell("pidof", APP) == pid, "App restarted on resume"
    screenshot("05-after-trim")
    if find(home, "Full") is not None:
        tap(home, "Full")
        full = expect("Close")
        screenshot("06-fullscreen-poster")
        tap(full, "Close")
        home = expect("Quick access", scroll=True)
    tap(home, "Updates")
    expect("Current affairs and general awareness")
    time.sleep(3)
    screenshot("07-updates")

    # Verify the new native GK module through the actual guest drawer, not a
    # website handoff. Use the checked-out snapshot to keep this test valid
    # when legitimate public questions are added in a later build.
    tap(expect("Open navigation menu"), "Open navigation menu")
    tap(expect("Current Affairs", scroll=True), "Current Affairs")
    tap(expect("MCQ Practice", scroll=True), "MCQ Practice")
    snapshot = json.loads(Path(
        "android/shared/src/commonMain/composeResources/files/gk-practice.json"
    ).read_text(encoding="utf-8"))
    expect(f"Questions: {len(snapshot)}", scroll=True)
    first = snapshot[0]
    expect(first["question"]["en"], scroll=True)
    correct = first["options"][first["correct"]]["en"]
    tap(expect(correct, scroll=True), correct)
    expect("Correct", scroll=True)
    screenshot("07b-native-gk-practice")

    tap(expect("Home"), "Home")
    expect("Quick access", scroll=True)
    shell("cmd", "uimode", "night", "yes")
    time.sleep(3)
    expect("Quick access", scroll=True)
    screenshot("08-home-dark")
    print("Startup, guest entry, single search, Back, language, guest profile, native GK practice, memory trim and dark home passed.")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        screenshot("failure")
        raise
