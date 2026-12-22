#!/usr/bin/env bash
set -uo pipefail
app=$(find app -name '*.app' -type d | head -1)
[ -n "$app" ] || { mv app PressPause.app; app=PressPause.app; }
chmod +x "$app/$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$app/Info.plist")"
out=simulator-screens; mkdir -p "$out"; bundle=com.toxictoucan.gamejournal
( brew install facebook/fb/idb-companion && python3 -m pip install --break-system-packages fb-idb ) >/tmp/idb.log 2>&1 & idb=$!
udid=$(xcrun simctl list devices available -j | jq -r '[.devices[][] | select(.name == "iPhone Duo")][-1].udid')
xcrun simctl bootstatus "$udid" -b >/dev/null
xcrun simctl ui "$udid" appearance dark
xcrun simctl install "$udid" "$app"
data=$(xcrun simctl get_app_container "$udid" $bundle data)
mkdir -p "$data/Documents/SQLite"; base64 -d -i scripts/seed.b64 | gunzip > "$data/Documents/SQLite/journal.db"
sips -Z 1600 assets/images/icon.png --out /tmp/photo.png >/dev/null; xcrun simctl addmedia "$udid" /tmp/photo.png || true
xcrun simctl launch "$udid" $bundle
wait $idb || tail -5 /tmp/idb.log
end=$((SECONDS + 420))
idb() { perl -e 'alarm 45; exec @ARGV' python3 -m idb.cli.main ui "$@" --udid "$udid"; }
do_ui() { idb "$@" 2>&1 | tail -2; sleep "${pause:-1.5}"; }
find_label() { idb describe-all 2>/dev/null | python3 -c '
import json,sys
t=sys.stdin.read(); d=json.loads(t[t.index("["):]) if "[" in t else []; w=sys.argv[1]
n=lambda e:e.get("AXLabel") or ""
m=[e for e in d if n(e)==w] or [e for e in d if n(e).startswith(w)] or [e for e in d if w in n(e)]
if not m: sys.exit(1)
f=m[-1]["frame"]; print(int(f["x"]+f["width"]/2), int(f["y"]+f["height"]/2))' "$1"; }
tap() { local at; at=$(find_label "$1") || { echo "MISSING $1"; return 1; }; echo "tap $1 at $at"; do_ui tap $at; }
# Scrolls down until the label is on the screen, then taps it.
reach() {
  for _ in 1 2 3 4 5 6 7 8 9; do
    [ $SECONDS -gt $end ] && break
    if at=$(find_label "$1"); then y=${at#* }; if [ "$y" -gt 60 ] && [ "$y" -lt 640 ]; then tap "$1"; return; fi; fi
    do_ui swipe --duration 0.3 365 520 365 230
  done
  echo "MISSING after scrolling: $1"; return 1
}
shot() { [ $SECONDS -gt $end ] && { echo "out of time before $1"; exit 0; }; xcrun simctl io "$udid" screenshot --display=1 "$out/$1.png" >/dev/null 2>&1; echo "shot $1 at $SECONDS"; }
labels() { idb describe-all 2>/dev/null | python3 -c 'import json,sys;t=sys.stdin.read();print([(e.get("AXLabel"),int(e["frame"]["x"]),int(e["frame"]["y"])) for e in json.loads(t[t.index("["):])][:40])' || true; }
link() { xcrun simctl openurl "$udid" "gamejournal://$1"; sleep 2.5; }
sleep 3; shot 10
tap 'Open Lantern Hollow (sample)' || { labels; tap 'Lantern Hollow (sample)'; }
sleep 1; shot 11
link game/id-1/picture; shot 12; tap 'Open' && { sleep 2; shot 12b; }
find_label 'Photos for the cover' >/dev/null || { labels; echo 'links failed, tapping instead'; reach 'Change the picture'; }
# A photo, cropped into the cover.
tap 'Photos for the cover'; sleep 4; shot 13; labels
for spot in '80 330' '200 450' '300 260'; do find_label 'Zoom in' >/dev/null && break; do_ui tap $spot; sleep 4; done
shot 14; tap 'Zoom in'; do_ui swipe --duration 0.5 150 180 200 220; shot 15; tap 'Save'; sleep 2; shot 16
# A copied picture, which iOS asks about.
link game/id-1/picture
xcrun simctl pbcopy "$udid" </dev/null; osascript -e 'set the clipboard to (read (POSIX file "/tmp/photo.png") as «class PNGf»)'; xcrun simctl pbsync host "$udid"
tap 'Paste for the banner'; sleep 2; shot 17; tap 'Allow Paste' && sleep 3; shot 18; tap 'Save'; sleep 2; shot 19
# The browser over the app.
link game/id-1/picture; tap 'Search web for a cover'; sleep 6; shot 20; tap 'Done' || tap 'Close' || labels; shot 21
# Home, its reminder, Search and Inbox.
link ''; sleep 1; reach 'Add 1 to Bring gold spiders'; tap 'Add 1 to Bring gold spiders'; tap 'Add 1 to Bring gold spiders'; shot 22
link search; do_ui text ferryman; shot 23
link library; sleep 1; shot 24; tap 'Show, ' ; shot 25; tap 'Close the list'
link game-page; tap 'Backdrop'; sleep 1; shot 26; link game/id-1; sleep 1; shot 27
link 'sections?game=id-1'; tap 'Characters'; shot 28
link inbox; tap 'Quick thought'; do_ui text 'The bell rings twice'; shot 29
xcrun simctl ui "$udid" content_size accessibility-large; link game/id-1; sleep 2; shot 30
