#!/bin/sh
# 強さを4つに分けて同時に測る。 tools/battle.sh 相手 戦数 [流儀の上書きjson]   例: ME=skilled,allin tools/battle.sh oni 160
cd "$(dirname "$0")/.." || exit 1; O=$(mktemp -d); n=$(( $2 / 4 ))
for w in 0 1 2 3; do npx vite-node tools/battle-sim.ts "$1" $((w * n)) $(((w + 1) * n)) ${3:+"$3"} > "$O/$w" & done; wait
echo "== $1 $3"; python3 tools/battle-sum.py "$O"/*; rm -r "$O"
