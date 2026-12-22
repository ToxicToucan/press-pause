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
sleep 25; shots 10 10
( brew install facebook/fb/idb-companion && python3 -m pip install --break-system-packages fb-idb ) >/tmp/idb.log 2>&1 || tail -5 /tmp/idb.log
do_ui() { echo "ui $*"; perl -e 'alarm 60; exec @ARGV' python3 -m idb.cli.main ui "$@" --udid "$udid" 2>&1 | tail -3 || true; sleep 4; }
# Taps by label, so nothing depends on where things sit.
tap() {
  local at
  at=$(perl -e 'alarm 60; exec @ARGV' python3 -m idb.cli.main ui describe-all --udid "$udid" 2>/tmp/idb.err | python3 -c '
import json,sys
t=sys.stdin.read(); d=json.loads(t[t.index("["):])
w=sys.argv[1]; m=[e for e in d if (e.get("AXLabel") or "")==w] or [e for e in d if (e.get("AXLabel") or "").startswith(w)] or [e for e in d if w in (e.get("AXLabel") or "")]
f=m[-1]["frame"]; print(int(f["x"]+f["width"]/2), int(f["y"]+f["height"]/2))' "$1") || { echo "no $1"; tail -3 /tmp/idb.err; return 0; }
  # shellcheck disable=SC2086
  do_ui tap $at
}
up() { do_ui swipe --duration 0.4 180 520 180 "$1"; }
back() { do_ui swipe --duration 0.3 4 400 330 400; }
shot() { xcrun simctl io "$udid" screenshot --display=1 "simulator-screens/$1.png" >/dev/null 2>&1; }
sips -Z 1600 assets/images/icon.png --out /tmp/photo.png >/dev/null; xcrun simctl addmedia "$udid" /tmp/photo.png || true
do_ui describe-all >/dev/null
tap 'More'; tap 'Add a sample game'; shot 11
tap 'Start the timer'; sleep 5; shot 12; tap 'Pause the timer'; shot 13
tap 'Where was I?'; shot 14; tap 'Back'
tap '+ To-do'; do_ui text 'Light the lanterns'; tap 'Continue'; tap 'Count it'; tap 'Out of'; do_ui text '12'
do_ui swipe --duration 0.4 180 200 180 600; shot 15; tap 'Save'; shot 16
up 60; up 60; shot 17
tap 'Characters'; shot 18; tap 'Spider Faces'; shot 19; tap 'Back'; tap 'Back'
tap 'Places, '; shot 20; tap 'Back'
up 60; shot 21
tap '4 stars'; tap '4 stars'; shot 22
up 60; up 60; up 60; shot 23
tap 'Change picture'; shot 24
tap 'Choose a photo for the cover'; sleep 4; shot 25
do_ui tap 60 330; sleep 5; shot 26
tap 'Zoom in'; do_ui swipe --duration 0.5 150 180 230 230; shot 27
tap 'Save'; shot 28
do_ui swipe --duration 0.2 180 200 180 640; do_ui swipe --duration 0.2 180 200 180 640; do_ui swipe --duration 0.2 180 200 180 640; shot 29
tap 'Back'; tap 'Backup and restore'; tap 'Save backup file'; sleep 3; shot 30
