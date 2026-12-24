#!/bin/sh
# Recompila os programas de demonstração. Precisa de clang, lld e python3.
set -e
cd "$(dirname "$0")"
out=${1:-$(mktemp -d)}
for p in faisca autoteste; do
  clang --target=powerpc-unknown-linux-gnu -mcpu=970 -maltivec -O2 -ffreestanding -fno-builtin -fno-math-errno -Wall -Wextra \
    -nostdlib -static -fuse-ld=lld -Wl,-T,sdk/link.ld -Wl,--build-id=none -Isdk sdk/start.S sdk/mem.c $p/main.c -o "$out/$p.elf"
  python3 sdk/mkxex.py "$out/$p.elf" $p/$p.xex $([ $p = autoteste ] && echo --sem-compressao)
done
