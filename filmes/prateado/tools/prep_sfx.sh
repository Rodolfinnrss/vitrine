#!/bin/bash
# Apara o silêncio inicial dos efeitos e normaliza o pico em -3 dBFS; ambiências: loudnorm -24 LUFS com fades nas pontas.
# uso: prep_sfx.sh <pasta-da-biblioteca> nome...
set -e
LIB="$1"; shift
for n in "$@"; do
  in="$LIB/raw/$n.mp3"; out="$LIB/$n.mp3"
  if [[ $n == amb_* ]]; then
    d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$in")
    ffmpeg -v error -y -i "$in" -af "loudnorm=I=-24:TP=-3:LRA=11,afade=t=in:d=0.4,afade=t=out:st=$(python3 -c "print($d-0.5)"):d=0.5" -ar 48000 -b:a 160k "$out"
  else
    ffmpeg -v error -y -i "$in" -af "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.01" -ar 48000 /tmp/claude-0/s/975583572143/scratchpad/_t.wav
    pk=$(ffmpeg -i /tmp/claude-0/s/975583572143/scratchpad/_t.wav -af volumedetect -f null - 2>&1 | sed -n 's/.*max_volume: \(-*[0-9.]*\) dB/\1/p')
    g=$(python3 -c "print(round(-3 - ($pk), 2))")
    d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 /tmp/claude-0/s/975583572143/scratchpad/_t.wav)
    ffmpeg -v error -y -i /tmp/claude-0/s/975583572143/scratchpad/_t.wav -af "volume=${g}dB,afade=t=out:st=$(python3 -c "print(max(0,$d-0.06))"):d=0.06" -b:a 160k "$out"
  fi
  printf "%-16s %6.2fs\n" "$n" "$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out")"
done
