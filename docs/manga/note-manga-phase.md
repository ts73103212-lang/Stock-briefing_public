# note 冒頭マンガのフェーズ（日次・有料の共通手順）

> 日次（`docs/note-pipeline/daily-task-prompt.md` フェーズ7.5、長文はフェーズ9）と有料（`weekly-paid-prompt.md` フェーズ4.5）の進行役が読む。
> 設計書: `docs/superpowers/specs/2026-11-29-note-manga-design.md`

| | 日次（選ばれた通常記事すべて。最大3本） | 日次の長文（有料） | 週末の有料 |
|---|---|---|---|
| コマ数 | 6（画像3枚） | 8（画像4枚） | 8（画像4枚） |
| `"slot"`（置き場所） | `a{id}`（例 `a1`） | `long` | `paid` |
| 描き直し | 記事ごとに2回（r2・r3）・合わせて6コマまで | 2回（r2・r3）・合わせて8コマまで | 3回（r2〜r4）・合わせて12コマまで |
| 打ち切り（`LIMIT`） | **18:30**（`1830`。通知は 18:40 まで） | **20:20**（`2020`。通知は 20:30 まで） | なし（`2359`） |
| PM の `revise` | 使わない | 使わない | 1回まで |

- 打ち切りの時刻までに組版が終わっていなければ、漫画なしで納品する。記事の納品を漫画のために遅らせない。
  日次で複数の記事に描くときは、打ち切りに間に合わなかった記事だけを漫画なしにする（間に合った記事の漫画は付ける）。
- 置き場所はブランチ `manga` の **`manga/note/<日付>/<slot>/`**。同じ日に描く記事どうしでコマが混ざらないよう、記事ごとに分ける。

- 台本・セリフ・完成画像はリポジトリに書かない・コミットしない（公開リポジトリ）。作業は `$WORK/manga/a{id}/`。
- 対象は `plan.json` で `"manga"` が付いた記事だけ。その記事が見送り（drop）なら、このフェーズは飛ばす。
- 開始時に `date '+%H:%M フェーズ漫画' >> $WORK/timeline.txt`。日次は各手順の前に時刻を見て、打ち切りの時刻を過ぎていたら打ち切る。

### 日次で複数の記事に描くとき（2026-12-17〜）

2026-12-17 のユーザー判断で、日次は**ユーザーが選んだ通常記事すべて**（自由記述の通常記事も含む。最大3本）に6コマの漫画を付ける（それまでは1本目だけ）。
描画（GitHub Actions）は1本ずつ順番に動き、1本（6コマ）で8〜10分かかる。そのため打ち切りを 18:30 に延ばした。

- 手順1・2（台本・PM の漫画レビュー）は、記事ごとに**同じメッセージで並列に**起動する（作業場所は記事ごとに `$WORK/manga/a{id}/`）。
- 手順3の依頼は記事ごとに1つずつ、id の順に出す。手順3の「順番待ちの run が無いことを確かめる」ループが、前の依頼が動き出すまで待つ（GitHub は待っている run を1つしか残さないので、2つ続けて出すと前のほうが押し出される）。
- **全記事の `r1` を先に出す。** 描き直し（`r2` 以降）は、全記事の `r1` を出し終えてから出す（どの記事にも、まず1回は漫画が付くように）。
- 手順4の待ちは、記事ごとに `SLOT` と `A` を変えて `run_in_background` で並べて走らせる。戻ってきた記事から手順5・6に進む。
- 描き直しの回数の上限（記事ごとに2回・6コマ）と時間の上限（**18:10** を過ぎたら新しい描き直しを出さない）は、記事ごとに同じに見る。
- 図の描き直し（型X・部品）とも Codex の列を共用する。漫画の `r1` を優先し、図の依頼は漫画の依頼が動き出した後に出す（`daily-task-prompt.md` フェーズ7a）。

## 1. 台本（note-manga）

- `note-manga`（記事id、コマ数、slot）を起動する → `$WORK/manga/a{id}/script.json`・`request.json`・`map.md`。
- 検証する（エラーなら note-manga に1回だけ直させる。日次でまたエラーなら漫画なし）:
  ```bash
  .venv/bin/python -m manga_pipeline.request --request-file $WORK/manga/a{id}/request.json --repo . --out $WORK/manga/a{id}/jobs.json --track note --aspect wide
  .venv/bin/python -c "import json,sys; from manga_pipeline.compose_note import _validate, _layout, _Fonts; s=json.load(open(sys.argv[1])); f=_Fonts(); [_layout(p, f) for p in _validate(s)]" $WORK/manga/a{id}/script.json
  ```

