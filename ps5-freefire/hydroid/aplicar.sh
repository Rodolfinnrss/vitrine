#!/usr/bin/env bash
# Põe o teclado e o mouse USB (estilo BlueStacks) num checkout do Hydroid.
#
#   bash aplicar.sh <pasta do Hydroid>
#
# Copia os arquivos novos (src/kbm_*) e aplica hydroid-teclado-mouse.patch nos que já existem.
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
if grep -q "kbm_unity.inc" "$alvo/src/unity_host.c"; then
    echo "o patch já está aplicado em $alvo"
    exit 0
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
    "$aqui"/src/kbm_unity.inc "$alvo/src/"
(cd "$alvo" && patch -p1 --silent < "$aqui/hydroid-teclado-mouse.patch")
echo "teclado e mouse aplicados em $alvo"

if command -v gcc >/dev/null && command -v make >/dev/null; then
    make -s -C "$aqui" test HYDROID="$alvo"
fi
