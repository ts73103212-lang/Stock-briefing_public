#!/bin/bash
# setup.sh <作業フォルダ> : 動画づくりの道具をそろえる（1〜2分）。公開リポジトリには台本・本文・mp4 を置かない。作業フォルダは外に作る
set -euo pipefail
D=$(cd "$(dirname "$0")" && pwd); W=${1:?usage: setup.sh <workdir>}; mkdir -p "$W/img" "$W/seg" "$W/out" "$W/vv/m"; G=https://github.com; F=https://raw.githubusercontent.com/google/fonts/main/ofl
cp "$D"/*.{js,py,json,html,cjs} "$W/"; cp "$D"/parts/* "$W/img/"; cp "$D"/../corgi-sim/tools/trailer/audio/{sfx,dsp}.py "$W/"
get(){ curl -fsSL --retry 3 --retry-delay 2 "$@"; }
( command -v fluidsynth >/dev/null && [ -f /usr/share/sounds/sf2/FluidR3_GM.sf2 ] || { apt-get update -q >/dev/null; apt-get install -y -q fluidsynth fluid-soundfont-gm >/dev/null; } ) & P1=$!
cd "$W"; WHL=voicevox_core-0.16.3-cp310-abi3-manylinux_2_34_x86_64.whl; J=("$P1")
get -o NotoSansJP.ttf "$F/notosansjp/NotoSansJP%5Bwght%5D.ttf" & J+=($!); get -o Dela.ttf "$F/delagothicone/DelaGothicOne-Regular.ttf" & J+=($!)
( python3 -m venv v; get -o vv/$WHL $G/VOICEVOX/voicevox_core/releases/download/0.16.3/$WHL; v/bin/pip install -q vv/$WHL numpy scipy soundfile pyloudnorm mido opencv-python-headless pillow budoux pyyaml ) & J+=($!)
get -o vv/README.txt $G/VOICEVOX/voicevox_vvm/releases/download/0.16.0/README.txt & J+=($!)
( get $G/VOICEVOX/onnxruntime-builder/releases/download/voicevox_onnxruntime-1.17.3/voicevox_onnxruntime-linux-x64-1.17.3.tgz | tar xz -C vv ) & J+=($!)
( get $G/r9y9/open_jtalk/releases/download/v1.11.1/open_jtalk_dic_utf_8-1.11.tar.gz | tar xz -C vv ) & J+=($!)
for i in ${VVMS:-0 1 4 12}; do get -o vv/m/$i.vvm $G/VOICEVOX/voicevox_vvm/releases/download/0.16.0/$i.vvm & J+=($!); done
for p in "${J[@]}"; do wait "$p"; done
echo "ok: cd $W && v/bin/python make.py <台本.yaml> --article <本文.txt> --stills"
