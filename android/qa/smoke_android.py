"""Guest-only smoke check on the disposable Android emulator used by mobile CI."""
from pathlib import Path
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


def expect(label, timeout=35):
    until = time.monotonic() + timeout
    while time.monotonic() < until:
        try:
            tree = screen()
        except (subprocess.CalledProcessError, ET.ParseError):
            time.sleep(1)
            continue
        if find(tree, label) is not None:
            print("Visible:", label, flush=True)
            return tree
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
    screenshot("01-home-en")
    tap(home, search)
    results = expect("Close")
    fields = [n for n in results.iter("node") if n.get("class") == "android.widget.EditText"]
    assert len(fields) == 1, "Header search should show exactly one search field"
    screenshot("02-search")
    shell("input", "keyevent", "KEYCODE_BACK")
    home = expect("Quick access")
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
    # Verify Create account opens native 3-step registration dialog
    tap(login, "Create account")
    reg = expect("Create student account")
    assert find(reg, "Student full name *") is not None, "Native registration name field missing"
    assert find(reg, "Continue") is not None, "Native registration Continue button missing"
    screenshot("04d-native-student-registration")
    tap(reg, "Close")
    expect("Email or mobile number")
    shell("input", "keyevent", "KEYCODE_BACK")
    expect("Student portal")
    shell("input", "keyevent", "KEYCODE_BACK")
    expect("Quick access")

    # Use a foreground pressure signal while the app is visibly resumed.
    # Android may still classify the process as foreground just after Home.
    response = shell("am", "send-trim-memory", APP, "RUNNING_CRITICAL")
    assert "Error" not in response, response
    expect("Quick access")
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
        home = expect("Quick access")
    tap(home, "Updates")
    expect("Current affairs and general awareness")
    time.sleep(3)
    screenshot("07-updates")
    tap(expect("Home"), "Home")
    expect("Quick access")
    shell("cmd", "uimode", "night", "yes")
    time.sleep(3)
    expect("Quick access")
    screenshot("08-home-dark")
    print("Startup, single search, Back, language, guest profile, memory trim and dark home passed.")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        screenshot("failure")
        raise
