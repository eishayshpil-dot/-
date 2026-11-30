#!/usr/bin/env bash
# Builds a signed APK without Gradle (Ubuntu packages: android-sdk-platform-23 aapt apksigner zipalign dalvik-exchange).
# Usage: android/build.sh [https://your-site.vercel.app]
#   With a URL: the app always opens that site. Without: the app asks for the address on first launch.
# Signing key: $PETACH_KEYSTORE (default ~/petach-release.jks), password in $PETACH_KS_PASS. Created if missing.
# KEEP THE KEYSTORE: future updates must be signed with the same key. Never commit it.
set -euo pipefail
cd "$(dirname "$0")"
URL="${1:-}"
VERSION=$(grep -oP 'versionName="\K[^"]+' AndroidManifest.xml)
SDK=/usr/lib/android-sdk/platforms/android-23/android.jar
KS="${PETACH_KEYSTORE:-$HOME/petach-release.jks}"
OUT=build
rm -rf "$OUT" && mkdir -p "$OUT/gen/il/petach/app" "$OUT/obj"

cat > "$OUT/gen/il/petach/app/Config.java" <<JAVA
package il.petach.app;
final class Config {
    static final String APP_URL = "${URL%/}";
    static final String VERSION = "$VERSION";
}
JAVA

javac -nowarn -Xlint:-options --release 8 -encoding UTF-8 -classpath "$SDK" -d "$OUT/obj" src/il/petach/app/*.java "$OUT/gen/il/petach/app/Config.java"
dalvik-exchange --dex --output="$OUT/classes.dex" "$OUT/obj"
aapt package -f -M AndroidManifest.xml -S res -I "$SDK" -F "$OUT/unsigned.apk"
(cd "$OUT" && aapt add unsigned.apk classes.dex >/dev/null)
zipalign -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

if [ ! -f "$KS" ]; then
  : "${PETACH_KS_PASS:?set PETACH_KS_PASS to create a new keystore}"
  keytool -genkeypair -keystore "$KS" -alias petach -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$PETACH_KS_PASS" -keypass "$PETACH_KS_PASS" -dname "CN=Petach, O=Petach, C=IL" >/dev/null 2>&1
  echo "created keystore $KS"
fi
apksigner sign --ks "$KS" --ks-key-alias petach --ks-pass env:PETACH_KS_PASS --key-pass env:PETACH_KS_PASS \
  --out "$OUT/petach-$VERSION.apk" "$OUT/aligned.apk"
apksigner verify "$OUT/petach-$VERSION.apk" && echo "built $OUT/petach-$VERSION.apk"
