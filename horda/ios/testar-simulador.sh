#!/bin/bash
# Roda os testes de interface no simulador e salva as capturas de tela.
# Uso: testar-simulador.sh <pasta de saída>
set -euo pipefail
cd "$(dirname "$0")"
out=${1:?informe a pasta de saída}; mkdir -p "$out"; out=$(cd "$out" && pwd)
tmp=$(mktemp -d)

sim=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
runtimes = json.load(sys.stdin)["devices"]
phones = [(r, d) for r, l in runtimes.items() if "iOS" in r for d in l if d["name"].startswith("iPhone")]
version = lambda r: [int(x) for x in r.rsplit("iOS-", 1)[1].split("-")]
print(max(phones, key=lambda p: (version(p[0]), "Pro" in p[1]["name"]))[1]["udid"])')

status=0
xcodebuild test -project Horda.xcodeproj -scheme Horda -destination "id=$sim" -derivedDataPath "$tmp/dd" \
  -resultBundlePath "$tmp/resultado.xcresult" > "$out/teste.log" 2>&1 || status=$?
grep -E 'error:|Test Case.*(passed|failed)|\*\* TEST' "$out/teste.log" | sort -u | head -40 || true
if [ $status != 0 ]; then
  grep -E 'error:' "$out/teste.log" | sed -E 's/^.*error: //' | sort -u | head -8 | sed 's/^/::error::/'
fi

xcrun xcresulttool export attachments --path "$tmp/resultado.xcresult" --output-path "$tmp/anexos" > /dev/null || true
python3 - "$tmp/anexos" "$out" <<'P'
import json, os, shutil, sys
src, dst = sys.argv[1:]
if os.path.exists(f'{src}/manifest.json'):
    for test in json.load(open(f'{src}/manifest.json')):
        for a in test['attachments']:
            name = a.get('suggestedHumanReadableName', a['exportedFileName'])
            shutil.copy(f"{src}/{a['exportedFileName']}", f"{dst}/{name.split('_')[0].removesuffix('.png')}{os.path.splitext(a['exportedFileName'])[1]}")
P
ls "$out"
exit $status