## 2. PM の漫画レビュー（台本）

- `note-pm`（モード: 漫画レビュー、記事id）→ `$WORK/manga/a{id}/review.json`。
- `drop` → 漫画なし。`revise`（週末の有料のみ）→ note-manga に直させて、もう一度レビュー。
- PM が `script.json` を直したら（日次は PM が自分で直して `approve` にする）、**手順1の検証をもう一度走らせる**。
  配置の誤りは組版まで分からないので、描画の時間を使う前にここで見つける。エラーなら直せる範囲で `x`・`y` や改行を直す（日次で直せなければ漫画なし）。

## 3. 描画を依頼する

- **依頼の前に、順番待ちの run が無いことを確かめる**（2026-12-10〜、記事の図（`docs/figs/README.md`）も同じワークフローを使う。GitHub は待っている run を1つしか残さないので、順番待ちがあるときに出すと相手を押し出す）。動いている（`in_progress`）run だけなら出してよい:
  `until [ "$(gh api 'repos/ts73103212-lang/Stock-briefing_public/actions/workflows/manga_render.yml/runs?per_page=10' --jq '[.workflow_runs[] | select(.status == "queued")] | length')" = 0 ]; do sleep 30; done`
- 依頼の**直前に** `TZ=Asia/Tokyo date +%FT%T+09:00 > $WORK/manga/a{id}/t0_<run_id>`。
- GitHub MCP の `actions_run_trigger`：`method: run_workflow`、`owner: ts73103212-lang`、`repo: Stock-briefing_public`、`workflow_id: manga_render.yml`、`ref: main`、
  `inputs: {"request": "<request.json を1行の文字列にしたもの>"}`。
  request は `"track": "note"`, `"aspect": "wide"`, `"slot": "<上の表>"`, `"date": "<今日>"`, `"run_id": "r1"`（描き直しは r2〜r4）。
- 使えない場合（ツールが無い）は、下の `gh api` を使う。
  **GitHub MCP のツールが無いとき（組み込みの GitHub MCP は廃止されることがある）は `gh api` で同じことをする**（`gh` は認証済み）:
  ```bash
  # 依頼（REQ は request.json のパス）
  gh api -X POST repos/ts73103212-lang/Stock-briefing_public/actions/workflows/manga_render.yml/dispatches \
    -f ref=main -f "inputs[request]=$(.venv/bin/python -c 'import json,sys; print(json.dumps(json.load(open(sys.argv[1])), ensure_ascii=False))' "$REQ")"
  # 状態の確認（CHECK のとき）
  gh api 'repos/ts73103212-lang/Stock-briefing_public/actions/workflows/manga_render.yml/runs?per_page=5' \
    --jq '.workflow_runs[] | [.created_at, .status, .conclusion] | @tsv'
  ```
  `gh` も使えなければ、朝マンガの手順書 `docs/manga/evening-task-prompt.md` フェーズ0 と同じやり方で GitHub を使えるようにする。それでもダメなら漫画なし。

## 4. 完了を待つ

Bash を `run_in_background` で実行し、終わりの通知を待つ。置き場所は **`manga/note/<日付>/<slot>/`**（朝マンガの `manga/<日付>/` とは別）。
`LIMIT` と `SLOT` は上の表のとおり。

```bash
D=$(TZ=Asia/Tokyo date +%F); RUN_ID=r1; SLOT=a{id}; A=$WORK/manga/a{id}; T0=$(cat $A/t0_$RUN_ID); LIMIT=1830
START=$(date +%s)
until git fetch -q origin manga 2>/dev/null && git show FETCH_HEAD:manga/note/$D/$SLOT/status.json 2>/dev/null \
  | .venv/bin/python -c "import json,sys; s=json.load(sys.stdin); sys.exit(0 if s.get('run_id')==sys.argv[1] and s.get('finished_at','')>sys.argv[2] else 1)" "$RUN_ID" "$T0"; do
  [ "$(TZ=Asia/Tokyo date +%H%M)" -ge $LIMIT ] && { echo TIMEOUT; exit 1; }
  [ $(( $(date +%s) - START )) -ge 900 ] && { echo CHECK; exit 2; }
  sleep 60
done
rm -rf $A/panels && mkdir -p $A/panels && git archive FETCH_HEAD manga/note/$D/$SLOT | tar -x -C $A/panels --strip-components=4
cat $A/panels/status.json
```

