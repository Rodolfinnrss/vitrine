#!/bin/bash
# Compila para o simulador, roda o autoteste dentro do app e fotografa as telas.
# Uso: testar-simulador.sh <pasta de saída>
set -euo pipefail
cd "$(dirname "$0")"
out=${1:?informe a pasta de saída}; mkdir -p "$out"; out=$(cd "$out" && pwd)
dd=$(mktemp -d); app=app.brasa.emulador

sim=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
runtimes = json.load(sys.stdin)["devices"]
phones = [(r, d) for r, l in runtimes.items() if "iOS" in r for d in l if d["name"].startswith("iPhone")]
version = lambda r: [int(x) for x in r.rsplit("iOS-", 1)[1].split("-")]
print(max(phones, key=lambda p: (version(p[0]), "Pro" in p[1]["name"]))[1]["udid"])')
xcrun simctl boot "$sim" || true
xcodebuild -project Brasa.xcodeproj -scheme Brasa -configuration Release -destination "id=$sim" -derivedDataPath "$dd" CODE_SIGNING_ALLOWED=NO build > "$out/build.log" 2>&1 \
  || { grep -E 'error:' "$out/build.log" | sort -u | head -20; exit 1; }
xcrun simctl bootstatus "$sim" -b > /dev/null
xcrun simctl install "$sim" "$dd/Build/Products/Release-iphonesimulator/Brasa.app"

shot() { sleep "$2"; xcrun simctl io "$sim" screenshot --type=png "$out/$1.png" > /dev/null; }
xcrun simctl launch "$sim" $app; shot biblioteca 6
xcrun simctl launch --terminate-running-process "$sim" $app -abrir faisca -mostrarDesempenho YES; shot faisca 6

xcrun simctl launch --terminate-running-process --console-pty "$sim" $app -abrir autoteste > "$out/autoteste.log" 2>&1 &
pid=$!
for _ in $(seq 40); do grep -q 'ESTADO:' "$out/autoteste.log" && break; sleep 1; done
shot autoteste 1
xcrun simctl terminate "$sim" $app || true; wait $pid || true
cat "$out/autoteste.log"
grep -qE 'RESULTADO: 0 de [0-9]+ com falha' "$out/autoteste.log" || { echo "::error::O autoteste falhou dentro do app"; exit 1; }
