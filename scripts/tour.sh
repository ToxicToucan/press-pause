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
m=[e for e in d if sys.argv[1] in (e.get("AXLabel") or "")]
f=m[-1]["frame"]; print(int(f["x"]+f["width"]/2), int(f["y"]+f["height"]/2))' "$1") || { echo "no $1"; tail -3 /tmp/idb.err; return 0; }
  # shellcheck disable=SC2086
  do_ui tap $at
}
up() { do_ui swipe --duration 0.4 180 520 180 "$1"; }
do_ui describe-all >/dev/null
do_ui swipe --duration 0.2 330 500 40 500; shots 11 11
do_ui swipe --duration 0.2 330 500 40 500; shots 12 12
tap 'Add a sample game'; shots 13 13
tap 'Add 1 to'; tap '+ To-do'; do_ui text 'Light the lanterns'; tap 'Count it'; shots 14 14
tap 'Out of'; do_ui text '12'; shots 15 15
tap 'Save'; shots 16 16
tap 'Where was I'; shots 17 17
do_ui swipe --duration 0.3 60 400 360 400; shots 18 18
up 60; up 60; shots 19 19
tap 'Characters'; shots 20 20
tap 'Spider Faces'; shots 21 21
do_ui swipe --duration 0.3 60 400 360 400
do_ui swipe --duration 0.3 60 400 360 400
tap 'Places, '; shots 22 22
do_ui swipe --duration 0.3 60 400 360 400
up 200; shots 23 23
tap '4 stars'; tap '4 stars'; shots 24 24
do_ui swipe --duration 0.3 60 400 360 400; shots 25 25
tap 'Backup and restore'; tap 'Save backup file'; shots 26 26
tap 'Close'; do_ui swipe --duration 0.3 60 200 360 200
tap 'Library'; tap 'Show a list'; shots 27 27
tap 'More actions'; shots 28 28
tap 'Delete'; shots 29 29
tap 'Undo'; shots 30 30
