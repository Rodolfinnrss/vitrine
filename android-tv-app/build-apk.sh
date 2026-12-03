#!/bin/bash
set -e

echo "=== UniqueTV Android APK Builder ==="
echo ""

# 1. Build React app
echo "[1/3] Building React app..."
cd ../tizen-app
npm install
npm run build
cd ../android-tv-app

# 2. Copy dist to Android assets
echo "[2/3] Copying web app to Android assets..."
mkdir -p app/src/main/assets
rm -rf app/src/main/assets/*
cp -r ../tizen-app/dist/* app/src/main/assets/

# Fix paths: change /assets/ references to relative in index.html
sed -i 's|/assets/|assets/|g' app/src/main/assets/index.html

echo "[3/3] Building APK..."
chmod +x gradlew 2>/dev/null || true
./gradlew assembleDebug --no-daemon

APK_PATH="app/build/outputs/apk/debug/app-debug.apk"
if [ -f "$APK_PATH" ]; then
    echo ""
    echo "✅ APK gerado com sucesso!"
    echo "   Arquivo: android-tv-app/$APK_PATH"
    echo ""
    echo "Para instalar no dispositivo/emulador:"
    echo "   adb install $APK_PATH"
else
    echo "❌ Build falhou."
    exit 1
fi
