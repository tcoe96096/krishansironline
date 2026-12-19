#!/usr/bin/env bash
set -euo pipefail
mkdir -p launch-diagnostics/crash-reports
touch launch-diagnostics/.test-start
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
    # Preserve any real crash stack before terminating the test app.
    if [ "$rc" -ne 0 ]; then
        sleep 3
        for directory in "$HOME/Library/Logs/DiagnosticReports" "$HOME/Library/Developer/CoreSimulator/Devices/$device/data/Library/Logs/CrashReporter" "$HOME/Library/Developer/CoreSimulator/Devices/$device/data/Library/Logs/DiagnosticReports"; do
            [ -d "$directory" ] || continue
            find "$directory" -type f -newer launch-diagnostics/.test-start \
                \( -iname 'KSOL*.ips' -o -iname 'KSOL*.crash' -o -iname 'KSOL*.diag' \) \
                -exec cp -p {} launch-diagnostics/crash-reports/ \; || true
        done
        xcrun simctl spawn "$device" log show --last 3m --style compact \
            --predicate '(process == "ReportCrash" OR process == "CrashReporter" OR process == "runningboardd" OR process == "SpringBoard") AND (eventMessage CONTAINS[c] "KSOL" OR eventMessage CONTAINS[c] "online.krishansir.app")' \
            > launch-diagnostics/crash-system.log 2>&1 || true
    fi
    xcrun simctl terminate "$device" "$bundle" >/dev/null 2>&1 || true
    rm -rf "$tmp"
    exit "$rc"
}
trap collect EXIT
xcrun simctl boot "$device" || true
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$app"
# Capture exception output when supported by this Xcode version.
launch_args=(--terminate-running-process)
if xcrun simctl help launch 2>&1 | grep -F -- '--stdout' >/dev/null; then
    launch_args+=(--stdout="$(pwd)/launch-diagnostics/app-stdout.log" --stderr="$(pwd)/launch-diagnostics/app-stderr.log")
fi
result="$(xcrun simctl launch "${launch_args[@]}" "$device" "$bundle")"
printf '%s\n' "$result" | tee launch-diagnostics/launch-result.txt
pid="$(printf '%s\n' "$result" | awk -F': ' 'END {print $NF}')"
[[ "$pid" =~ ^[0-9]+$ ]]
# Observe past the full 9.93-second intro and into the home screen.
for elapsed in 5 10 15 20; do
    sleep 5
    kill -0 "$pid" || { echo "App exited within ${elapsed}s after launch; inspect crash reports"; exit 1; }
    xcrun simctl io "$device" screenshot "launch-diagnostics/screen-${elapsed}s.png" || true
done
echo "iOS app process survived the 20-second simulator launch check."
