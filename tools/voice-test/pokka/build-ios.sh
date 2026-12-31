#!/usr/bin/env bash
# Builds Pokka for the iPhone and the simulator on a Mac: ./build-ios.sh <folder for Pokka.xcframework>
set -euo pipefail
out=$(mkdir -p "$1" && cd "$1" && pwd)
cd "$(dirname "$0")"
export IPHONEOS_DEPLOYMENT_TARGET=18.0 CARGO_TARGET_DIR="$out/pokka-build"
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
cargo build --locked --release --lib --target aarch64-apple-ios --target aarch64-apple-ios-sim

# Phonon's library is written in Rust too, and both bring Rust's own parts under the same names. So
# everything here is made into one piece that shows only its three functions.
names=(pokka_open pokka_say pokka_close)
flags=()
for name in "${names[@]}"; do flags+=("-Wl,-u,_$name" "-Wl,-exported_symbol,_$name"); done
libraries=()
for kind in iphoneos:aarch64-apple-ios:arm64-apple-ios18.0 \
  iphonesimulator:aarch64-apple-ios-sim:arm64-apple-ios18.0-simulator; do
  IFS=: read -r sdk rust apple <<<"$kind"
  folder="$CARGO_TARGET_DIR/$rust/release"
  xcrun --sdk "$sdk" clang -target "$apple" -r -nostdlib "${flags[@]}" \
    "$folder/libpokka_voice.a" -o "$folder/pokka.o"
  mkdir -p "$folder/one"
  rm -f "$folder/one/libpokka.a"
  xcrun --sdk "$sdk" ar -rcs "$folder/one/libpokka.a" "$folder/pokka.o"
  echo "$sdk shows: $(xcrun nm -gU "$folder/pokka.o" | awk '{print $NF}' | tr '\n' ' ')"
  libraries+=(-library "$folder/one/libpokka.a")
done
rm -rf "$out/Pokka.xcframework"
xcodebuild -create-xcframework "${libraries[@]}" -output "$out/Pokka.xcframework"
