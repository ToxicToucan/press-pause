#!/usr/bin/env bash
# Builds Pokka for the iPhone and the simulator on a Mac: ./build-ios.sh <folder for Pokka.xcframework>
#
# It becomes a framework of its own, beside the app's code and not inside it. Phonon is written in Rust too,
# and one piece of code can't hold the ways of so many languages to handle errors.
set -euo pipefail
out=$(mkdir -p "$1" && cd "$1" && pwd)
cd "$(dirname "$0")"
export IPHONEOS_DEPLOYMENT_TARGET=16.4 CARGO_TARGET_DIR="$out/pokka-build"
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
cargo build --locked --release --lib --target aarch64-apple-ios --target aarch64-apple-ios-sim

frameworks=()
for kind in iPhoneOS:aarch64-apple-ios iPhoneSimulator:aarch64-apple-ios-sim; do
  IFS=: read -r platform target <<<"$kind"
  folder="$out/$target/Pokka.framework"
  rm -rf "$folder" && mkdir -p "$folder"
  cp "$CARGO_TARGET_DIR/$target/release/libpokka_voice.dylib" "$folder/Pokka"
  install_name_tool -id @rpath/Pokka.framework/Pokka "$folder/Pokka"
  cat > "$folder/Info.plist" <<XML
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleExecutable</key><string>Pokka</string>
  <key>CFBundleIdentifier</key><string>com.toxictoucan.presspause.pokka</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>Pokka</string>
  <key>CFBundlePackageType</key><string>FMWK</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>CFBundleSupportedPlatforms</key><array><string>$platform</string></array>
  <key>MinimumOSVersion</key><string>$IPHONEOS_DEPLOYMENT_TARGET</string>
</dict></plist>
XML
  codesign --force --sign - "$folder"
  for name in pokka_open pokka_say pokka_close; do
    xcrun nm -gU "$folder/Pokka" | grep -q " _$name$"
  done
  echo "$platform: $(du -h "$folder/Pokka" | cut -f1)"
  otool -L "$folder/Pokka"
  frameworks+=(-framework "$folder")
done
rm -rf "$out/Pokka.xcframework"
xcodebuild -create-xcframework "${frameworks[@]}" -output "$out/Pokka.xcframework"
