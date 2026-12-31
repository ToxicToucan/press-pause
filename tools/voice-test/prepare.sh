#!/usr/bin/env bash
# Gets what the test app is built from, each at an exact version, and makes the Xcode project.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf Vendor
mkdir -p Vendor

# ONNX Runtime, for Kokoro as it was in Listen up to build 113.
version=1.24.3
sum=e4ab3b236c1b803e1e7167fe9a75caa1b82a2fd4ae82abbd130937c07517bcdb
curl -sSfL -o Vendor/onnxruntime.zip \
  "https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/$version/microsoft.ml.onnxruntime.$version.nupkg"
echo "$sum  Vendor/onnxruntime.zip" | shasum -a 256 -c -
unzip -qo Vendor/onnxruntime.zip runtimes/ios/native/onnxruntime.xcframework.zip -d Vendor
unzip -qo Vendor/runtimes/ios/native/onnxruntime.xcframework.zip -d Vendor
cp -R Vendor/onnxruntime.xcframework/ios-arm64/onnxruntime.framework/Headers Vendor/onnxruntime-headers

# The library of Phonon, from the same address as in pods/PhononCore.podspec.
version=$(sed -n "s/^  version = '\(.*\)'/\1/p" ../../pods/PhononCore.podspec)
sum=$(sed -n "s/^    :sha256 => '\(.*\)',/\1/p" ../../pods/PhononCore.podspec)
curl -sSfL -o Vendor/phonon.zip \
  "https://github.com/gradium-ai/xn-ptts/releases/download/v$version/PhononCore.xcframework.zip"
echo "$sum  Vendor/phonon.zip" | shasum -a 256 -c -
unzip -qo Vendor/phonon.zip -d Vendor

# Kokoro through Core ML, without the part that turns words into sounds. That part needs the graphics
# chip, and the test uses the app's own sounds instead.
git init -q Vendor/kokoro-coreml
git -C Vendor/kokoro-coreml fetch -q --depth 1 https://github.com/mattmireles/kokoro-coreml \
  44bb6cd15af3cc07f6139798b86e91ab73949847
git -C Vendor/kokoro-coreml checkout -q FETCH_HEAD
python3 without-misaki.py Vendor/kokoro-coreml

# Pokka, built here from its source.
pokka/build-ios.sh Vendor

node make-lines.mjs
xcodegen generate --quiet
