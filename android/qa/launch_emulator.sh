#!/usr/bin/env bash
# Run on the disposable Linux CI runner, with the Android SDK and a fresh APK.
set -euo pipefail
export PATH="$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"
image='system-images;android-34;google_apis;x86_64'
sdkmanager "emulator" "platform-tools" "$image"
# Keep the SDK manager and emulator on the same AVD path across SDK revisions.
export ANDROID_USER_HOME="$RUNNER_TEMP/ksol-android"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"
echo no | avdmanager create avd --force --name ksol-smoke --package "$image" --device pixel_5 \
  --path "$ANDROID_AVD_HOME/ksol-smoke.avd"
if [[ ! -s "$ANDROID_AVD_HOME/ksol-smoke.ini" ]]; then
  test -s "$ANDROID_AVD_HOME/ksol-smoke.avd/config.ini"
  printf 'avd.ini.encoding=UTF-8\npath=%s\ntarget=android-34\n' \
    "$ANDROID_AVD_HOME/ksol-smoke.avd" > "$ANDROID_AVD_HOME/ksol-smoke.ini"
fi
emulator -list-avds | grep -Fx ksol-smoke
adb start-server
emulator -avd ksol-smoke -accel on -no-window -no-boot-anim -no-audio -no-snapshot \
  -gpu swiftshader -camera-back none -camera-front none -memory 3072 > "$RUNNER_TEMP/ksol-emulator.log" 2>&1 &
pid=$!
cleanup() {
  rc=$?
  if (( rc != 0 )); then tail -60 "$RUNNER_TEMP/ksol-emulator.log"; fi
  kill "$pid" 2>/dev/null || true
}
trap cleanup EXIT
for _ in {1..90}; do
  kill -0 "$pid"
  if adb get-state 2>/dev/null | grep -qx device; then break; fi
  sleep 2
done
adb get-state | grep -qx device
for _ in {1..90}; do
  kill -0 "$pid"
  if [[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]]; then break; fi
  sleep 2
done
test "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb install -t "$1"
python3 -u android/qa/smoke_android.py
