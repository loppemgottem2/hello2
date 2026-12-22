#!/bin/bash
# Installs the built APK on the running emulator and plays the packed copy of the game in it.
mkdir -p try; APP=com.ridthething.app
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell wm size 720x1280; adb shell wm density 320; adb logcat -c
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb shell cmd connectivity airplane-mode enable; sleep 3
adb shell am start -W -n $APP/.MainActivity; sleep 15; adb exec-out screencap -p > try/p0-menu.png
timeout 900 node tools/try-app.mjs; OK=$?
adb shell input keyevent BACK; sleep 3; adb shell dumpsys activity activities | grep -m1 topResumed > try/after-second-back.txt
adb logcat -d | grep -i "chromium\|AndroidRuntime\|ridthething" | tail -60 > try/log.txt; exit $OK
