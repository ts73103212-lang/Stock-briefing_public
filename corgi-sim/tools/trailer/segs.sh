#!/bin/bash
# 使い方: TR_WORK=作業フォルダ ./segs.sh 並列数 区間番号…   区間 n は (2n)〜(2n+2) 秒
P=$1; shift; mkdir -p "$TR_WORK/seg"; cd "$(dirname "$0")"
printf '%s\n' "$@" | xargs -P "$P" -I{} bash -c 'n={}; a=$((n*2)); b=$((n*2+2)); f=$(printf %02d $n); node render.cjs $a $b "$TR_WORK/seg/$f.tmp.mkv" ${FPS:-60} > "$TR_WORK/seg/$f.log" 2>&1 && mv "$TR_WORK/seg/$f.tmp.mkv" "$TR_WORK/seg/$f.mkv" || echo "失敗 $n"'
