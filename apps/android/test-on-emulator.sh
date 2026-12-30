#!/usr/bin/env bash
# Runs in web/ with a device connected: installs the test app and runs the tool tests inside it.
set -uo pipefail
id=io.github.micro4tricks_ai.rozma
adb install -r ../apps/android/out/test.apk || exit 1
adb shell dumpsys webviewupdate | grep -i "current webview"
# Why the app closed, if it does: crashes, and what the system stopped.
mkdir -p app-results
adb logcat -c
adb logcat -v time ActivityManager:I AndroidRuntime:E DEBUG:F libc:F lowmemorykiller:I chromium:W '*:S' > app-results/logcat.txt 2>&1 &
log=$!
# The global limit ends a stuck run while its results can still be written.
npx playwright test -c playwright.apps.config.ts --shard "${SHARD:-1/1}" --global-timeout 2400000
code=$?
kill $log 2>/dev/null
mkdir -p app-results/shots
shot() { adb shell am force-stop $id; adb shell am start -n $id/.MainActivity >/dev/null; sleep 25; adb exec-out screencap -p > "app-results/shots/android-$1.png"; }
shot phone
adb shell wm size 1600x2560; adb shell wm density 320; shot tablet
# A tablet on its side, a folding phone opened, and half a phone screen (two apps side by side).
adb shell wm size 2560x1600; shot tablet-wide
adb shell wm size 1768x2208; adb shell wm density 420; shot foldable
adb shell wm size 1080x1170; adb shell wm density 420; shot split
adb shell wm size reset; adb shell wm density reset
exit $code
