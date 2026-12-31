#!/bin/bash
# Checks a built iPhone app before it goes anywhere: bash scripts/check-app.sh "Press Pause.app"
set -e
inside=$1
# A standalone app has to carry its own code, or it can't start offline.
test -s "$inside/main.jsbundle"
read_plist() { /usr/libexec/PlistBuddy -c "Print :$1" "$inside/Info.plist"; }
# Without its reason, iOS closes the app the moment it asks for one of these.
for reason in Microphone SpeechRecognition Camera PhotoLibrary PhotoLibraryAdd FaceID; do
  read_plist "NS${reason}UsageDescription"
done
read_plist UIBackgroundModes | grep -q audio
# The Island timer and the widget. iOS refuses an app whose extension has another version.
widgets="$inside/PlugIns/GlanceWidgets.appex"
test -s "$widgets/GlanceWidgets"
test -s "$widgets/GlanceWidgets-DepartureMono-Regular.otf"
test -s "$widgets/GlanceWidgets-fusion-pixel-12px-proportional-ja.ttf"
read_plist NSSupportsLiveActivities | grep -q true
# Press Pause in the share sheet of other apps.
share="$inside/PlugIns/ShareSheet.appex"
test -s "$share/ShareSheet"
for key in CFBundleShortVersionString CFBundleVersion; do
  for extension in "$widgets" "$share"; do
    test "$(/usr/libexec/PlistBuddy -c "Print :$key" "$extension/Info.plist")" = "$(read_plist $key)"
  done
done
# The voices of Pokka come as a framework, and the app doesn't even open without it.
test -s "$inside/Frameworks/Pokka.framework/Pokka"
