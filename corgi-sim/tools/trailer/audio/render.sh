#!/bin/bash
# MIDI → トラック別 wav（4並列）。引数で一部だけ
cd "$(dirname "$0")"; mkdir -p stems
SF=/usr/share/sounds/sf3/MuseScore_General_Full.sf3
L="$@"; [ -z "$L" ] && L=$(ls mid/*.mid | xargs -n1 basename | sed 's/.mid//')
echo $L | tr ' ' '\n' | xargs -P4 -I{} timeout 100 fluidsynth -ni -q -R 0 -C 0 -g 0.5 -r 48000 -o synth.dynamic-sample-loading=1 -o synth.polyphony=512 -O float -T wav -F stems/{}.wav $SF mid/{}.mid
