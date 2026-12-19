#!/usr/bin/env bash
# Runs in web/ with a device connected: installs the test app and runs the tool tests inside it.
set -uo pipefail
id=io.github.micro4tricks_ai.officelab
adb install -r ../apps/android/android/app/build/outputs/apk/debug/app-debug.apk || exit 1
adb shell dumpsys webviewupdate | grep -i "current webview"
npx playwright test -c playwright.apps.config.ts
code=$?
mkdir -p app-results/shots
shot() { adb shell am force-stop $id; adb shell am start -n $id/.MainActivity >/dev/null; sleep 8; adb exec-out screencap -p > "app-results/shots/android-$1.png"; }
shot phone
adb shell wm size 1600x2560; adb shell wm density 320; shot tablet
adb shell wm size reset; adb shell wm density reset
exit $code
