# 記事の図を Codex に描かせる（track "fig"、試行 2026-12-09〜）

棒グラフ・折れ線など決まった型（`note_pipeline/charts.py` の型A〜I）だけでは図の種類が少ないため、
**司令塔（Claude の進行役）は今までどおり記事を作り、図の作図だけを Codex に投げる**ための仕組み。
ドットプロット、ヘアチャート（予想の道筋と実績）、仕組みの断面図など、型にない図を1枚ずつ設計して描かせる。

## 流れ

1. 司令塔が図の依頼文（英語の指示＋日本語の表示文字列＋数字すべて）を書く。数字は裏取り済みのものだけ。
2. 鍵を作る（依頼ごとでも、作業ごとに1組でもよい。**秘密鍵はスクラッチパッドだけに置き、リポジトリに入れない**）:
   ```bash
   openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out $W/fig_key.pem
   openssl pkey -in $W/fig_key.pem -pubout -out $W/fig_pub.pem
   ```
3. 依頼 JSON を作る:
   `{"date": "<今日>", "run_id": "r1", "track": "fig", "aspect": "fig", "slot": "a1", "pubkey": "<fig_pub.pem の中身>",
     "panels": [{"n": 1, "prompt": "<図1の依頼文>"}, {"n": 2, "prompt": "..."}]}`
   - 依頼文は1枚 12,000 字まで。`run_id` は r1〜r9（描き直しのたびに進める）。`refs` は付けない。
   - 共通の作図ルール（配色・文字サイズ・見出しの位置・自己チェックの手順）は `codex-figure-style.md` が自動で前に付く。
4. 漫画と同じワークフロー `manga_render.yml` を `workflow_dispatch` で起動する（手順は `docs/manga/note-manga-phase.md` 手順3と同じ）。
   ログイン情報は漫画と共用で、**同時に1つしか動かせない**。朝マンガ（20:05〜21:35）・note の漫画と重ならない時間に出す。
   待っている run は1つしか残らないので、ほかの描画が `queued` のときは出さない。
5. 結果はブランチ `manga` の `manga/fig/<日付>/<slot>/`。`status.json` は平文、`p{n}.png` は**暗号化した束**（PNG ではない）。
   ```bash
   git fetch -q origin manga && git archive FETCH_HEAD manga/fig/<日付>/<slot> | tar -x -C $W/figs_raw --strip-components=4
   bash manga_pipeline/fig_open.sh $W/figs_raw/p1.png $W/fig_key.pem $W/figs/1   # → p1.png, fig.py, codex.log
   ```
6. 司令塔が PNG を目で確かめ、直す点があれば依頼文に足して（前回の `fig.py` を添えて「これを直して」と頼むと早い）描き直す。
7. 採用した PNG は記事の `figures` に **型X** `{"type": "X", "title": "...", "src": "<PNG の絶対パス>", "alt": "..."}` で入れる。
   `note_pipeline.build` が 1920×1080 の JPEG にそろえて、ほかの図と同じように［図N：タイトル］の下に置く。

## Codex 側でしていること（`manga_pipeline/render.sh` の mode "code"）

- `codex exec -s workspace-write`（作業フォルダの中だけ書ける・ネットワークなし）で、`fig.py`（matplotlib）を書かせて実行させ、
  出た PNG を Codex 自身に画像で見せて、文字の重なり・はみ出し・数字の誤りを直させる（最大5回）。
- フォントは Noto Sans JP（`note_pipeline/fonts.py` が用意し、`FIG_FONT_REGULAR`/`FIG_FONT_BOLD` で渡す）。
- 公開リポジトリなので、図・コード・Codex のログは tar にまとめて依頼の公開鍵で暗号化し、Actions のログにも Codex の出力を出さない。
  ただし**依頼文そのものは workflow の入力として Actions の画面に残る**（漫画の場面プロンプトと同じ扱い）。記事の本文は依頼文に入れない。
