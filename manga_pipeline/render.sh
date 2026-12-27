#!/usr/bin/env bash
# render.sh <jobs.json> <outdir>
#
# GitHub Actions（manga_render.yml）の中で、コマごとに `codex exec` を呼んで絵を描かせる。
# jobs.json は `python -m manga_pipeline.request` の出力（[{n, prompt, refs, out}]）。
# 出力: <outdir>/p{n}.png と <outdir>/status.json
#   大きさは job の aspect で決まる: square 1024x1024（既定）、wide 1920x1080（16:9）、sheet 1536x1024（3:2）。
#   どれも中央を縦横比に合わせて切り抜いてから大きさをそろえる（引き伸ばさない）。
#   {"date","run_id","finished_at","auth":"ok|expired","panels":{"1":"ok|failed",...}}
#   （"persist_failed" は、後段のワークフローの書き戻しステップが上書きする）
#
# Codex CLI 0.171.0 で確かめたこと（2026-11-24, `codex exec --help` / `codex features list`）:
#   - 参考画像: `-i, --image <FILE>...`（複数可）。値を貪欲に取るので `--image=<path>` の形で1つずつ渡し、
#     プロンプトは位置引数ではなく stdin で渡す。
#   - 画像生成: 機能フラグ `image_generation` は stable / 既定で有効。念のため `--enable image_generation` を付ける。
#     ツール名は `image_gen`（imagegen）。保存先を指定する引数は無い。
#   - 保存先: 生成画像は `$CODEX_HOME/generated_images/...` に保存される（既定の CODEX_HOME は ~/.codex）。
#     そこで、呼ぶ直前に目印ファイルを作り、それより新しい PNG のうち最新の1枚をそのコマの画像とする。
#
# 記事の図（job の mode が "code"。track "fig"、docs/figs/README.md）:
#   Codex に作図コード（fig.py）を書かせて実行させ、出た PNG を自分で見て直させる（画像生成は使わない）。
#   サンドボックスは workspace-write（作業フォルダの中だけ書ける・ネットワークなし）。
#   公開リポジトリなので、出力（PNG・fig.py・Codex のログ）は tar にまとめ、依頼の公開鍵で暗号化して
#   <outdir>/p{n}.png という名前で置く（中身は PNG ではなく暗号化した tar。ワークフローが p*.png を公開するため）。
#   ログには Codex の出力を出さない（図の文字やデータを公開ログに残さない）。
# 図の部品（job の mode が "part"）: 型V の図に貼る文字のない絵を画像生成で描かせ、同じく暗号化して置く。
#
# コマの絵のモデルと推論の強さ（2026-12-17〜）:
#   job に "model" / "reasoning_effort" があれば `-m <model>` と `-c model_reasoning_effort=<値>` を付ける
#   （Codex CLI 0.171.0 の `codex exec --help` で確認。無ければ何も付けず、Codex の既定で描く）。
#   実際に使われた値は Codex のログの先頭（"model: …" / "reasoning effort: …"）から読み、かかった秒数・生成された
#   画像の枚数と合わせて <outdir>/p{n}.json と status.json の "render" に残す（毎日の点検用。note-manga-phase.md）。
#
# 秘密情報を出さないため、コマンドのトレース（xtrace）は使わない。ログイン情報（auth.json）の中身にも触れない。
set -euo pipefail

JOBS=${1:?usage: render.sh <jobs.json> <outdir>}
OUT=${2:?usage: render.sh <jobs.json> <outdir>}
PY=${PYTHON:-python3}
export CODEX_HOME=${CODEX_HOME:-$HOME/.codex}
GEN="$CODEX_HOME/generated_images"
PANEL_TIMEOUT=${PANEL_TIMEOUT:-900}
FIG_TIMEOUT=${FIG_TIMEOUT:-900}
FIG_BUDGET=${FIG_BUDGET:-1800}   # 図の合計の持ち時間（秒）。ワークフローの 40 分に収めるため、超えたら残りは描かない
START_ALL=$(date +%s)
REPO=$(cd "$(dirname "$0")/.." && pwd)

