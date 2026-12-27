#!/usr/bin/env bash
# Builds the second package of the Android app: the map of all Minnesota, only files and no program.
#
#   ./build_map.sh <folder that holds data/state.json, data/tiles and data/land> <output.apk>
#
# Needs the same tools, settings (VERSION_CODE, VERSION_NAME, ANDROID_HOME, KEY_DIR) and signing key as build.sh: the app reads
# this package only when both carry the same signature.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[ $# -eq 2 ] && [ -f "$1/data/state.json" ] || { sed -n '2,8p' "$here/build_map.sh" | sed 's/^# \{0,1\}//' >&2; exit 2; }
web="$(cd "$1" && pwd)"; mkdir -p "$(dirname "$2")"; out="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
sdk="${ANDROID_HOME:-$here/../android-sdk}"; tools="$sdk/build-tools/37.0.0"; platform="$sdk/platforms/android-37.2/android.jar"; keys="${KEY_DIR:-$here/keys}"
[ -f "$keys/release.p12" ] || { echo "error: $keys has no release.p12, the key of the app itself" >&2; exit 2; }
for l in C.UTF-8 C.utf8 en_US.UTF-8; do locale -a 2>/dev/null | grep -qix "${l/UTF-8/utf8}\|$l" && { export LC_ALL="$l"; break; }; done
work="$(mktemp -d "${TMPDIR:-/tmp}/mvnwr-map.XXXXXX")"; trap 'rm -rf "$work"' EXIT
quiet() { grep -v -E '^Picked up _?JAVA' >&2 || true; }
"$tools/aapt2" compile --dir "$here/map/res" -o "$work/res.zip"
"$tools/aapt2" link -o "$work/base.apk" -I "$platform" --manifest "$here/map/AndroidManifest.xml" --min-sdk-version 26 --target-sdk-version 37 \
  --version-code "${VERSION_CODE:-1}" --version-name "${VERSION_NAME:-1.0}" "$work/res.zip"
java "$here/tools/Pack.java" "$work/base.apk" - "$web" "$work/unaligned.apk" 2> >(quiet)
"$tools/zipalign" -f -P 16 4 "$work/unaligned.apk" "$work/aligned.apk"
"$tools/apksigner" sign --ks "$keys/release.p12" --ks-type PKCS12 --ks-key-alias release --ks-pass "file:$keys/password" --min-sdk-version 26 \
  --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --v4-signing-enabled false --out "$out" "$work/aligned.apk" 2> >(quiet)
"$tools/zipalign" -c -P 16 4 "$out" && echo "   alignment is right"
"$tools/apksigner" verify --min-sdk-version 26 --print-certs "$out" 2> >(quiet) | grep -E 'certificate SHA-256' | sed 's/^/   /'
"$tools/aapt2" dump badging "$out" | grep -E "^(package|uses-permission|application-label:|launchable)" | sed 's/^/   /'
echo "$(du -h "$out" | cut -f1)  $out"
