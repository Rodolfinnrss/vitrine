#!/bin/bash
# Gera os efeitos sonoros novos do filme do Prateado com a ElevenLabs (sound-generation). A chave entra pelo proxy do ambiente.
# uso: make_sfx.sh <pasta-raw>
set -u
OUT="$1"; mkdir -p "$OUT"
gen() { # nome, duração (s), prompt
  [ -s "$OUT/$1.mp3" ] && return
  curl -s -o "$OUT/$1.mp3" -w "$1 %{http_code}\n" -X POST "https://api.elevenlabs.io/v1/sound-generation" \
    -H "xi-api-key: proxy-injected" -H "Content-Type: application/json" \
    -d "$(python3 -c 'import json,sys; print(json.dumps({"text":sys.argv[1],"duration_seconds":float(sys.argv[2]),"prompt_influence":0.6}))' "$3" "$2")"
}
gen sfx_tok 0.6 "A single dull knock, a small hammer tapping a hard wooden board once, close, dry, no echo"
gen sfx_door_creak 2.5 "A slow creaking wooden door opening in a quiet bathroom at night, close"
gen sfx_door_close 1.5 "A wooden apartment door closing softly with a latch click"
gen sfx_mug_break 1.2 "A ceramic coffee mug falling and shattering on a tiled kitchen floor"
gen sfx_thud 0.8 "A single muffled low thud heard through a wall, dull and short, no voice"
gen sfx_hammer_drop 1.2 "A steel hammer dropped on a tiled bathroom floor, one metallic clang and a small bounce"
gen sfx_click 0.5 "A single light switch click, close, quiet room"
gen sfx_scale 1 "A digital bathroom scale beeping twice, short electronic beeps"
gen sfx_run 3 "Running footsteps on a wet city sidewalk at night, steady pace, heavy breathing"
gen sfx_siren 6 "A police siren wailing in an empty city street at dawn, approaching then steady, slightly distant"
gen sfx_crack 0.6 "A dry wooden stick snapping once, close, sharp"
gen sfx_lightbox 1.2 "A fluorescent light tube flickering on with a click and a soft hum"
gen sfx_swipe 0.5 "A soft quick finger swipe on a phone screen, tiny whoosh"
gen sfx_table 0.7 "A fist slamming on a wooden kitchen table, cups rattling"
gen sfx_zip 1.5 "A suitcase zipper closing quickly, then the case lifted off a bed"
gen amb_party 12 "A house party heard from inside the room, muffled electronic music with deep bass and people chatting and laughing, loopable"
gen amb_bulb 8 "The steady electrical hum of a bare light bulb in a small quiet bathroom at night, very soft, loopable"
