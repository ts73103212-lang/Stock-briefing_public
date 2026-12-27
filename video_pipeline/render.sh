#!/bin/bash
# render.sh <page> <key> <総コマ> <並列> : 区間に分けて書き出し、音を付ける
p=$1; k=$2; n=$3; j=$4; s=$(( (n+j-1)/j )); : > seg/$k.txt
for i in $(seq 0 $((j-1))); do a=$((i*s)); b=$((a+s)); [ $b -gt $n ] && b=$n; echo "file '$k$i.mp4'" >> seg/$k.txt; node r.cjs $p $a $b seg/$k$i.mp4 2>&1 | grep -v Driver & done; wait
ffmpeg -v error -y -f concat -safe 0 -i seg/$k.txt -i ${k}_mix.wav -c:v copy -c:a aac -b:a 256k -ar 48000 -movflags +faststart -shortest $k.mp4 && ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,nb_frames -of csv=p=0 $k.mp4
