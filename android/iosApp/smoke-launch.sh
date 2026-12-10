#!/usr/bin/env bash
set -euo pipefail
mkdir -p launch-diagnostics
# Test the exact archive that will be uploaded to Appetize, not the build directory.
tmp="$(mktemp -d)"
ditto -x -k KSOL-simulator.zip "$tmp"
app="$tmp/KSOL.app"
test -x "$app/KSOL"
xcrun simctl list devices available -j > launch-diagnostics/devices.json
device="$(python3 - <<'PY'
import json
from pathlib import Path
d=json.loads(Path("launch-diagnostics/devices.json").read_text())["devices"]
for runtime, devices in reversed(list(d.items())):
    if ".iOS-" not in runtime: continue
    iphones=[x for x in devices if x.get("isAvailable") and x["name"].startswith("iPhone")]
    if iphones:
        print(next((x["udid"] for x in iphones if x["state"]=="Booted"), iphones[0]["udid"]))
        break
else:
    raise SystemExit("No available iOS iPhone simulator on runner")
PY
)"
bundle="$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Info.plist")"
collect() {
    rc=$?
    xcrun simctl io "$device" screenshot launch-diagnostics/screen.png || true
    xcrun simctl spawn "$device" log show --last 2m --style compact --predicate 'process == "KSOL" OR (process == "SpringBoard" AND eventMessage CONTAINS "online.krishansir.app")' > launch-diagnostics/launch.log 2>&1 || true
    xcrun simctl terminate "$device" "$bundle" >/dev/null 2>&1 || true
    rm -rf "$tmp"
    exit "$rc"
}
trap collect EXIT
xcrun simctl boot "$device" || true
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$app"
result="$(xcrun simctl launch --terminate-running-process "$device" "$bundle")"
printf '%s\n' "$result" | tee launch-diagnostics/launch-result.txt
pid="$(printf '%s\n' "$result" | awk -F': ' 'END {print $NF}')"
[[ "$pid" =~ ^[0-9]+$ ]]
sleep 10
kill -0 "$pid" || { echo "App exited after launch; inspect diagnostic logs"; exit 1; }
echo "iOS app process survived the 10-second simulator launch check."
