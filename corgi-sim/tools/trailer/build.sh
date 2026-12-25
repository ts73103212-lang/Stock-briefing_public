#!/bin/bash
# 使い方: TR_WORK=作業フォルダ ./build.sh 出力.mp4 [crf] [高さ]   区間の動画をつなぎ、音を合わせて仕上げる
set -e; O=$1; Q=${2:-16}; S=${3:-1920}; cd "$TR_WORK"; for i in $(seq -w 0 24); do echo "file 'seg/$i.mkv'"; done > list.txt
ffmpeg -v error -y -f concat -safe 0 -i list.txt -i audio/mix.wav -map 0:v -map 1:a -vf "scale=-2:$S:flags=lanczos:in_color_matrix=bt709:out_color_matrix=bt709,${GRAIN-noise=c0s=3:c0f=t+u,}format=yuv420p" -c:v libx264 -preset ${PRESET:-slow} -crf $Q -tune animation -profile:v high -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -c:a aac -b:a 256k -t 50 -movflags +faststart -metadata title="コーギー先生の株取引シミュレーター 予告編" "$O"
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames,duration -of compact "$O"; ls -la "$O"