- `TIMEOUT` → 漫画なし（理由「時間切れ」）。
- `CHECK`（15分たっても終わらない）→ GitHub MCP の `actions_list`（`method: list_workflow_runs`、`resource_id: manga_render.yml`、`perPage: 5`）で、
  t0 より後に作られた run を見る。
  - `queued` / `in_progress` → ほかの描画（朝マンガ・別の記事）の順番待ち。同じコマンドをもう一度待つ。
  - `completed` で `conclusion` が `cancelled`、または t0 より後の run が無い → 順番待ちの間に後から来た依頼に押し出された
    （GitHub は待っている run を1つしか残さない）。**同じ request をもう一度依頼し**（t0 を取り直す）、手順4に戻る。出し直しは1回まで。
- `auth` が `expired` / `persist_failed` → 漫画なし（理由「Codex の再ログインが必要。docs/manga/README.md」）。

## 5. 確認・描き直し

コマ画像（`$A/panels/p{n}.png`、1920×1080）を Read で見て、朝マンガ設計 §7.4 の1〜5に当たるコマを描き直す。加えて:

6. 背景が途中で途切れて、何もない壁が広く残っている（部屋が左右いっぱいに続いていない。2026-12-10 からカードは使わないので、空きは要らない）
7. 人物の身長の関係が大きく崩れている（ミライ・ダイスケ先輩 ＞ コーギー先生 ≧ クロ。少しの差は採用）
8. 背景が `"setting"` と明らかに別の場所（オフィスの回に屋外、など）。明るさや小物の違いは採用

- 絵を見たら、吹き出しの `x`（話者の横位置）を**実際に描かれた人物の位置**に合わせて `script.json` を直す（場面プロンプトの左右とずれることがある）。
- すぐに組版を試して（手順6）、`warnings` が出たコマも描き直しの対象にする（人物に掛けずに吹き出しを置ける場所が無い＝人物が大きい・近い・頭が高い）。
  そのコマは場面プロンプトに「draw the characters smaller and further back; no character reaches into the upper 40% of the panel (keep drawing the room there)」と足す。
- 描き直すコマだけを `panels` に入れ、場面プロンプトに直す点を英語で足して、手順3から（`run_id` を進める）。
- 上限（上の表）を超えたら、軽い問題（5・7・8）は採用、6 は吹き出しが人物に掛からなければ採用する。重い問題（1〜3）が残れば漫画なし。
  `warnings` の扱いは次の「重なりの警告が残ったときの決まり」に従う。

### 重なりの警告（`warnings`）が残ったときの決まり（2026-12-09 ユーザー判断）

**時間と描き直しの回数が残っている間は、`warnings` が1つでも残った漫画を採用してはいけない。**
2026-12-09 の日次では、打ち切りまで72分あり、描き直しも2コマ分残っていた。それなのに、吹き出しを手で動かしただけで警告が残ったまま採用し、人物に吹き出しが重なった漫画が納品された。

- `warnings` が出たら、まず `script.json` の `x`・`y`・改行を直して組み直してよい。ただし、組み直した結果 `warnings` が**消えた**ときだけ採用する。
  `"fixed": true` で手置きにしても、警告の判定はそのまま効く。警告が消えないなら、手置きで済ませず、そのコマを描き直す（手順5）。
- 次のどちらかに当たるときだけ「上限に来た」とする:
  - **回数の上限**：描き直しの回数か、描き直せるコマ数（上の表）を使い切った。残りのコマ数が警告のコマ数より少ないときは、`busy` の大きいコマから描き直せる分だけ描き直す。そのあとは上限とする。
  - **時間の上限**：今から描き直すと打ち切り（`LIMIT`）に間に合わない。目安は打ち切りの20分前で、日次は **18:10**、日次の長文は **20:00** を過ぎたら新しい描き直しを出さない。週末の有料には打ち切りが無いので、回数の上限だけを見る。
- **上限に来たら、そのときの最後の組版（`$A/out/`）をそのまま採用して納品する。** 警告が残っていることだけを理由に、漫画なしにはしない。
  描き直しが打ち切りまでに戻らなかったときも、前の回の組版が `$A/out/` にあれば、それを採用する（新しい組版が成功するまで `$A/out/` を消さない）。
- 警告が残ったまま採用したときは、通知の漫画の行に重なりの残っているコマを書く（例 `漫画：①に6コマ（描き直し2回・6コマ／重なり残り：3,4コマ）`）。コマ番号は次で出す:
  ```bash
  .venv/bin/python -c "import json,sys; w=json.load(open(sys.argv[1]))['warnings']; print(','.join(str(n) for n in sorted({x['panel'] for x in w})))" $A/out/manga.json
  ```
  何も出なければ、重なりの残りは無い（通知に書かない）。

### 描画の設定と点検（2026-12-17〜）

