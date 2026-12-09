#!/usr/bin/env bash
# fig_open.sh <p{n}.png（暗号化した束）> <秘密鍵.pem> <outdir>
#
# render.sh が記事の図（track "fig"）で置いた暗号化の束を開き、<outdir> に p{n}.png・fig.py・codex.log を出す。
# 秘密鍵は依頼した側（進行役のスクラッチパッド）だけが持つ。リポジトリには置かない。docs/figs/README.md
set -euo pipefail
BUNDLE=${1:?usage: fig_open.sh <bundle> <private.pem> <outdir>}
KEY=${2:?usage: fig_open.sh <bundle> <private.pem> <outdir>}
OUTDIR=${3:?usage: fig_open.sh <bundle> <private.pem> <outdir>}
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
tar -xf "$BUNDLE" -C "$T"
k=$(ls "$T"/*.key.enc)
d=$(ls "$T"/*.data.enc)
openssl pkeyutl -decrypt -inkey "$KEY" -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in "$k" -out "$T/key"
mkdir -p "$OUTDIR"
openssl enc -d -aes-256-cbc -pbkdf2 -pass "file:$T/key" -in "$d" | tar -xf - -C "$OUTDIR"
