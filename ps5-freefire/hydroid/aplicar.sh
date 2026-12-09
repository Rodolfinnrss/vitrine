#!/usr/bin/env bash
# Põe o teclado e o mouse USB (estilo BlueStacks) e o runtime de C++ do Android (operator new
# & co., que a libanort.so do Free Fire importa) num checkout do Hydroid.
#
#   bash aplicar.sh <pasta do Hydroid>
#
# Copia os arquivos novos (src/kbm_*, src/cxx_runtime.*) e aplica hydroid-teclado-mouse.patch nos que já existem.
# Feito e testado sobre o Hydroid b43e11d (26/11/2026). Depois, compile o Hydroid como o
# BUILD.md dele explica (bash title/build-title.sh).
set -euo pipefail

aqui=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
alvo=${1:?uso: bash aplicar.sh <pasta do Hydroid>}
alvo=$(cd -- "$alvo" && pwd)
testado=b43e11d01cee7102dbc76612da115a04f78fd21b

[[ -f $alvo/src/unity_host.c && -f $alvo/title/build-title.sh ]] || {
    echo "$alvo não parece o Hydroid (falta src/unity_host.c)" >&2
    exit 2
}
# o que o Hydroid publicado não traz para compilar (vale mesmo com o patch já aplicado):
# - title/isolate-radv.py, que o build-title.sh chama (o Mesa do RADV ao lado do Mesa do ps5-opengl);
# - a declaração de droid_log no a64_interface.cpp do dynarmic (o patch dele usa sem declarar);
# - duas mudanças no build do ANGLE para o PS5 (o mock ICD do vulkan-tools fora; o abseil sem syscall).
consertos_do_build() {
    cp "$aqui/isolate-radv.py" "$alvo/title/isolate-radv.py"
    local dyn="$alvo/third_party/patches/dynarmic-ps5.py"
    if ! grep -q "droid_log declared" "$dyn"; then
        cat >> "$dyn" <<'PY'

# (patch do Free Fire) a64_interface.cpp chama droid_log (os avisos das workshops e do cache
# compartilhado) sem a declaração: a de src/android_shim.h
path = sys.argv[1] + '/src/dynarmic/backend/x64/a64_interface.cpp'
s = open(path, encoding='utf-8').read()
decl = 'extern "C" void droid_log(const char *fmt, ...); // Hydroid (src/android_shim.h)\n'
if 'droid_log(' in s and decl not in s:
    i = s.index('#include')
    open(path, 'w', encoding='utf-8').write(s[:i] + decl + s[i:])
    print('dynarmic: droid_log declared')
PY
    fi
    # o ANGLE do PS5 sem o driver Vulkan de teste do vulkan-tools (mock_icd.cpp): ele define
    # vk_icdGetInstanceProcAddr & co., os mesmos nomes do RADV, e o link para em duplicados
    sed -i "s|^SKIP = ('third_party/vulkan-loader/', 'SystemInfo_libpci.cpp')|SKIP = ('third_party/vulkan-loader/', 'third_party/vulkan-tools/', 'SystemInfo_libpci.cpp')|" \
        "$alvo/third_party/build-angle-ps5.py"
    # o abseil do ANGLE escreve os próprios erros com syscall(SYS_write), que o PS5 não exporta
    # (o link para em "undefined symbol: syscall"): no PS5, com write(), que ele tem
    local ang="$alvo/third_party/patches/angle-ps5.py"
    if ! grep -q "absl raw_logging" "$ang"; then
        cat >> "$ang" <<'PY'

# (patch do Free Fire) absl raw_logging: write() on the PS5, not syscall(SYS_write) (no syscall export)
patch('third_party/abseil-cpp/absl/base/internal/raw_logging.cc',
      '#if (defined(__linux__) || defined(__FreeBSD__)) && !defined(__ANDROID__)\n#include <sys/syscall.h>',
      '#if (defined(__linux__) || defined(__FreeBSD__)) && !defined(__ANDROID__) && !defined(ANGLE_PLATFORM_PS5)\n'
      '#include <sys/syscall.h>')
PY
    fi
    chmod +x "$alvo/title/toolchain/ps5-cc" "$alvo/title/toolchain/ps5-c++"
}

if grep -q "cxx_runtime.h" "$alvo/src/arm_imports.c"; then
    consertos_do_build
    echo "o patch já está aplicado em $alvo"
    exit 0
fi
if grep -q "kbm_unity.inc" "$alvo/src/unity_host.c"; then
    # o patch antigo (só teclado e mouse): volta o checkout ao original e aplica o novo
    git -C "$alvo" rev-parse HEAD >/dev/null 2>&1 || {
        echo "$alvo tem o patch antigo e não é um checkout do git: use um Hydroid limpo" >&2
        exit 1
    }
    git -C "$alvo" checkout -q -- src title tools
    rm -f "$alvo"/src/kbm_map.c "$alvo"/src/kbm_map.h "$alvo"/src/kbm_ps5.c "$alvo"/src/kbm_ps5.h "$alvo"/src/kbm_unity.inc
    echo "patch antigo tirado de $alvo"
fi
if git -C "$alvo" rev-parse HEAD >/dev/null 2>&1; then
    rev=$(git -C "$alvo" rev-parse HEAD)
    [[ $rev == "$testado" ]] || echo "aviso: o patch foi feito sobre ${testado:0:7}; este Hydroid está em ${rev:0:7}"
fi

# primeiro conferir, depois mexer: nada muda se o patch não couber
if ! (cd "$alvo" && patch -p1 --dry-run --silent < "$aqui/hydroid-teclado-mouse.patch" >/dev/null); then
    echo "o patch não cabe neste Hydroid (versão diferente da testada). Nada foi mudado." >&2
    exit 1
fi
cp "$aqui"/src/kbm_map.c "$aqui"/src/kbm_map.h "$aqui"/src/kbm_ps5.c "$aqui"/src/kbm_ps5.h \
    "$aqui"/src/kbm_unity.inc "$aqui"/src/cxx_runtime.c "$aqui"/src/cxx_runtime.h "$alvo/src/"
(cd "$alvo" && patch -p1 --silent < "$aqui/hydroid-teclado-mouse.patch")
consertos_do_build
echo "teclado, mouse e o runtime de C++ aplicados em $alvo"

if command -v gcc >/dev/null && command -v make >/dev/null; then
    make -s -C "$aqui" test HYDROID="$alvo"
fi
