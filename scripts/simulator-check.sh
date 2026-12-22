#!/usr/bin/env bash
# Starts a built app twice on an iPhone and an iPhone Duo simulator, checks that
# it stays open and saves a screenshot each time. There is no development server,
# so this also shows that the app carries its own code.
set -euo pipefail

app=$1
bundle_id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")
mkdir -p simulator-screens

# iPhone Duo has two screens, and simctl wants to be told which one to capture.
capture() {
  local udid=$1 file=$2 output display
  if output=$(xcrun simctl io "$udid" screenshot "$file.png" 2>&1); then return; fi
  local displays
  displays=$(grep -oE -- '--display=[0-9]+' <<<"$output" | sort -u) || {
    echo "$output"
    return 1
  }
  for display in $displays; do
    xcrun simctl io "$udid" screenshot "$display" "$file-screen${display#--display=}.png"
  done
}

check() {
  local name=$1 udid
  udid=$(xcrun simctl list devices available -j |
    jq -r --arg name "$name" '[.devices[][] | select(.name == $name)][-1].udid // empty')
  if [ -z "$udid" ]; then
    echo "::warning title=Simulator::No $name simulator here. Available: $(xcrun simctl list devices available | grep -E 'iPhone' | sed 's/ (.*//' | sort -u | tr '\n' ',')"
    return
  fi
  xcrun simctl bootstatus "$udid" -b >/dev/null
  xcrun simctl install "$udid" "$app"
  for run in first second; do
    local pid
    pid=$(xcrun simctl launch "$udid" "$bundle_id" | awk '{print $NF}')
    sleep 12
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "::error title=Simulator::The app closed by itself on $name, $run start"
      exit 1
    fi
    capture "$udid" "simulator-screens/${name// /-}-$run"
    xcrun simctl terminate "$udid" "$bundle_id"
  done
  echo "::notice title=Simulator::$name opened the app twice and it stayed open"
  xcrun simctl shutdown "$udid"
}

check "${IPHONE:-iPhone 17}"
check "iPhone Duo"
