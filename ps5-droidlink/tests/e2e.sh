#!/bin/bash
# Teste ponta a ponta no Linux. Um X virtual (Xvfb) com x11vnc/x0vncserver
# faz o papel do Android; o DroidLink roda em outro X virtual.
# Para cada codificação, o framebuffer recebido é comparado pixel a pixel
# com a tela original. Requer: Xvfb x11vnc x0vncserver xterm xdotool
# tigervnc-standalone-server x11-xserver-utils imagemagick (import/compare).
set -u
HERE=$(cd "$(dirname "$0")/.." && pwd)
BIN="$HERE/droidlink"
OUT=${OUT:-$(mktemp -d)}
SRV=:11
CLI=:12
FAILS=0
PIDS=()

cleanup() {
  for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null; done
  pkill -f "x11vnc -display $SRV" 2>/dev/null
  pkill -f "x0vncserver -display $SRV" 2>/dev/null
  pkill -f "Xvnc :14" 2>/dev/null
}
trap cleanup EXIT

ok()   { echo "ok   $*"; }
fail() { echo "FALHOU $*"; FAILS=$((FAILS + 1)); }

for port in 5911 5912 5913 5914; do
  if (exec 3<>/dev/tcp/127.0.0.1/$port) 2>/dev/null; then
    echo "porta $port já está em uso; feche o servidor VNC antigo antes"; exit 1
  fi
done

Xvfb $SRV -screen 0 1080x2160x24 >/dev/null 2>&1 & PIDS+=($!)
Xvfb $CLI -screen 0 1280x720x24 >/dev/null 2>&1 & PIDS+=($!)
sleep 1

# Cena estática colorida + um terminal para receber texto.
DISPLAY=$SRV xterm -geometry 40x20+20+100 -bg '#d03030' -fg white -fs 18 -fa Monospace -T vermelho -e sleep 1d & PIDS+=($!)
DISPLAY=$SRV xterm -geometry 40x20+500+700 -bg '#30a050' -fg black -fs 18 -fa Monospace -T verde -e sleep 1d & PIDS+=($!)
DISPLAY=$SRV xterm -geometry 30x15+100+1400 -bg '#3050d0' -fg yellow -fs 18 -fa Monospace -T azul -e sleep 1d & PIDS+=($!)
DISPLAY=$SRV xterm -geometry 50x10+60+1900 -bg white -fg black -fs 16 -fa Monospace -T alvo -e bash --norc -i & PIDS+=($!)
sleep 2

x11vnc -display $SRV -rfbport 5911 -forever -shared -nopw -nocursor -quiet -bg \
  -o "$OUT/x11vnc.log" >/dev/null 2>&1
x11vnc -storepasswd segredo "$OUT/passwd" >/dev/null 2>&1
x11vnc -display $SRV -rfbport 5913 -forever -shared -nocursor -rfbauth "$OUT/passwd" \
  -quiet -bg -o "$OUT/x11vnc-pw.log" >/dev/null 2>&1
x0vncserver -display $SRV -rfbport 5912 -SecurityTypes None \
  >"$OUT/x0vnc.log" 2>&1 & PIDS+=($!)
sleep 2

# run_client PORTA NOME [args...] -> deixa o PID em CLIENT_PID
run_client() {
  local port=$1 name=$2; shift 2
  DROIDLINK_CONFIG="$OUT/$name.ini" DROIDLINK_DUMP="$OUT/fb-$name.ppm" \
    DISPLAY=$CLI SDL_VIDEODRIVER=x11 "$BIN" 127.0.0.1:$port "$@" \
    >"$OUT/log-$name.txt" 2>&1 &
  CLIENT_PID=$!
}

stop_client() {
  kill -TERM "$CLIENT_PID" 2>/dev/null
  wait "$CLIENT_PID" 2>/dev/null
}

compare_fb() {
  local name=$1
  DISPLAY=$SRV import -window root "$OUT/ref-$name.png"
  sleep 1.5
  stop_client
  if [ ! -s "$OUT/fb-$name.ppm" ]; then
    fail "$name: sem framebuffer"; return
  fi
  local diff
  diff=$(compare -metric AE "$OUT/ref-$name.png" "$OUT/fb-$name.ppm" null: 2>&1)
  if [ "$diff" = "0" ]; then ok "$name: imagem idêntica à original"
  else fail "$name: $diff pixels diferentes"; fi
}

typed=0
encoding_test() {
  local port=$1 name=$2 enc=$3
  run_client "$port" "$name" -e "$enc"
  sleep 3
  # Muda a tela enquanto conectado: texto novo e uma janela movida.
  typed=$((typed + 1))
  DISPLAY=$SRV xdotool search --name alvo windowactivate --sync 2>/dev/null
  DISPLAY=$SRV xdotool search --name alvo type --delay 20 "echo teste $typed
" 2>/dev/null
  DISPLAY=$SRV xdotool search --name verde windowmove 520 $((700 + typed * 10)) 2>/dev/null
  sleep 3
  compare_fb "$name"
}

encoding_test 5911 x11vnc-zrle zrle
encoding_test 5911 x11vnc-hextile hextile
encoding_test 5911 x11vnc-raw raw
encoding_test 5911 x11vnc-copyrect copyrect,raw
encoding_test 5912 tigervnc-zrle zrle
encoding_test 5912 tigervnc-hextile hextile
encoding_test 5912 tigervnc-all all

# Senha correta e errada.
run_client 5913 senha-ok -p segredo
sleep 3
if grep -q "Conectando" "$OUT/log-senha-ok.txt" && ! grep -q "Senha" "$OUT/log-senha-ok.txt" \
   && [ "$(grep -c '^\[droidlink\]' "$OUT/log-senha-ok.txt")" -ge 4 ]; then
  compare_fb senha-ok
else
  stop_client; fail "senha correta não conectou"
fi
run_client 5913 senha-errada -p errada
sleep 3
stop_client
grep -q "Senha recusada" "$OUT/log-senha-errada.txt" \
  && ok "senha errada: recusada com mensagem" || fail "senha errada"
run_client 5913 sem-senha
sleep 3
stop_client
grep -q "pede senha" "$OUT/log-sem-senha.txt" \
  && ok "sem senha: pede a senha" || fail "sem senha"

# Rotação: com o Xvnc (TigerVNC) a tela vira de 1080x2160 para 2160x1080
# com o cliente conectado, como o Android ao girar.
ROT=:14
Xvnc $ROT -geometry 1080x2160 -depth 24 -SecurityTypes None -rfbport 5914 \
  >"$OUT/xvnc.log" 2>&1 & PIDS+=($!)
sleep 2
DISPLAY=$ROT xterm -geometry 40x10+40+40 -bg '#d08030' -fg black -T rot -e sleep 1d & PIDS+=($!)
sleep 1
run_client 5914 rotacao
sleep 3
DISPLAY=$ROT xrandr --newmode 2160x1080 60 2160 2161 2162 2163 1080 1081 1082 1083
DISPLAY=$ROT xrandr --addmode VNC-0 2160x1080
DISPLAY=$ROT xrandr --output VNC-0 --mode 2160x1080
sleep 3
SRV=$ROT compare_fb rotacao
size=$(head -2 "$OUT/fb-rotacao.ppm" | tail -1)
[ "$size" = "2160 1080" ] && ok "rotação: framebuffer acompanhou ($size)" \
  || fail "rotação: tamanho $size"

echo "Arquivos em $OUT"
[ $FAILS -eq 0 ] && echo "TODOS OS TESTES PASSARAM" || echo "$FAILS FALHA(S)"
exit $FAILS
