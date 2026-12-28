#!/usr/bin/env bash
# Builds the Android app from a finished web folder, without Gradle.
#
#   ./build.sh <web folder with index.html> <output.apk>
#
# Needs a JDK (17 or newer; tested with 21) and the Android SDK packages "platforms;android-37.2" and "build-tools;37.0.0".
# Settings from the environment, all optional:
#   ANDROID_HOME   Android SDK folder            (default: ../android-sdk next to this folder)
#   VERSION_CODE   whole number, must grow with every version you hand out, or phones refuse the update   (default: 1)
#   VERSION_NAME   version as people see it                                                             (default: 1.0)
#   KEY_DIR        folder with the signing key (release.p12) and its password (password)   (default: keys/ next to this script)
#   NEW_KEY        1 makes a new signing key when there is none; phones do not take the result as an update of an earlier version
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[ $# -eq 2 ] || { sed -n '2,13p' "$here/build.sh" | sed 's/^# \{0,1\}//' >&2; exit 2; }
[ -f "$1/index.html" ] || { echo "error: $1 has no index.html" >&2; exit 2; }
web="$(cd "$1" && pwd)"
mkdir -p "$(dirname "$2")"
out="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"

sdk="${ANDROID_HOME:-$here/../android-sdk}"
tools="$sdk/build-tools/37.0.0"
platform="$sdk/platforms/android-37.2/android.jar"
min=26
target=37
version_code="${VERSION_CODE:-1}"
version_name="${VERSION_NAME:-1.0}"
keys="${KEY_DIR:-$here/keys}"
for f in "$tools/aapt2" "$tools/d8" "$tools/zipalign" "$tools/apksigner" "$platform"; do
  [ -e "$f" ] || { echo "error: missing $f (set ANDROID_HOME, or install it with sdkmanager)" >&2; exit 2; }
done

# Java reads file names by the language setting; without a UTF-8 one, names with letters such as "ü" would come out garbled.
for l in $(locale -a 2>/dev/null || true) C.UTF-8; do
  case "$l" in C.utf8 | C.UTF-8 | en_US.utf8 | en_US.UTF-8) export LC_ALL="$l"; break ;; esac
done

work="$(mktemp -d "${TMPDIR:-/tmp}/mvnwr-apk.XXXXXX")"
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/gen" "$work/classes" "$work/dex"
quiet() { grep -v -E '^Picked up _?JAVA' >&2 || true; } # Java repeats its environment settings on every start

echo "1. resources and manifest"
"$tools/aapt2" compile --dir "$here/res" -o "$work/res.zip"
"$tools/aapt2" link -o "$work/base.apk" -I "$platform" --manifest "$here/AndroidManifest.xml" --java "$work/gen" \
  --min-sdk-version "$min" --target-sdk-version "$target" --version-code "$version_code" --version-name "$version_name" \
  "$work/res.zip"

echo "2. program"
find "$here/src" "$work/gen" -name '*.java' > "$work/sources"
javac -nowarn -Xlint:-options -Xlint:deprecation -Werror -encoding UTF-8 -source 8 -target 8 \
  -bootclasspath "$platform:$tools/core-lambda-stubs.jar" \
  -d "$work/classes" "@$work/sources" 2> >(quiet)
( cd "$work/classes" && find . -name '*.class' > "$work/classlist" && "$tools/d8" --release --min-api "$min" --lib "$platform" \
  --output "$work/dex" "@$work/classlist" ) 2> >(quiet)

echo "3. web app"
java "$here/tools/Pack.java" "$work/base.apk" "$work/dex/classes.dex" "$web" "$work/unaligned.apk" 2> >(quiet)
"$tools/zipalign" -f -P 16 4 "$work/unaligned.apk" "$work/aligned.apk"

echo "4. signature"
if [ ! -f "$keys/release.p12" ]; then
  # Whoever has this key can publish updates that phones accept in place of this app. Keep a copy in a safe place, outside
  # the repository: without it, no later version can be installed over this one.
  [ "${NEW_KEY:-}" = 1 ] || { echo "error: $keys has no release.p12. Put the signing key of the earlier versions there, or phones will refuse
       this version as an update. For an app that is not an update, NEW_KEY=1 makes a new key." >&2; exit 2; }
  ( umask 077; mkdir -p "$keys"; head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n' > "$keys/password"
    printf '*\n' > "$keys/.gitignore" )
  keytool -genkeypair -keystore "$keys/release.p12" -storetype PKCS12 -storepass:file "$keys/password" -alias release \
    -keyalg RSA -keysize 4096 -sigalg SHA256withRSA -validity 14600 -dname "CN=MN Valley 3D (unofficial app)" 2> >(quiet)
  chmod 600 "$keys/release.p12"
  echo "   made a new signing key in $keys"
fi
"$tools/apksigner" sign --ks "$keys/release.p12" --ks-type PKCS12 --ks-key-alias release --ks-pass "file:$keys/password" \
  --min-sdk-version "$min" --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true \
  --v4-signing-enabled false --out "$out" "$work/aligned.apk" 2> >(quiet)

echo "5. checks"
"$tools/zipalign" -c -P 16 4 "$out" && echo "   alignment is right"
"$tools/apksigner" verify --min-sdk-version "$min" --verbose --print-certs "$out" 2> >(quiet) | grep -E 'v[123]? ?scheme|Number of signers|certificate (DN|SHA-256)|^Verif' | sed 's/^/   /'
"$tools/aapt2" dump badging "$out" | grep -E "^(package|minSdkVersion|targetSdkVersion|uses-permission|application-label:|launchable)" | sed 's/^/   /'
# only OnlineMaps.java may use the network, and the page is kept away from it; looked up in the finished program
others=$("$tools/dexdump" -d "$out" | awk '/Class descriptor/ { class = $4 } /invoke-|new-instance/ && /Ljava\/net\/|Ljavax\/net\/|Ljava\/nio\/channels\/[DS]|Landroid\/net\/http\/|DownloadManager|MediaPlayer/ && class !~ /map3d\/OnlineMaps/ { print class }' | sort -u)
if [ -n "$others" ]; then echo "error: only OnlineMaps.java may use the network, but these do too: $others" >&2; exit 1; fi
grep -q 'setBlockNetworkLoads(true)' "$here/src/org/mvnwr/map3d/MainActivity.java" || { echo "error: the page is not kept away from the network" >&2; exit 1; }
echo "$(du -h "$out" | cut -f1)  $out"
