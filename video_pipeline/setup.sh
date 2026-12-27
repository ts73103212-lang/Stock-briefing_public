#!/bin/bash
# setup.sh <作業フォルダ> : 動画づくりの道具をそろえる（公開リポジトリには台本・本文・mp4 を置かない。作業フォルダは外に作る）
set -euo pipefail
D=$(cd "$(dirname "$0")" && pwd); W=${1:?usage: setup.sh <workdir>}; mkdir -p "$W/img" "$W/seg" "$W/vv/m"; G=https://github.com; F=https://raw.githubusercontent.com/google/fonts/main/ofl
cp "$D"/{eng.js,r.cjs,render.sh,tts.py,vox.py,mix.py,bgm.py,key.py,rig.py,rig.json} "$W/"; cp "$D"/parts/*.webp "$W/img/"; cp "$D"/sample/* "$W/"
cp "$D"/../corgi-sim/tools/trailer/audio/{sfx,dsp}.py "$W/"
command -v fluidsynth >/dev/null || { apt-get update -q >/dev/null; apt-get install -y -q fluidsynth fluid-soundfont-gm >/dev/null; }
python3 -m venv "$W/v"; cd "$W"
curl -fsSL -o NotoSansJP.ttf "$F/notosansjp/NotoSansJP%5Bwght%5D.ttf" & curl -fsSL -o Dela.ttf "$F/delagothicone/DelaGothicOne-Regular.ttf" &
cd vv; WHL=voicevox_core-0.16.3-cp310-abi3-manylinux_2_34_x86_64.whl
curl -fsSL -o README.txt $G/VOICEVOX/voicevox_vvm/releases/download/0.16.0/README.txt &
curl -fsSLO $G/VOICEVOX/voicevox_core/releases/download/0.16.3/$WHL &
(curl -fsSL $G/VOICEVOX/onnxruntime-builder/releases/download/voicevox_onnxruntime-1.17.3/voicevox_onnxruntime-linux-x64-1.17.3.tgz | tar xz) &
(curl -fsSL $G/r9y9/open_jtalk/releases/download/v1.11.1/open_jtalk_dic_utf_8-1.11.tar.gz | tar xz) &
for i in ${VVMS:-0 1 4 9 12 15}; do curl -fsSL -o m/$i.vvm $G/VOICEVOX/voicevox_vvm/releases/download/0.16.0/$i.vvm & done; wait
"$W/v/bin/pip" install -q ./$WHL numpy scipy soundfile pyloudnorm mido opencv-python-headless pillow
echo "ok: cd $W && v/bin/python tts.py S && node r.cjs s.html meta S_meta.json && v/bin/python mix.py S 120 && ./render.sh s.html S <コマ数> 4"
