#!/bin/bash
# Gera os efeitos sonoros do filme com a ElevenLabs (sound-generation). A chave entra pelo proxy do ambiente.
# uso: make_sfx.sh <pasta-raw>
set -u
OUT="$1"; mkdir -p "$OUT"
gen() { # nome, duração (s), prompt
  [ -s "$OUT/$1.mp3" ] && return
  curl -s -o "$OUT/$1.mp3" -w "$1 %{http_code}\n" -X POST "https://api.elevenlabs.io/v1/sound-generation" \
    -H "xi-api-key: proxy-injected" -H "Content-Type: application/json" \
    -d "$(python3 -c 'import json,sys; print(json.dumps({"text":sys.argv[1],"duration_seconds":float(sys.argv[2]),"prompt_influence":0.6}))' "$3" "$2")"
}
gen sfx_whoosh 0.7 "Soft airy whoosh transition, quick and clean, 0.6 seconds"
gen sfx_kick 0.8 "A single hard kick of a leather football, close, punchy thump"
gen sfx_net 1.2 "A football hitting the goal net, soft swish and rope rattle"
gen sfx_crowd_roar 4 "Huge stadium crowd erupting in a goal celebration, roaring cheer, then settling"
gen sfx_crowd_groan 3 "Big stadium crowd groaning in disappointment, a long sad sigh"
gen sfx_crowd_bed 10 "Distant stadium crowd murmur at night, steady, no cheering, loopable"
gen sfx_whistle 1.2 "A single sharp referee whistle blow, short"
gen sfx_impact 1 "A heavy body impact, a knee hitting a back, dull thud with a short grunt-free crunch"
gen sfx_braam 3 "A deep cinematic braam impact for a dramatic moment, low brass and sub boom with a dark tail"
gen sfx_gate 2 "A heavy metal gate creaking open slowly"
gen sfx_waves 8 "Gentle ocean waves on a sandy beach at sunset, calm, loopable"
gen sfx_plane 3 "A jet airplane flying overhead at night, distant whoosh passing by"
gen sfx_cash 1.5 "Bundles of banknotes dropping onto a pile, paper thuds and flutter"
gen sfx_chime 1.5 "Warm triumphant bell chime with a sparkle, a gold medal moment"
gen sfx_heartbeat 3 "A deep slow human heartbeat, muffled and tense, four beats"
gen sfx_bounce 2 "A football being juggled on a bare foot on sand, soft rhythmic taps"
gen sfx_flash 1 "Several press camera flashes and shutter clicks, quick burst"
gen sfx_tv 2 "A small TV in a quiet room, muffled football commentary and crowd, faint"
gen sfx_locker 1.5 "A metal locker door opening, soft clank"
gen sfx_ball_drop 0.6 "A single football dropping onto a pile of footballs, soft bounce"
