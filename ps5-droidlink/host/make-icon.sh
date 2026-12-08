#!/bin/bash
# Gera homebrew/DroidLink/sce_sys/icon0.png (512x512) com ImageMagick.
set -e
OUT=${1:-"$(dirname "$0")/../homebrew/DroidLink/sce_sys/icon0.png"}
KEYS=""
for row in 0 1; do
  for col in 0 1 2 3 4 5 6; do
    x=$((118 + col * 40)); y=$((392 + row * 34))
    KEYS="$KEYS roundrectangle $x,$y $((x + 30)),$((y + 24)) 4,4"
  done
done
convert -size 512x512 xc:'#0e1218' \
  -fill none -stroke '#3ddc84' -strokewidth 10 \
  -draw "roundrectangle 14,14 497,497 70,70" \
  -fill '#18222c' -stroke '#3ddc84' -strokewidth 14 \
  -draw "roundrectangle 180,58 332,338 26,26" \
  -fill '#3ddc84' -stroke none \
  -draw "roundrectangle 232,76 280,86 5,5" \
  -fill '#2a6b4a' -draw "rectangle 196,100 316,300" \
  -fill '#3ddc84' -draw "circle 256,318 256,326" \
  -fill '#18222c' -stroke '#3ddc84' -strokewidth 8 \
  -draw "roundrectangle 100,376 412,462 16,16" \
  -fill '#3ddc84' -stroke none -draw "$KEYS" \
  -fill white -stroke black -strokewidth 6 \
  -draw "polygon 290,170 290,330 326,296 350,350 374,340 350,286 398,286" \
  "$OUT"
echo "ícone gerado em $OUT"
