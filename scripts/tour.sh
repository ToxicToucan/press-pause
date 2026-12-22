#!/usr/bin/env bash
set -euo pipefail
app=$1
mkdir -p simulator-screens
udid=$(xcrun simctl list devices available -j | jq -r '[.devices[][] | select(.name == "iPhone Duo")][-1].udid')
xcrun simctl bootstatus "$udid" -b >/dev/null
xcrun simctl install "$udid" "$app"
xcrun simctl launch "$udid" com.toxictoucan.gamejournal
for shot in $(seq 10 60); do
  xcrun simctl io "$udid" screenshot --display=1 "simulator-screens/$shot.png" >/dev/null 2>&1
  sleep 1
done
