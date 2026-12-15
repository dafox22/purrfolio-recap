#!/bin/sh
# Signs the release APK with our own key and writes it next to the build as purrfolio-recap.apk.
# The key and its password live outside the repo (default: ~/purrfolio-keys). Never copy them here.
# The same key signs every version: without it no update can ever be published.
#
# Run from `mobile` after `(cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64)`.
set -e

KEYS="${RECAP_KEYS:-$HOME/purrfolio-keys}"
SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
TOOLS="$SDK/build-tools/$(ls "$SDK/build-tools" | sort -V | tail -1)"
IN="android/app/build/outputs/apk/release/app-release.apk"
OUT="android/app/build/outputs/apk/release/purrfolio-recap.apk"

[ -f "$KEYS/recap-release.keystore" ] || { echo "No key in $KEYS"; exit 1; }
[ -f "$IN" ] || { echo "No release APK, build it first"; exit 1; }

"$TOOLS/zipalign" -f -p 4 "$IN" "$OUT"
"$TOOLS/apksigner" sign --ks "$KEYS/recap-release.keystore" --ks-key-alias recap \
  --ks-pass "file:$KEYS/recap-release.password.txt" "$OUT"
rm -f "$OUT.idsig"
"$TOOLS/apksigner" verify --print-certs "$OUT" | grep -E "certificate DN|SHA-256"
