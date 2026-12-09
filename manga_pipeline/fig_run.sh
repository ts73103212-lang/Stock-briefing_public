#!/usr/bin/env bash
# fig_run.sh <codex作業フォルダ> <req.json> <打ち切り HHMM（JST）>
#
# 記事の図の依頼（python -m manga_pipeline.figreq が作った req.json と map.json）を Codex に出し、
# 終わるまで待って、図ごとのフォルダ <名前>/<run_id>/ に p.png・fig.py・codex.log を取り出す。docs/figs/README.md
#
# - 依頼は manga_render.yml（ref: main）。漫画とログインを共用するため、ほかの描画が「順番待ち（queued）」の間は出さない
#   （GitHub は待っている run を1つしか残さないので、出すと相手の依頼を押し出してしまう）。動いている（in_progress）だけなら出してよい。
# - こちらの依頼が後から来た依頼に押し出された（cancelled）ら、同じ依頼を1回だけ出し直す。
# - 終了コード: 0＝全部描けた、1＝描けなかった図がある（描けた分は取り出し済み）、3＝打ち切りの時刻、4＝Codex の再ログインが必要、
#   5＝gh が使えない（依頼を出していない）。5 のときは進行役が GitHub MCP の actions_run_trigger で req.json の中身を出し、
#   出す直前の時刻を FIG_T0 に入れて FIG_DISPATCHED=1 で呼び直す（待機と取り出しだけ行う。押し出しの検知と出し直しはしない）。
set -uo pipefail
DIR=${1:?usage: fig_run.sh <dir> <req.json> <HHMM>}
REQ=${2:?usage: fig_run.sh <dir> <req.json> <HHMM>}
LIMIT=${3:?usage: fig_run.sh <dir> <req.json> <HHMM>}
REPO_SLUG=${FIG_REPO:-ts73103212-lang/Stock-briefing_public}
HERE=$(cd "$(dirname "$0")" && pwd)
PY=${PYTHON:-python3}
MAP="$(dirname "$REQ")/map.json"
RUN_ID=$("$PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))["run_id"])' "$REQ")
DATE=$("$PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))["date"])' "$REQ")
SLOT=$("$PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))["slot"])' "$REQ")
runs() { gh api "repos/$REPO_SLUG/actions/workflows/manga_render.yml/runs?per_page=10" "$@"; }
late() { [ "$(TZ=Asia/Tokyo date +%H%M)" -ge "$LIMIT" ]; }

gh_ok() { gh api "repos/$REPO_SLUG" --jq .full_name >/dev/null 2>&1; }

dispatch() {
  if [ "${FIG_DISPATCHED:-0}" = 1 ]; then
    T0=${FIG_T0:?FIG_DISPATCHED=1 には FIG_T0（出す直前の時刻、例 2026-12-10T16:40:00+09:00）が要ります}
    T0Z=$(date -u -d "$T0" +%FT%TZ)
    echo "dispatched elsewhere: $RUN_ID at $T0"; return
  fi
  gh_ok || { echo "GH_UNAVAILABLE（actions_run_trigger で出して FIG_DISPATCHED=1 で呼び直す）"; exit 5; }
  until [ "$(runs --jq '[.workflow_runs[] | select(.status == "queued" or .status == "waiting" or .status == "pending")] | length' 2>/dev/null || echo 1)" = 0 ]; do
    late && { echo "TIMEOUT（順番待ちが空かない）"; exit 3; }
    sleep 30
  done
  T0=$(TZ=Asia/Tokyo date +%FT%T+09:00)
  T0Z=$(date -u +%FT%TZ)
  gh api -X POST "repos/$REPO_SLUG/actions/workflows/manga_render.yml/dispatches" -f ref=main \
    -f "inputs[request]=$(cat "$REQ")" >/dev/null || { echo "依頼を出せませんでした"; exit 1; }
  echo "dispatched $RUN_ID at $T0"
}

finished() {  # status.json がこの回の終わりを示していれば 0
  git fetch -q origin manga 2>/dev/null && git show "FETCH_HEAD:manga/fig/$DATE/$SLOT/status.json" 2>/dev/null \
    | "$PY" -c "import json,sys; s=json.load(sys.stdin); sys.exit(0 if s.get('run_id')==sys.argv[1] and s.get('finished_at','')>sys.argv[2] else 1)" "$RUN_ID" "$T0" 2>/dev/null
}

dispatch
grep -qx "$RUN_ID" "$DIR/runs.txt" 2>/dev/null || echo "$RUN_ID" >> "$DIR/runs.txt"
redone=0
START=$(date +%s)
until finished; do
  late && { echo "TIMEOUT（$LIMIT）"; exit 3; }
  if [ "${FIG_DISPATCHED:-0}" != 1 ] && [ $(( $(date +%s) - START )) -ge 600 ]; then
    # 10分たっても終わらない: 押し出されていないか見る（t0 より後に作られた run）
    mine=$(runs --jq "[.workflow_runs[] | select(.created_at >= \"$T0Z\")] | sort_by(.created_at) | .[0] | [.status, (.conclusion // \"\")] | @tsv" 2>/dev/null)
    case "$mine" in
      completed*cancelled*|"")
        if [ "$redone" = 0 ]; then echo "押し出されたので出し直します"; redone=1; dispatch; START=$(date +%s); continue
        else echo "出し直しても押し出されました"; exit 1; fi ;;
    esac
    START=$(( $(date +%s) - 300 ))   # 次は5分後に見る
  fi
  sleep 60
done

RAW=$(mktemp -d)
trap 'rm -rf "$RAW"' EXIT
git archive FETCH_HEAD "manga/fig/$DATE/$SLOT" | tar -x -C "$RAW" --strip-components=4
cat "$RAW/status.json"; echo
if "$PY" -c 'import json,sys; sys.exit(0 if json.load(open(sys.argv[1])).get("auth") == "ok" else 1)' "$RAW/status.json"; then :; else
  echo "Codex の再ログインが必要（docs/manga/README.md）"; exit 4
fi
"$PY" -c '
import json, sys
mp = json.load(open(sys.argv[1])); st = json.load(open(sys.argv[2]))["panels"]
for n, name in mp.items():
    print(n, name, st.get(n, "failed"), sep="\t")' "$MAP" "$RAW/status.json" > "$RAW/items.tsv" \
  || { echo "map.json と status.json を読めませんでした"; exit 1; }
[ -s "$RAW/items.tsv" ] || { echo "取り出す図がありません"; exit 1; }
rc=0
while IFS=$'\t' read -r n name state; do
  dest="$DIR/$name/$RUN_ID"
  if [ "$state" = ok ] && [ -f "$RAW/p$n.png" ]; then
    rm -rf "$dest" && mkdir -p "$dest"
    bash "$HERE/fig_open.sh" "$RAW/p$n.png" "$DIR/key.pem" "$RAW/open_$n" </dev/null && mv "$RAW/open_$n/p$n.png" "$dest/p.png" \
      && mv "$RAW/open_$n/fig.py" "$dest/fig.py" 2>/dev/null; mv "$RAW/open_$n/codex.log" "$dest/codex.log" 2>/dev/null
    [ -f "$DIR/$name/fix.md" ] && mv "$DIR/$name/fix.md" "$dest/fix.md"
    if [ -f "$dest/p.png" ]; then echo "$name: ok → $dest/p.png"; else echo "$name: 取り出せませんでした"; rc=1; fi
  else
    echo "$name: 描けませんでした（次の回でもう一度送れます）"; rc=1
  fi
done < "$RAW/items.tsv"
exit $rc
