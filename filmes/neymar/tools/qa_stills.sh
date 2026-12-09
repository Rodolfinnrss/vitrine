#!/bin/bash
# QA: empacota o projeto uma vez e renderiza vários quadros em paralelo, depois monta folhas de contato.
# uso: qa_stills.sh <engine> <out-dir> <scale> <frame...>
set -e
ENGINE="$1"; OUT="$2"; SC="$3"; shift 3
mkdir -p "$OUT"; cd "$ENGINE"
npx remotion bundle src/projects/neymar/entry.tsx --out-dir build --log=error >/dev/null 2>&1
printf "%s\n" "$@" | xargs -P 4 -I{} sh -c 'npx remotion still build neymar-FILM "'"$OUT"'/f$(printf %04d {}).png" --frame={} --scale='"$SC"' --log=error 2>&1 | grep -v -i "memory\|cgroup\|docker" || true'
ls "$OUT"/f*.png | wc -l
