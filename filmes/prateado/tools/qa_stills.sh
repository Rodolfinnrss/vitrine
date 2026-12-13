#!/bin/bash
# QA: empacota o projeto uma vez e renderiza vários quadros em paralelo.
# uso: qa_stills.sh <engine> <slug> <out-dir> <scale> <frame...>
set -e
ENGINE="$1"; SLUG="$2"; OUT="$3"; SC="$4"; shift 4
mkdir -p "$OUT"; cd "$ENGINE"
npx remotion bundle src/projects/$SLUG/entry.tsx --out-dir build-$SLUG --log=error >/dev/null 2>&1
printf "%s\n" "$@" | xargs -P 4 -I{} sh -c 'npx remotion still build-'"$SLUG"' '"$SLUG"'-FILM "'"$OUT"'/f$(printf %04d {}).png" --frame={} --scale='"$SC"' --log=error 2>&1 | grep -v -i "memory\|cgroup\|docker" || true'
ls "$OUT"/f*.png | wc -l