コマの絵を描く Codex のモデルと推論の強さは、`manga_pipeline/request.py` の `IMAGE_DEFAULTS["note"]` で決まる。
**2026-12-17 から `gpt-6.3-astra`・推論の強さ `medium`**（ユーザー判断。比較で時間・失敗・重なりは変わらず、背景の描き込みとコマのそろい方が少し上だった）。
`{}` にすると何も指定せず Codex の既定で描く（2026-12-15〜の既定は `gpt-6.3-astra`・推論の強さ `none`）。
毎日の依頼（`request.json`）には `"model"`・`"reasoning_effort"` を**書かない**（書くと既定より優先される。比べるときだけ、test 系の slot で使う）。

Actions は、実際に使われたモデル・推論の強さ（Codex のログの先頭から読む）、1コマにかかった秒数、生成された画像の枚数を `p{n}.json` と `status.json` の `"render"` に残す。
依頼ごとの `status.json` は `runs.jsonl` に1行ずつ足していく（描き直し・失敗の履歴）。組版はそれぞれを `manga.json` の `"render"`・`"runs"` に写す。

**納品ページの制作メモ（2026-12-17 ユーザー指示）：** 納品のビルドが、記事ごとに「漫画の制作メモ」（描画の設定、依頼ごとの成功・失敗、描き直しの回数とコマ、コマごとのモデル・推論の強さ・秒数・生成枚数、下の目安を超えたもの）を出す。
目安を超えたものがあれば開いた状態で出るので、ユーザーは納品ページで毎回確かめられる。本文の外に置くので、本文のコピーには入らない。
材料は `$A/out/manga.json`（採用したとき）か `$A/panels/`（漫画なしにしたとき。`runs.jsonl`・`p{n}.json`）なので、**漫画なしにするときも `$A/panels/` は消さない**（消すのは `$A/out/` だけ）。
組版（手順6）のあとで、次を出して見る:

```bash
.venv/bin/python -c "import json,sys; m=json.load(open(sys.argv[1])); r=m.get('render') or {}; [print(n, (v or {}).get('run_id'), (v or {}).get('model'), (v or {}).get('reasoning_effort'), (v or {}).get('secs'), (v or {}).get('images')) for n, v in sorted(r.items(), key=lambda kv: int(kv[0]))]" $A/out/manga.json
```

- **設定の確認：** モデルと推論の強さが、どのコマも `IMAGE_DEFAULTS["note"]` のとおり（`{}` の日は Codex の既定のとおり）か。違うコマがあれば、通知の漫画の行に `／描画：3コマが gpt-x・none` のように書く（描き直しはしない）。`null` のコマ（記録が無い）も同じく書く。
- **目視の確認（手順5の1〜8に加えて）：**
  9. 人物が小さく全身で、頭が上 40% に入っていない（共通文の指示どおり）
  10. 背景が上の端まで描き込まれ、`"setting"` の部屋らしい物（窓・棚・植物など）がある
  11. 前のコマと同じ部屋・明るさで、人物の服・色・顔が設定画どおりにそろっている
- **時間と失敗の目安：** 1コマ **240秒**を超えたコマ、`images` が 2 以上（Codex が描き直した）のコマ、`failed` になったコマがあれば、通知の漫画の行に書く（例 `／描画：遅い 3コマ（310秒）`）。その日の扱いは変えない（打ち切りの時刻と描き直しの上限は手順5のとおり）。
  2日続けて書くことがあった、または1日の描画（`run` の開始から終了まで）が 6コマで **20分**、8コマで **27分**を超えた（ワークフローの持ち時間 40 分の約3分の2）ときは、ユーザーに報告して、設定を戻すかを決めてもらう（戻し方は下の「戻し方（描画の設定）」）。

## 6. 組版

```bash
.venv/bin/python -m manga_pipeline.compose_note --script $A/script.json --panels $A/panels --out $A/out
```

- 組版は、絵から**人物（キャラクター）を切り出し**（`manga_pipeline/figure_mask.py`）、**吹き出しを人物に掛からない場所へ自動で寄せる**（2026-12-16〜）。
  背景（窓・街並み・棚など）には重なってよい。台本の `x`・`y` に近い場所のうち、吹き出しと尻尾が人物に掛からない所を選ぶ（尻尾は話者の方向を短く指すだけ。吹き出しの枠と塗りは話者ごとに色分けするので、尻尾が話者に届かなくても誰のセリフか分かる）。
  初回だけ切り出しのモデル（約170MB）をダウンロードする（1〜2分。`requirements-note.txt` の `onnxruntime` が要る）。1コマ数秒かかる。
  セリフの中の `**…**` は、同じ大きさの黒の太字に下線が付く（要の数字の強調。1コマ2か所まで）。台本ではカードを使わない（2026-12-10）。
  寄せたくない吹き出しは `"fixed": true`。
