#!/bin/bash
# 使い方: TR_WORK=作業フォルダ ./deliver.sh   高画質版・軽い版・表紙を out/ に作る（区間 seg/00〜24 と audio/mix.wav がそろってから）
set -e; cd "$(dirname "$0")"; O="$TR_WORK/out"; mkdir -p "$O"
PRESET=medium ./build.sh "$O/corgi-trailer.mp4" 20 1920
# 軽い版は高画質版と同じ素材から作る（SNS・メッセージアプリ向け）
GRAIN= ./build.sh "$O/corgi-trailer-light.mp4" 22 1280
ffmpeg -v error -y -ss 0.6 -i "$TR_WORK/seg/22.mkv" -frames:v 1 -q:v 2 "$O/corgi-trailer-cover.jpg"
ls -la "$O"
