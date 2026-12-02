#!/usr/bin/env bash
# Compila o APK sem Gradle, direto com as ferramentas do Android SDK.
#
# Requisitos: JDK 17+, Android SDK com "platforms;android-34" e "build-tools;36.1.0"
#   sdkmanager "platforms;android-34" "build-tools;36.1.0"
#
# Uso: ./build.sh            -> dist/CineLivre.apk
# Variáveis opcionais: ANDROID_HOME, KEYSTORE, KEYSTORE_PASS, VERSION_CODE, VERSION_NAME
set -euo pipefail
cd "$(dirname "$0")"

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/android-sdk}}"
BT="$SDK/build-tools/${BUILD_TOOLS:-36.1.0}"
JAR="$SDK/platforms/android-34/android.jar"
VERSION_CODE="${VERSION_CODE:-1}"
VERSION_NAME="${VERSION_NAME:-1.0}"
KEYSTORE="${KEYSTORE:-$HOME/.android/cinelivre.jks}"
KEYSTORE_PASS="${KEYSTORE_PASS:-cinelivre}"

for f in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$JAR"; do
  [ -e "$f" ] || { echo "Não encontrado: $f (defina ANDROID_HOME)" >&2; exit 1; }
done

OUT=build
rm -rf "$OUT"
mkdir -p "$OUT/classes" "$OUT/gen" dist

echo "1/6 recursos"
"$BT/aapt2" compile --dir res -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/base.apk" -I "$JAR" \
  --manifest AndroidManifest.xml -A assets \
  --min-sdk-version 21 --target-sdk-version 34 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  --java "$OUT/gen" "$OUT/res.zip"

echo "2/6 java"
javac -nowarn -Xlint:-options -encoding UTF-8 -source 8 -target 8 -bootclasspath "$JAR" \
  -d "$OUT/classes" $(find src "$OUT/gen" -name '*.java')

echo "3/6 dex"
"$BT/d8" --release --min-api 21 --lib "$JAR" --output "$OUT" $(find "$OUT/classes" -name '*.class')

echo "4/6 empacotando"
cp "$OUT/base.apk" "$OUT/unaligned.apk"
(cd "$OUT" && zip -q unaligned.apk classes.dex)
"$BT/zipalign" -f -p 4 "$OUT/unaligned.apk" "$OUT/aligned.apk"

echo "5/6 assinando"
if [ ! -f "$KEYSTORE" ]; then
  mkdir -p "$(dirname "$KEYSTORE")"
  keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KEYSTORE_PASS" -keypass "$KEYSTORE_PASS" \
    -alias cinelivre -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Cine Livre" >/dev/null 2>&1
  echo "   chave nova criada em $KEYSTORE (guarde-a para assinar atualizações)"
fi
"$BT/apksigner" sign --v4-signing-enabled false --ks "$KEYSTORE" --ks-pass "pass:$KEYSTORE_PASS" --ks-key-alias cinelivre \
  --out dist/CineLivre.apk "$OUT/aligned.apk"

echo "6/6 verificando"
"$BT/apksigner" verify dist/CineLivre.apk
echo "Pronto: $(pwd)/dist/CineLivre.apk ($(du -h dist/CineLivre.apk | cut -f1))"