- 人物に掛けずに置ける場所が無く、吹き出し（尻尾まで）が人物に掛かったままのものは、標準エラーに `WARN panel N: ... covers a character` と出て、`manga.json` の `"warnings"` に残る。
- `manga.json` の `"mask"` が `false` なら、切り出しが使えなかった（`onnxruntime` が無い・モデルのダウンロード失敗。標準エラーに `character mask unavailable`）。このときは旧方式（輪郭の多さで避ける。背景の描き込みが多いと人物の横の床へ下りることがある）で組んでいる。原因を直して組み直す。直せなければ、次の Read の確認を特に念入りにする。
  時間と描き直しの回数が残っている間は、警告が残ったまま採用せず、そのコマを描き直す。上限に来たら最後の組版を採用し、通知に重なりの残りを書く（手順5「重なりの警告が残ったときの決まり」）。
- `$A/out/manga*.jpg` を Read で見る。吹き出し（尻尾も）が人物（顔だけでなく体・手・持ち物も）に重なっていれば、そのコマの `x`・`y` を直して組み直す（2026-12-16 は胴と腕に掛かったのを、顔ではないので見逃した）。
- **ナレーション枠（コマの下や上の端に置く細長い枠）は、人物の足などに掛かってもよい**（2026-12-17 ユーザー判断）。
  吹き出しと違い、ナレーション枠が人物に掛かっていても、直さない・描き直さない（両方を避けようとすると描き直しが増えて打ち切りに間に合わなくなるため）。
  組版もナレーション枠は人物を避けずに台本の位置に置く（`warnings` にも出ない）。台本の位置どうしで重なってエラーになったときだけ、位置を直す。
- `$A/out/manga.json` ができていれば、納品のビルドで `assemble` が自動で拾い、記事の冒頭に置く（画像が1枚でも欠けていれば付かない）。

## 失敗時の動き（設計書 §8。どの場合も記事は漫画なしで納品する）

| 状況 | 動き |
|---|---|
| 記事がない日（休場・全体失敗） | 漫画も作らない |
| PM の漫画レビューで不合格 | その日は漫画なしで納品（日次）／1回だけ直させる（有料） |
| 打ち切りの時刻までに組版が終わらない（日次・日次の長文） | 漫画なしで納品し、通知に「漫画：見送り（時間切れ）」 |
| Codex のログイン切れ | 漫画なしで納品し、通知に再ログインの案内 |
| 描き直しても重い問題が残る | 漫画なしで納品 |

- 漫画なしにするときは、`$A/out/` を消す（`rm -rf $A/out`）。残っていると `assemble` が拾ってしまう。

## 戻し方（2026-12-16 の吹き出しの置き方の変更）

2026-12-17 から、吹き出しは人物を切り出して避ける方式（手順6）、絵の共通文は「人物は小さく全身で下 60%、背景は上の端まで」で動かしている。
重大な問題が見つかったら、ユーザーの指示で次のどちらかをする。

- **組版だけ旧方式に戻す（その日だけ・すぐ）：** 手順6のコマンドに `--no-mask` を付けて組み直す（輪郭の多さで避ける旧方式）。
- **変更をまるごと戻す：** main の上で、この変更のマージコミットを打ち消す。変更前の main は commit `50247f438abb3be75a5312d5d6231cbae78e93f6`（このマージの1つ目の親）。
  ```bash
  git fetch origin main && git checkout main && git reset --hard origin/main
  M=$(git log --merges --format=%H --grep='note manga: bubbles avoid characters' -1)
  git revert --no-edit -m 1 "$M" && git push origin main
  ```
  データの取得（`chore: ... fetch`）のコミットはそのまま残る。打ち消したあとで `git diff 50247f438abb3be75a5312d5d6231cbae78e93f6 HEAD -- manga_pipeline docs/manga .claude/agents/note-manga.md requirements-note.txt` が空なら、漫画まわりは変更前と同じに戻っている。

## 戻し方（描画の設定）

`manga_pipeline/request.py` の `IMAGE_DEFAULTS["note"]` の値を1つ戻す（2026-12-17 から `{"model": "gpt-6.3-astra", "reasoning_effort": "medium"}`。変更前の `{}` にすると、モデルも推論の強さも指定しない元の動きに戻る）。main に入れた翌回の描画から効く。
その日だけ戻したいときは、その日の `request.json` に `"reasoning_effort": "none"` を書いて依頼し直してもよい（依頼の指定が既定より優先される）。
