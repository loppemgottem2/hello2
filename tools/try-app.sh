#!/bin/bash
# Installs the built APK on the running emulator and takes pictures of it, online and offline.
mkdir -p try; APP=com.ridthething.app; shot() { adb exec-out screencap -p > "try/$1.png"; }
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell wm size 720x1280; adb shell wm density 320; adb logcat -c
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb shell am start -W -n $APP/.MainActivity; sleep 25; shot 1-menu
adb shell input tap 640 457; sleep 45; shot 2-play
adb shell input swipe 180 540 180 440 3000; shot 3-walked
adb shell input keyevent BACK; sleep 6; shot 4-back-pauses
adb shell input keyevent BACK; sleep 4; adb shell dumpsys activity activities | grep -m2 -i "topResumed\|mResumed" > try/after-second-back.txt
adb shell am force-stop $APP; adb shell pm clear $APP; adb shell cmd connectivity airplane-mode enable; sleep 5
adb shell am start -W -n $APP/.MainActivity; sleep 20; shot 5-offline-menu
adb shell input tap 640 457; sleep 45; shot 6-offline-play
adb logcat -d | grep -i "chromium\|capacitor\|AndroidRuntime\|ridthething" | tail -200 > try/log.txt; exit 0