mkdir -p "$OUT" "$GEN"
WORK=$(mktemp -d)
RESULTS="$WORK/results.txt"
: > "$RESULTS"
auth=ok

count=$("$PY" -c 'import json,sys; print(len(json.load(open(sys.argv[1]))))' "$JOBS")

job_field() {  # job_field <index> <field>  -> 値（refs は1行に1つ）
  "$PY" - "$JOBS" "$1" "$2" <<'PY'
import json, sys
job = json.load(open(sys.argv[1]))[int(sys.argv[2])]
v = job.get(sys.argv[3], {"aspect": "square", "mode": "image"}.get(sys.argv[3]))
if v is None:
    raise KeyError(sys.argv[3])
print("\n".join(v) if isinstance(v, list) else v)
PY
}

job_opt() {  # job_opt <index> <field>  -> 値（無ければ空）
  "$PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))[int(sys.argv[2])].get(sys.argv[3]) or "")' "$JOBS" "$1" "$2"
}

# 描画の記録: record_panel <n> <log> <秒> <画像の枚数> <結果> <依頼のモデル> <依頼の推論の強さ>
# $WORK/render_<n>.json に書く（成功したコマは $OUT/p<n>.json にも写す）
record_panel() {
  "$PY" - "$@" "$WORK" <<'PY'
import json, os, re, sys
n, log, secs, images, result, req_model, req_effort, work = sys.argv[1:9]
head = open(log, errors="replace").read(4000) if os.path.exists(log) else ""
def hdr(key):
    m = re.search(rf"^{key}: (.+)$", head, re.M)
    return m.group(1).strip() if m else None
rec = {"n": int(n), "run_id": os.environ.get("MANGA_RUN_ID", ""), "result": result,
       "model": hdr("model"), "reasoning_effort": hdr("reasoning effort"),
       "requested": {"model": req_model or None, "reasoning_effort": req_effort or None},
       "secs": int(secs), "images": int(images)}
json.dump(rec, open(os.path.join(work, f"render_{n}.json"), "w"), ensure_ascii=False)
print(f"panel {n}: model={rec['model']} effort={rec['reasoning_effort']} secs={rec['secs']} images={rec['images']} {result}")
PY
}

is_login_error() {  # is_login_error <log>
  grep -qiE '\b401\b|unauthori[sz]ed|log ?in|refresh[ _]token|token.{0,20}expired' "$1"
}

