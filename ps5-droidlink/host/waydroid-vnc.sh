#!/bin/bash
# Roda o Waydroid (Android 13 / LineageOS 20) num PC Linux, sem monitor,
# e publica a tela por VNC na porta 5900 para o DroidLink.
#
# Requisitos: waydroid já instalado e inicializado (sudo waydroid init),
#             sway e wayvnc (Debian/Ubuntu: sudo apt install sway wayvnc).
# Uso:        ./waydroid-vnc.sh [LARGURAxALTURA] [PORTA]
#
# ATENÇÃO: o wayvnc sem senha deixa qualquer um na rede usar o Android.
# Use só em rede doméstica. (O DroidLink não suporta a autenticação
# criptografada do wayvnc; se quiser senha, prefira o droidVNC-NG dentro
# do Android.)
#
# Não testado no ambiente de desenvolvimento do DroidLink (precisa do
# módulo binder do kernel); siga como roteiro.
set -euo pipefail

RES=${1:-1920x1080}
PORT=${2:-5900}

for cmd in sway wayvnc waydroid; do
  command -v "$cmd" >/dev/null || { echo "falta instalar: $cmd"; exit 1; }
done

export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}
export WLR_BACKENDS=headless
export WLR_LIBINPUT_NO_DEVICES=1
export WLR_RENDERER=${WLR_RENDERER:-pixman}

CFG=$(mktemp)
trap 'rm -f "$CFG"' EXIT
cat > "$CFG" <<CONF
output HEADLESS-1 resolution $RES
default_border none
exec wayvnc --render-cursor 0.0.0.0 $PORT
exec waydroid show-full-ui
CONF

echo "Android em VNC na porta $PORT. IPs desta máquina:"
hostname -I 2>/dev/null || ip -4 addr show | grep inet
exec sway -c "$CFG"
