#!/bin/bash
set -e
cd "$(dirname "$0")"

echo "[1/3] Build do app React..."
(cd ../tizen-app && npm ci && npm run build)

echo "[2/3] Copiando o app web para os assets do Android..."
rm -rf app/src/main/assets
mkdir -p app/src/main/assets
cp -r ../tizen-app/dist/* app/src/main/assets/
sed -i '/\$WEBAPIS/d' app/src/main/assets/index.html

echo "[3/3] Gerando o APK..."
./gradlew assembleDebug --no-daemon

echo "APK: android-tv-app/app/build/outputs/apk/debug/app-debug.apk"
