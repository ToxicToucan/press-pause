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
# Scrolls until the label is on the screen, then taps it.
find_tap() {
  for _ in 1 2 3 4 5 6 7 8; do
    y=$(python3 -m idb.cli.main ui describe-all --udid "$udid" 2>/dev/null | python3 -c '
import json,sys
t=sys.stdin.read(); d=json.loads(t[t.index("["):]); w=sys.argv[1]
m=[e for e in d if w in (e.get("AXLabel") or "")]
print(int(m[-1]["frame"]["y"]+m[-1]["frame"]["height"]/2) if m else 9999)' "$1" || echo 9999)
    if [ "$y" -gt 60 ] && [ "$y" -lt 630 ]; then tap "$1"; return 0; fi
    do_ui swipe --duration 0.5 390 520 390 260
  done
  echo "never saw $1"
}
labels() { python3 -m idb.cli.main ui describe-all --udid "$udid" 2>/dev/null | python3 -c 'import json,sys;t=sys.stdin.read();print([(e.get("AXLabel"),int(e["frame"]["x"]),int(e["frame"]["y"])) for e in json.loads(t[t.index("["):])][:40])' || true; }
type_text() { do_ui text "$1"; }
tap 'More'; tap 'Add a sample game'; sleep 2; shot 11
# Photos from the phone's library, cropped into a cover.
find_tap 'Change the picture'; tap 'Photos for the cover'; sleep 5; shot 12; labels
do_ui tap 80 330; sleep 6; shot 13; labels
tap 'Zoom in'; do_ui swipe --duration 0.5 150 180 200 220; shot 14
tap 'Save'; sleep 2
for _ in 1 2 3; do do_ui swipe --duration 0.2 390 200 390 640; done; shot 15
# Pasting a copied picture, which iOS asks about.
find_tap 'Change the picture'
osascript -e 'set the clipboard to (read (POSIX file "/tmp/photo.png") as «class PNGf»)' || true
xcrun simctl pbsync host "$udid" || true
tap 'Paste for the banner'; sleep 3; shot 16; labels
tap 'Allow Paste'; sleep 4; shot 17
tap 'Save'; sleep 2
# The browser over the app, and back.
find_tap 'Change the picture'; tap 'Search web for a cover'; sleep 8; shot 18
tap 'Done'; tap 'Close'; sleep 2; shot 19; tap 'Cancel'
find_tap 'Find wiki'; sleep 2; shot 20; tap 'Cancel'
# Home: pinned counter up to its reminder.
xcrun simctl terminate "$udid" com.toxictoucan.gamejournal; sleep 2
xcrun simctl launch "$udid" com.toxictoucan.gamejournal; sleep 8; shot 21
find_tap 'Add 1 to Bring gold spiders'; tap 'Add 1 to Bring gold spiders'; tap 'Add 1 to Bring gold spiders'; shot 22
for _ in 1 2; do do_ui swipe --duration 0.2 390 200 390 640; done
tap 'Search your journal'; sleep 1; type_text 'ferryman'; shot 23; tap 'Back'
tap 'Inbox'; sleep 1; tap 'Quick thought'; type_text 'The bell rings twice'; shot 24; tap 'Save'; sleep 1; shot 25; tap 'Back'
tap 'Library'; sleep 1; shot 26; tap 'Show, All games'; sleep 1; shot 27; do_ui tap 420 560; tap 'Close the list'
# The backdrop blends colors, which only iOS can show.
tap 'More'; tap 'Game page'; tap 'Backdrop'; sleep 1; tap 'Back'
tap 'Home'; tap 'Open Lantern Hollow (sample)'; sleep 2; shot 28
xcrun simctl ui "$udid" content_size accessibility-large; sleep 3; shot 29; xcrun simctl ui "$udid" content_size large; sleep 2
find_tap 'Finished: Mill'; shot 30
