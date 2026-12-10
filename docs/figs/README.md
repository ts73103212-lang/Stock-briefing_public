# 記事の図を Codex に描かせる（型X、2026-12-10 から日次・長文・週末の本番に使う）

> **2026-12-11 から、記事の主役の図は型V（`visual-figure-style.md`）。** 断面図・分解図・3D の「物」の絵は、Codex が**画像生成で部品として**描く
> （作業フォルダの `a{id}_f{n}{案}_p{k}/part.md`、`figreq --picks`。共通の注意は `codex-part-style.md`。出力は作図コードと同じく暗号化）。
> 部品の切り抜き・配置・名前と数字は視覚化担当が `note_pipeline/visual.py` で組む。
> 2026-12-10 の Codex の図はユーザーに「文字がごちゃごちゃして醜い」と評され、作り直した型V の図（`visual-examples/fuel_tanks_and_engines.py`）が採用された。
> 型X は任意になり、型V で描けない点の多いデータの図（ドットプロット・ヒートマップなど）に限って1記事1枚まで使う。型X を使うときは、依頼文でも**図の中の文字は名前と数字だけ、説明の行は入れない**と指示する。

棒グラフ・折れ線など決まった型（`note_pipeline/charts.py` の型A〜I）だけでは図の種類が少なく、読者が見慣れてしまうため、
**司令塔（進行役と各担当）は今までどおり記事を作り、型にない「目玉の図」の作図だけを Codex に投げる**。
2026-12-09 のドットプロット記事で試し、ドットプロット・ヘアチャート・銀行の断面図が実用の水準で描けた（ユーザー判断で本番化）。

- Codex は GitHub Actions（`manga_render.yml`、漫画と共用）の上で、matplotlib の作図コード `fig.py` を書いて実行し、
  出た PNG を自分で見て直す（画像生成は使わない。文字と数字が正確に出る）。共通の作図ルールは `codex-figure-style.md`（自動で前に付く）。
- Codex の使用量は、毎日の長文記事と朝マンガを描いても週の枠の約2割（2026-12-09 ユーザー確認）。**図の作り込み・描き直しは遠慮しなくてよい。**
  ただし描くのは1枚4〜5分かかり、漫画と同じ列に並ぶので、**時間の上限**（日次の手順書）は守る。

## 誰が何をするか

| 担当 | すること |
|---|---|
| 証券アナリスト | `figure_requests` に「目玉の図」の案（`type: "X"`、`idea`）を出す |
| 視覚化担当（note-viz） | モード「図の設計」で、型Xの依頼文 `brief.md` と、間に合わなかったときの代わりの図（`fallback`、型A〜I）を作る。モード「図の確認」で Codex の図を見て、直す点を `fix.md` に書くか採用する |
| 技術担当（note-tech） | 仕組みの断面図・構造図の中身（部品・つながり・数字）が正しいかを確かめる |
| 進行役 | 依頼の組み立て（`figreq`）と依頼・待機・取り出し（`fig_run.sh`）。全記事の図をまとめて1回で出す |
| PM | レビューで図の魅力と正確さを見て、直す点を note-viz に返す（日次は1回まで） |

## 作業フォルダ

```
$WORK/figs/codex/
  key.pem, pub.pem      暗号化の鍵（figreq が作る。秘密鍵はここから出さない。リポジトリに入れない）
  runs.txt              出した回（r1, r2 …）
  a1_f2/                記事1の図② （名前は a{記事id}_f{図番号}）
    brief.md            視覚化担当の依頼文（英語の指示＋日本語の表示文字列＋数字すべて）
    fix.md              次の回で送る描き直しの指示（送ると r{n}/fix.md に移る）
    r1/p.png r1/fig.py r1/codex.log   1回目の結果
    r2/…                描き直しの結果
```

採用した図は `figs/a{id}.json` に `{"type": "X", "title": "...", "src": "$WORK/figs/codex/a1_f2/r2/p.png", "alt": "...", "fallback": {型A〜I の spec}}` と書く。
`src` が無い（描けなかった・時間切れ）ときは、ビルドが自動で `fallback` を描く。

## 進行役のコマンド

```bash
# 依頼を組み立てる（まだ描いていない図と、fix.md がある図をまとめる。1回5枚まで。残りは次の回に回る）
.venv/bin/python -m manga_pipeline.figreq --dir $WORK/figs/codex --date $D --slot d --out $WORK/figs/codex/req.json
# 依頼・待機・取り出し（run_in_background で実行。最後の引数は打ち切りの時刻 HHMM）
bash manga_pipeline/fig_run.sh $WORK/figs/codex $WORK/figs/codex/req.json 1745
```

- `--slot`: 日次 `d`、日次の長文 `long`、週末の有料 `paid`。
- `fig_run.sh` の終了コード: 0＝全部描けた／1＝描けなかった図がある（描けた分は取り出し済み。次の回で送り直せる）／3＝打ち切りの時刻／4＝Codex の再ログインが必要（`docs/manga/README.md`）／5＝`gh` が使えない（GitHub MCP の `actions_run_trigger` で req.json の中身を出し、出す直前の時刻を `FIG_T0` に入れて `FIG_DISPATCHED=1` で呼び直すと、待機と取り出しだけ行う）。
- ほかの描画（漫画）が**順番待ち**の間は自動で待つ（GitHub は待っている run を1つしか残さないため、出すと相手を押し出す）。
  こちらが押し出されたら1回だけ出し直す。漫画と図は同じ列に並ぶので、**図の依頼と漫画の依頼を同時に出さない**（日次の手順書の順番どおりに）。

## Codex 側でしていること（`manga_pipeline/render.sh` の mode "code"）

- `codex exec -s workspace-write`（作業フォルダの中だけ書ける・ネットワークなし、推論の深さ high）。1枚15分まで、1回の依頼で合計30分まで（超えた図は描かずに「失敗」にする。次の回で送り直す）。
- フォントは Noto Sans JP（`FIG_FONT_REGULAR`/`FIG_FONT_BOLD`）。出力は 1920×1080。
- 公開リポジトリなので、図・コード・Codex のログは tar にまとめて依頼の公開鍵で暗号化し、ブランチ `manga` の `manga/fig/<日付>/<slot>/p{n}.png`（中身は暗号化した束）に置く。
  Actions のログにも Codex の出力を出さない。**依頼文そのものは workflow の入力として Actions の画面に残る**ので、記事の本文は依頼文に入れない（図に載せる文字と数字だけ）。
- 束を手で開くとき: `bash manga_pipeline/fig_open.sh <p1.png> <key.pem> <出力フォルダ>`
