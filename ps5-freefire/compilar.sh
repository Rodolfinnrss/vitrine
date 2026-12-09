#!/usr/bin/env bash
# No seu PC (Ubuntu 24.04 ou WSL2): baixa o Hydroid, põe o teclado e o mouse, compila o motor
# do PS5 e monta o app "Free Fire (Hydroid)".
#
#   bash compilar.sh                       (só o app: depois ponha o jogo na pasta game)
#   bash compilar.sh FreeFire.xapk         (já com o jogo dentro)
#
# As dependências do PS5 são as do BUILD.md do Hydroid (PS5_Vulkan com o payload SDK, o SDK
# ps5-opengl, o NDK r27c, o FFmpeg do PS5, dynarmic e astc-encoder). O script confere cada
# uma nos lugares de sempre (~/ps5/...) ou nas variáveis do BUILD.md, e diz o que falta.
# Resultado: dist/PPSA26390 (eboot.bin assinado, o .elf do motor fica em build-title/eboot.elf).
set -euo pipefail

aqui=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
jogo=${1:-}
hydroid=${HYDROID_DIR:-$HOME/ps5/hydroid-freefire}
revisao=b43e11d01cee7102dbc76612da115a04f78fd21b # a versão em que o patch foi feito e testado

# ---- 1. o que precisa estar instalado --------------------------------------------------------
vk=${PS5_VULKAN:-$HOME/ps5/PS5_Vulkan}
faltam=()
falta() { faltam+=("$1"); }
for c in git python3 clang-18 lld-18 llvm-nm-18 cmake ninja curl; do
    command -v "$c" >/dev/null || falta "$c (sudo apt install clang-18 lld-18 llvm-18 cmake ninja-build python3 git curl)"
done
python3 -c "import PIL, etcpak" 2>/dev/null || falta "Pillow e etcpak (pip install pillow etcpak)"
[[ -x $vk/build/host/ps5-native-tool ]] || falta "PS5_Vulkan compilado em $vk (github.com/mihawk-99/PS5_Vulkan, como o README dele diz; ou PS5_VULKAN=...)"
[[ -d ${PS5_PAYLOAD_SDK:-$vk/.deps/native/ps5-payload-sdk}/target ]] || falta "o payload SDK do PS5_Vulkan (tools/setup-native-dependencies.sh dentro dele)"
# o ps5-opengl: a 1.0.0 do BUILD.md, ou a 1.0.2 (a única release publicada hoje; foi com ela que
# este motor foi compilado e testado em 09/12/2026)
if [[ -z ${PS5_OPENGL_PREFIX:-} ]]; then
    for v in 1.0.0 1.0.2; do
        d=$HOME/ps5/ps5-opengl-sdk/ps5-opengl-sdk-$v/sdk
        [[ -d $d/include ]] && { export PS5_OPENGL_PREFIX=$d; break; }
    done
fi
[[ -d ${PS5_OPENGL_PREFIX:-/nada}/include ]] || falta "o SDK ps5-opengl (github.com/darkxex/ps5-opengl/releases/download/v1.0.2/ps5-opengl-sdk-1.0.2.tar.gz, extraído em ~/ps5/ps5-opengl-sdk; ou PS5_OPENGL_PREFIX=.../sdk)"
# o ANGLE (GLES sobre Vulkan): o Free Fire só roda com ele (renderer=3 no settings.txt)
[[ -f ${ANGLE_LIB:-$HOME/ps5/angle/out/ps5/libangle_ps5.a} ]] || falta "o ANGLE do PS5 (~/ps5/angle com gclient sync, gn gen out/ps5ref, depois python3 third_party/build-angle-ps5.py no Hydroid; veja o README)"
[[ -x ${ANDROID_NDK:-$HOME/ps5/ps5droid/android-ndk-r27c}/toolchains/llvm/prebuilt/linux-x86_64/bin/clang ]] || falta "o Android NDK r27c (developer.android.com/ndk; ou ANDROID_NDK=...)"
[[ -f ${FFMPEG_PREFIX:-$HOME/ps5/vlc-ps5/prefix-ps5}/lib/libavcodec.a ]] || falta "o FFmpeg compilado para o PS5 como bibliotecas estáticas (FFMPEG_PREFIX=... com lib/ e include/)"
[[ -f ${DYNARMIC_SRC:-$HOME/ps5/ps5droid/third_party/dynarmic}/CMakeLists.txt ]] || falta "o código do dynarmic (git clone https://github.com/lioncash/dynarmic; ou DYNARMIC_SRC=...)"
[[ -f ${ASTC_SRC:-$HOME/ps5/ps5droid/third_party/astc-encoder}/CMakeLists.txt ]] || falta "o astc-encoder 4.8.0 (git clone -b 4.8.0 https://github.com/ARM-software/astc-encoder; ou ASTC_SRC=...)"
if ((${#faltam[@]})); then
    echo "Falta instalar (veja https://github.com/ZiZc3/Hydroid/blob/main/BUILD.md):" >&2
    printf '  - %s\n' "${faltam[@]}" >&2
    exit 1
fi

# ---- 2. o Hydroid, na versão testada, com o teclado e o mouse ------------------------------
if [[ ! -d $hydroid/.git ]]; then
    git clone https://github.com/ZiZc3/Hydroid "$hydroid"
fi
if ! grep -q kbm_unity.inc "$hydroid/src/unity_host.c"; then
    git -C "$hydroid" fetch -q origin
    git -C "$hydroid" checkout -q "$revisao"
fi
bash "$aqui/hydroid/aplicar.sh" "$hydroid"

# ---- 3. o motor (dist/PPSA00000), como o BUILD.md do Hydroid ----------------------------------
(cd "$hydroid" && bash third_party/fetch-boost.sh && bash title/build-title.sh)

# ---- 4. o app do Free Fire ------------------------------------------------------------------
python3 "$aqui/criar_app.py" "$hydroid/dist/PPSA00000" ${jogo:+--jogo "$jogo"}
echo
echo "Pronto: copie $aqui/dist/PPSA26390 para /data/homebrew/ no PS5 (FTP)."