# 記事の図: 作図コードを書かせて実行させる。成功したら暗号化した束を $OUT/<out_name> に置く
render_code_job() {  # render_code_job <index> <n> <out_name>
  local i=$1 n=$2 out_name=$3
  local jd="$WORK/fig_$n" log="$WORK/codex_$n.log"
  if [ $(( $(date +%s) - START_ALL )) -ge "$FIG_BUDGET" ]; then
    echo "figure $n: skipped (time budget used up; send it again in the next run)" >&2
    echo "$n failed" >> "$RESULTS"
    return
  fi
  mkdir -p "$jd/.mpl"
  {
    job_field "$i" prompt
    echo
    echo "Output file: p$n.png (in the current directory)."
  } > "$WORK/prompt_$n.txt"
  job_field "$i" pubkey > "$WORK/pub_$n.pem"
  echo "::group::figure $n"
  set +e
  MPLCONFIGDIR="$jd/.mpl" FIG_FONT_REGULAR="$FONT_REGULAR" FIG_FONT_BOLD="$FONT_BOLD" \
    timeout "$FIG_TIMEOUT" codex exec --skip-git-repo-check -s workspace-write -C "$jd" --color never \
    -c model_reasoning_effort=high < "$WORK/prompt_$n.txt" > "$log" 2>&1
  local rc=$?
  set -e
  echo "codex exited $rc (log is kept in the encrypted bundle only)"
  echo "::endgroup::"
  if [ "$rc" -ne 0 ] && is_login_error "$log"; then
    echo "figure $n: login error -> auth=expired" >&2
    auth=expired
    echo "$n failed" >> "$RESULTS"
    return
  fi
  if [ ! -f "$jd/p$n.png" ]; then
    echo "figure $n: codex exited $rc without p$n.png" >&2
    echo "$n failed" >> "$RESULTS"
    return
  fi
  # 1920x1080 にそろえる（縦横比が違えば背景色で余白を足す。切り抜かない）
  if ! "$PY" - "$jd/p$n.png" <<'PY'
import sys
from PIL import Image
W, H = 1920, 1080
with Image.open(sys.argv[1]) as im:
    im = im.convert("RGB")
    if im.size != (W, H):
        s = min(W / im.width, H / im.height)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        bg = Image.new("RGB", (W, H), (0xFA, 0xF8, 0xF3))
        bg.paste(im, ((W - im.width) // 2, (H - im.height) // 2))
        im = bg
    im.save(sys.argv[1], "PNG")
PY
  then
    echo "figure $n: not a readable image" >&2
    echo "$n failed" >> "$RESULTS"
    return
  fi
  encrypt_bundle "$n" "$out_name" "$jd" "$log"
}

# 出力（p{n}.png・fig.py・Codex のログ）を tar にまとめ、依頼の公開鍵で暗号化して $OUT/<out_name> に置く
encrypt_bundle() {  # encrypt_bundle <n> <out_name> <作業フォルダ> <log>
  local n=$1 out_name=$2 jd=$3 log=$4
  local b="$WORK/bundle_$n"
  mkdir -p "$b"
  cp "$jd/p$n.png" "$b/"
  cp "$log" "$b/codex.log"
  [ -f "$jd/fig.py" ] && cp "$jd/fig.py" "$b/fig.py"
  tar -cf "$WORK/plain_$n.tar" -C "$b" .
  openssl rand -hex 32 > "$WORK/key_$n"
  openssl enc -aes-256-cbc -pbkdf2 -salt -pass "file:$WORK/key_$n" -in "$WORK/plain_$n.tar" -out "$b.data.enc"
  openssl pkeyutl -encrypt -pubin -inkey "$WORK/pub_$n.pem" -pkeyopt rsa_padding_mode:oaep \
    -pkeyopt rsa_oaep_md:sha256 -in "$WORK/key_$n" -out "$b.key.enc"
  rm -f "$WORK/key_$n" "$WORK/plain_$n.tar"
  tar -cf "$OUT/$out_name" -C "$WORK" "bundle_$n.key.enc" "bundle_$n.data.enc"
  echo "$n ok" >> "$RESULTS"
}

# 図の部品: 文字のない絵（断面図・分解図・3D の物）を画像生成で1枚描かせる。大きさは生成されたまま（切り抜かない）。
# 型V の図に視覚化担当が貼り込む（docs/figs/visual-figure-style.md）。出力は作図コードと同じく暗号化する。
render_part_job() {  # render_part_job <index> <n> <out_name>
  local i=$1 n=$2 out_name=$3
  local jd="$WORK/fig_$n" log="$WORK/codex_$n.log"
  if [ $(( $(date +%s) - START_ALL )) -ge "$FIG_BUDGET" ]; then
    echo "part $n: skipped (time budget used up; send it again in the next run)" >&2
    echo "$n failed" >> "$RESULTS"
    return
  fi
  mkdir -p "$jd"
  {
    echo "Generate exactly ONE image with the built-in image generation tool."
    echo "Do not run shell commands and do not write any files; just generate the image."
    echo
    job_field "$i" prompt
  } > "$WORK/prompt_$n.txt"
  job_field "$i" pubkey > "$WORK/pub_$n.pem"
  local marker="$WORK/marker_$n"
  touch "$marker"
  echo "::group::part $n"
  set +e
  timeout "$PANEL_TIMEOUT" codex exec --skip-git-repo-check --enable image_generation \
    -s read-only -C "$jd" --color never < "$WORK/prompt_$n.txt" > "$log" 2>&1
  local rc=$?
  set -e
  echo "codex exited $rc (log is kept in the encrypted bundle only)"
  echo "::endgroup::"
  if [ "$rc" -ne 0 ]; then
    if is_login_error "$log"; then
      echo "part $n: login error -> auth=expired" >&2
      auth=expired
    fi
    echo "$n failed" >> "$RESULTS"
    return
  fi
  local newest
  newest=$(find "$GEN" -type f -name '*.png' -newer "$marker" -printf '%T@ %p\n' 2>/dev/null \
           | sort -n | tail -n 1 | cut -d' ' -f2-)
  if [ -z "$newest" ] || ! "$PY" - "$newest" "$jd/p$n.png" <<'PY'
import sys
from PIL import Image
with Image.open(sys.argv[1]) as im:
    im.convert("RGB").save(sys.argv[2], "PNG")
PY
  then
    echo "part $n: no readable generated image" >&2
    echo "$n failed" >> "$RESULTS"
    return
  fi
  encrypt_bundle "$n" "$out_name" "$jd" "$log"
}

FONT_REGULAR="" FONT_BOLD=""
if "$PY" -c 'import json,sys; sys.exit(0 if any(j.get("mode") == "code" for j in json.load(open(sys.argv[1]))) else 1)' "$JOBS"; then
  fonts=$(cd "$REPO" && "$PY" -c 'from note_pipeline import fonts; p = fonts.ensure_fonts(); print(p["regular"]); print(p["bold"])')
  FONT_REGULAR=$(sed -n 1p <<< "$fonts")
  FONT_BOLD=$(sed -n 2p <<< "$fonts")
fi

for ((i = 0; i < count; i++)); do
  n=$(job_field "$i" n)
  out_name=$(job_field "$i" out)
  aspect=$(job_field "$i" aspect)
  mode=$(job_field "$i" mode)
  if [ "$auth" != ok ]; then
    echo "$n failed" >> "$RESULTS"
    continue
  fi
  if [ "$mode" = code ]; then
    render_code_job "$i" "$n" "$out_name"
    continue
  fi
  if [ "$mode" = part ]; then
    render_part_job "$i" "$n" "$out_name"
    continue
  fi

  {
    echo "Generate exactly ONE image with the built-in image generation tool."
    echo "Use the attached images as character reference sheets for the characters in the scene."
    echo "Do not run shell commands and do not write any files; just generate the image."
    echo
    job_field "$i" prompt
  } > "$WORK/prompt_$n.txt"

  img_args=()
  while IFS= read -r ref; do
    [ -n "$ref" ] && img_args+=("--image=$ref")
  done < <(job_field "$i" refs)

  req_model=$(job_opt "$i" model)
  req_effort=$(job_opt "$i" reasoning_effort)
  model_args=()
  [ -n "$req_model" ] && model_args+=(-m "$req_model")
  [ -n "$req_effort" ] && model_args+=(-c "model_reasoning_effort=$req_effort")

  marker="$WORK/marker_$n"
  touch "$marker"
  log="$WORK/codex_$n.log"
  echo "::group::panel $n"
  t_start=$(date +%s)
  set +e
  timeout "$PANEL_TIMEOUT" codex exec --skip-git-repo-check --enable image_generation \
    -s read-only -C "$WORK" --color never "${model_args[@]}" "${img_args[@]}" < "$WORK/prompt_$n.txt" > "$log" 2>&1
  rc=$?
  set -e
  secs=$(( $(date +%s) - t_start ))
  tail -n 30 "$log" || true
  echo "::endgroup::"
  n_images=$(find "$GEN" -type f -name '*.png' -newer "$marker" 2>/dev/null | wc -l)

  if [ "$rc" -ne 0 ]; then
    if is_login_error "$log"; then
      echo "panel $n: login error -> auth=expired" >&2
      auth=expired
    else
      echo "panel $n: codex exited $rc" >&2
    fi
    record_panel "$n" "$log" "$secs" "$n_images" failed "$req_model" "$req_effort" || true
    echo "$n failed" >> "$RESULTS"
    continue
  fi

  newest=$(find "$GEN" -type f -name '*.png' -newer "$marker" -printf '%T@ %p\n' 2>/dev/null \
           | sort -n | tail -n 1 | cut -d' ' -f2-)
  if [ -z "$newest" ]; then
    echo "panel $n: no generated image found under $GEN" >&2
    record_panel "$n" "$log" "$secs" "$n_images" failed "$req_model" "$req_effort" || true
    echo "$n failed" >> "$RESULTS"
    continue
  fi

  # aspect の大きさにそろえる（縦横比が違えば中央を切り抜く）
  if "$PY" - "$newest" "$OUT/$out_name" "$aspect" <<'PY'
import sys
from PIL import Image
if sys.argv[3] == "raw":   # 動画の部品は切り抜かず、描かれた大きさのまま残す
    with Image.open(sys.argv[1]) as im:
        im.convert("RGB").save(sys.argv[2], "PNG")
    sys.exit(0)
W, H = {"square": (1024, 1024), "wide": (1920, 1080), "sheet": (1536, 1024)}[sys.argv[3]]
with Image.open(sys.argv[1]) as im:
    im = im.convert("RGB")
    w, h = im.size
    if w * H > h * W:          # 横に長すぎる → 左右を切る
        cw, ch = round(h * W / H), h
    else:                      # 縦に長すぎる → 上下を切る
        cw, ch = w, round(w * H / W)
    left, top = (w - cw) // 2, (h - ch) // 2
    im = im.crop((left, top, left + cw, top + ch))
    im.resize((W, H), Image.LANCZOS).save(sys.argv[2], "PNG")
PY
  then
    record_panel "$n" "$log" "$secs" "$n_images" ok "$req_model" "$req_effort" || true
    [ -f "$WORK/render_$n.json" ] && cp "$WORK/render_$n.json" "$OUT/p$n.json"
    echo "$n ok" >> "$RESULTS"
  else
    echo "panel $n: could not convert $newest" >&2
    record_panel "$n" "$log" "$secs" "$n_images" failed "$req_model" "$req_effort" || true
    echo "$n failed" >> "$RESULTS"
  fi
done

"$PY" - "$RESULTS" "$OUT/status.json" "$auth" "$WORK" <<'PY'
import json, os, sys
from datetime import datetime, timedelta, timezone
panels, render = {}, {}
for line in open(sys.argv[1]):
    n, res = line.split()
    panels[n] = res
    rec = os.path.join(sys.argv[4], f"render_{n}.json")
    if os.path.exists(rec):
        r = json.load(open(rec))
        render[n] = {k: r[k] for k in ("model", "reasoning_effort", "secs", "images")}
status = {
    "date": os.environ.get("MANGA_DATE", ""),
    "run_id": os.environ.get("MANGA_RUN_ID", ""),
    "finished_at": datetime.now(timezone(timedelta(hours=9))).isoformat(timespec="seconds"),
    "auth": sys.argv[3],
    "panels": panels,
}
if render:   # コマの絵だけ（記事の図には無い）
    status["render"] = render
json.dump(status, open(sys.argv[2], "w"), ensure_ascii=False, indent=1)
print(json.dumps(status))
PY

rm -rf "$WORK"
[ "$auth" = ok ] || exit 1
# 失敗したコマが1つでもあれば終了コード1（ワークフローの後段は if: always() で動く）
"$PY" -c 'import json,sys; sys.exit(0 if all(v == "ok" for v in json.load(open(sys.argv[1]))["panels"].values()) else 1)' "$OUT/status.json"
