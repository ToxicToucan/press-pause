#!/usr/bin/env bash
set -euo pipefail
app=$1
mkdir -p simulator-screens
udid=$(xcrun simctl list devices available -j | jq -r '[.devices[][] | select(.name == "iPhone Duo")][-1].udid')
xcrun simctl bootstatus "$udid" -b >/dev/null
xcrun simctl ui "$udid" appearance dark
sleep 20
xcrun simctl install "$udid" "$app"
shots() {
  for shot in $(seq "$1" "$2"); do
    xcrun simctl io "$udid" screenshot --display=1 "simulator-screens/$shot.png" >/dev/null 2>&1
    sleep 0.5
  done
}
xcrun simctl launch "$udid" com.toxictoucan.gamejournal
shots 10 59
xcrun simctl launch "$udid" com.apple.Preferences
sleep 4
xcrun simctl launch "$udid" com.toxictoucan.gamejournal
shots 60 62
# Real touches, if the tool for them works on this Xcode.
( brew install facebook/fb/idb-companion && python3 -m pip install --break-system-packages fb-idb ) >/tmp/idb.log 2>&1 || tail -5 /tmp/idb.log
swipe() { timeout 60 python3 -m idb.cli.main ui swipe --udid "$udid" --duration 0.3 "$@" 2>&1 | tail -3 || true; sleep 2; }
swipe 330 500 40 500; shots 70 70
swipe 40 500 330 500; shots 71 71
swipe 40 500 330 500; shots 72 72
