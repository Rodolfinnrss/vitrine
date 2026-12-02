#!/usr/bin/env bash
# Compila o APK de release com Gradle.
#
# Requisitos: JDK 17+ e Android SDK (o Gradle baixa o que faltar).
# Uso: ./build.sh            -> dist/CineLivre.apk
# Variáveis opcionais: ANDROID_HOME, KEYSTORE, KEYSTORE_PASS
set -euo pipefail
cd "$(dirname "$0")"

export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/android-sdk}}"
export KEYSTORE="${KEYSTORE:-$HOME/.android/cinelivre.jks}"
export KEYSTORE_PASS="${KEYSTORE_PASS:-cinelivre}"

if [ ! -f "$KEYSTORE" ]; then
  mkdir -p "$(dirname "$KEYSTORE")"
  keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KEYSTORE_PASS" -keypass "$KEYSTORE_PASS" \
    -alias cinelivre -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Cine Livre" >/dev/null 2>&1
  echo "Chave nova criada em $KEYSTORE (guarde-a: só APKs assinados com ela instalam por cima)"
fi

./gradlew --no-daemon -q assembleRelease
mkdir -p dist
cp build/outputs/apk/release/cine-livre-release.apk dist/CineLivre.apk
echo "Pronto: $(pwd)/dist/CineLivre.apk ($(du -h dist/CineLivre.apk | cut -f1))"
