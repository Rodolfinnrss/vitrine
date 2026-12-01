#!/usr/bin/env bash
# Compila o Stockfish (código-fonte em $1) com o Android NDK para cada ABI e
# copia os executáveis para app/src/main/jniLibs/<abi>/libstockfish*.so
# (o Android só permite executar binários que vieram dentro do APK como "biblioteca").
# Também copia a rede NNUE (nn-*.nnue) para app/src/main/assets.
# Uso: engine/build_stockfish.sh /caminho/stockfish/src
set -euo pipefail
SRC="${1:?informe o diretório src do Stockfish}"
NDK="${ANDROID_NDK_HOME:-${ANDROID_HOME:-/opt/android-sdk}/ndk/27.3.13750724}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$HERE/app/src/main/jniLibs"
export PATH="$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin:$PATH"
JOBS="$(nproc)"
FLAGS="EXTRACXXFLAGS=-DNNUE_EMBEDDING_OFF"

build() { # <arch> <abi> <nome-saida> [CXX=...]
  local arch="$1" abi="$2" name="$3"; shift 3
  echo ">> $arch -> $abi/$name"
  make -C "$SRC" clean >/dev/null
  make -C "$SRC" -j"$JOBS" build ARCH="$arch" COMP=ndk "$FLAGS" "$@" >/dev/null
  llvm-strip "$SRC/stockfish"
  mkdir -p "$OUT/$abi"
  cp "$SRC/stockfish" "$OUT/$abi/$name"
}

build armv8-dotprod arm64-v8a libstockfish_dotprod.so
build armv8         arm64-v8a libstockfish.so
build armv7-neon    armeabi-v7a libstockfish.so CXX=armv7a-linux-androideabi21-clang++
build x86-64-sse41-popcnt x86_64 libstockfish.so CXX=x86_64-linux-android21-clang++
make -C "$SRC" clean >/dev/null

# Rede neural (NNUE) vai como asset; o app a copia para filesDir na 1a execução.
mkdir -p "$HERE/app/src/main/assets"
cp "$SRC"/nn-*.nnue "$HERE/app/src/main/assets/"
ls -la "$OUT"/*/ "$HERE/app/src/main/assets"
