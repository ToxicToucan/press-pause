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
tap '+ Discovery'; do_ui text 'Weird door near waterfall'; shots 11 11
tap 'Save'; shots 12 12
tap '+ Note'; do_ui text 'The ferryman only talks at night'; tap 'Save'; shots 13 13
tap 'Resolved: Weird'; shots 14 14
tap 'Undo'
tap 'stopping'; do_ui text 'Near the falls'; shots 15 15
tap 'Save'; tap 'Where was I'; shots 16 16
do_ui swipe --duration 0.3 60 400 360 400; shots 17 17
do_ui swipe --duration 0.3 60 400 360 400; shots 18 18
do_ui swipe --duration 0.3 330 500 40 500; shots 19 19
tap 'Backup and restore'; tap 'Save backup file'; sleep 4; shots 20 20
do_ui swipe --duration 0.3 60 200 360 200; shots 21 21
