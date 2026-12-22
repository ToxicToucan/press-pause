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
shots 10 49
sleep 15
xcrun simctl launch "$udid" com.apple.Preferences
sleep 4
xcrun simctl launch "$udid" com.toxictoucan.gamejournal
shots 60 65
