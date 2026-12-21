#!/bin/sh
# Compila os programas de demonstração para PowerPC 64-bit big-endian e
# monta o disco de teste. Precisa de clang, ld.lld e (para as saídas de
# referência do autoteste) qemu-ppc64.
set -e
cd "$(dirname "$0")/.."
OUT=demos/bin
mkdir -p "$OUT" .build/demos
CC="clang --target=powerpc64-unknown-linux-gnu -mabi=elfv2 -fuse-ld=lld -Wl,-e,_start -ffreestanding -nostdlib -static -fno-pic -mcpu=970 -mno-altivec -fno-stack-protector -fno-builtin -O2 -w"

# jogo de teste: ELF avulso e XEX (ligado em 0x82000000, como um jogo do console)
$CC demos/src/entrega.c -o "$OUT/entrega.elf"
$CC demos/src/entrega.c -Wl,--image-base=0x82000000 -o .build/demos/entrega-x360.elf
node tools/mkxex.mjs .build/demos/entrega-x360.elf .build/demos/default.xex 42520001 entrega.exe

# disco de teste
printf 'Disco de teste do Brasa.\nO executavel default.xex e o jogo Entrega Expressa, compilado para PowerPC.\n' > .build/demos/leia-me.txt
node tools/mkiso.mjs "$OUT/disco-teste.iso" default.xex=.build/demos/default.xex media/leia-me.txt=.build/demos/leia-me.txt media/mapa/cidade.txt=demos/src/entrega.c

# autoteste da CPU: programas de teste + saída de referência do qemu
mkdir -p "$OUT/autoteste"
echo '{' > "$OUT/autoteste/esperado.json"
first=1
for p in ints algo float; do
  $CC tests/progs/$p.c -o "$OUT/autoteste/$p.elf"
  ref=$(qemu-ppc64 "$OUT/autoteste/$p.elf" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.stringify(s)))')
  [ $first = 1 ] || echo ',' >> "$OUT/autoteste/esperado.json"
  printf '"%s": %s' "$p" "$ref" >> "$OUT/autoteste/esperado.json"
  first=0
done
echo '}' >> "$OUT/autoteste/esperado.json"
ls -la "$OUT" "$OUT/autoteste"
node tools/embed.mjs
