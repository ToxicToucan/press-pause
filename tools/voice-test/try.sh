#!/usr/bin/env bash
# Runs every voice for a moment on a simulator and prints the results. The times mean nothing there.
set -euo pipefail
app=$1
id=com.toxictoucan.voicetest
udid=$(xcrun simctl list devices available -j |
  jq -r '([.devices[][] | select(.name == "iPhone Duo")] + [.devices[][] | select(.name | startswith("iPhone"))])[0].udid')
xcrun simctl bootstatus "$udid" -b >/dev/null
xcrun simctl install "$udid" "$app"
results="$(xcrun simctl get_app_container "$udid" "$id" data)/Documents/results.txt"
failed=0
# Give names to try only those, such as `VOICES="phonon qwen"`.
all="pokkaBritishMan pokkaBritishWoman pokkaAmericanMan pokkaAmericanWoman"
all+=" pocket pocketNeural phonon phononNeural kokoro kokoroCoreML qwen"
for voice in ${VOICES:-$all}; do
  xcrun simctl terminate "$udid" "$id" 2>/dev/null || true
  rm -f "$results"
  xcrun simctl launch "$udid" "$id" -voices "$voice" -minutes 0.3 >/dev/null
  limit=$([[ "$voice" = qwen || "$voice" = pocket* ]] && echo 1200 || echo 480)
  for ((waited = 0; waited < limit; waited += 5)); do
    grep -q 'ALL DONE' "$results" 2>/dev/null && break
    sleep 5
  done
  echo "::group::$voice after $waited seconds"
  cat "$results" 2>/dev/null || echo "Nothing was written."
  echo '::endgroup::'
  if ! grep -q 'ALL DONE' "$results" 2>/dev/null || grep -qE 'PROBLEM|STOPPED' "$results"; then
    echo "::warning title=Voice::$voice did not finish"
    failed=1
  fi
  for display in "" 1 2; do
    xcrun simctl io "$udid" screenshot ${display:+--display=$display} "screen-$voice$display.png" >/dev/null 2>&1 || true
  done
done
mkdir -p recordings
cp "$(dirname "$results")"/*.m4a recordings/ || true
exit $failed
