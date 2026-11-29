# note 冒頭マンガのフェーズ（日次・有料の共通手順）

> 日次（`docs/note-pipeline/daily-task-prompt.md` フェーズ7.5）と有料（`weekly-paid-prompt.md` フェーズ4.5）の進行役が読む。
> 設計書: `docs/superpowers/specs/2026-11-29-note-manga-design.md`

| | 日次 | 有料 |
|---|---|---|
| コマ数 | 6（画像3枚） | 8（画像4枚） |
| 描き直し | 1回（r2）・4コマまで | 2回（r2・r3）・合わせて8コマまで |
| 打ち切り | **17:40**（組版まで終わっていなければ漫画なしで納品） | なし |
| PM の `revise` | 使わない | 1回まで |

- 台本・セリフ・カード・完成画像はリポジトリに書かない・コミットしない（公開リポジトリ）。作業は `$WORK/manga/a{id}/`。
- 対象は `plan.json` で `"manga"` が付いた記事だけ。その記事が見送り（drop）なら、このフェーズは飛ばす。
- 開始時に `date '+%H:%M フェーズ漫画' >> $WORK/timeline.txt`。日次は各手順の前に時刻を見て、17:40 を過ぎていたら打ち切る。

## 1. 台本（note-manga）

- `note-manga`（記事id、コマ数）を起動する → `$WORK/manga/a{id}/script.json`・`request.json`・`map.md`。
- 検証する（エラーなら note-manga に1回だけ直させる。日次でまたエラーなら漫画なし）:
  ```bash
  .venv/bin/python -m manga_pipeline.request --request-file $WORK/manga/a{id}/request.json --repo . --out $WORK/manga/a{id}/jobs.json --track note --aspect wide
  .venv/bin/python -c "import json,sys; from manga_pipeline.compose_note import _validate, _layout, _Fonts; s=json.load(open(sys.argv[1])); f=_Fonts(); [_layout(p, f) for p in _validate(s)]" $WORK/manga/a{id}/script.json
  ```

## 2. PM の漫画レビュー（台本）

- `note-pm`（モード: 漫画レビュー、記事id）→ `$WORK/manga/a{id}/review.json`。
- `drop` → 漫画なし。`revise`（有料のみ）→ note-manga に直させて、もう一度レビュー。

## 3. 描画を依頼する

- 依頼の**直前に** `TZ=Asia/Tokyo date +%FT%T+09:00 > $WORK/manga/a{id}/t0_<run_id>`。
- GitHub MCP の `actions_run_trigger`：`method: run_workflow`、`owner: ts73103212-lang`、`repo: Stock-briefing_public`、`workflow_id: manga_render.yml`、`ref: main`、
  `inputs: {"request": "<request.json を1行の文字列にしたもの>"}`。
  request は `"track": "note"`, `"aspect": "wide"`, `"date": "<今日>"`, `"run_id": "r1"`（描き直しは r2・r3）。
- 使えない場合（ツールが無い）は、朝マンガの手順書 `docs/manga/evening-task-prompt.md` フェーズ0 と同じやり方で GitHub を使えるようにする。それでもダメなら漫画なし。

## 4. 完了を待つ

Bash を `run_in_background` で実行し、終わりの通知を待つ。置き場所は **`manga/note/<日付>/`**（朝マンガの `manga/<日付>/` とは別）。
`LIMIT` は日次 `1740`、有料 `2359`。

```bash
D=$(TZ=Asia/Tokyo date +%F); RUN_ID=r1; A=$WORK/manga/a{id}; T0=$(cat $A/t0_$RUN_ID); LIMIT=1740
until git fetch -q origin manga 2>/dev/null && git show FETCH_HEAD:manga/note/$D/status.json 2>/dev/null \
  | .venv/bin/python -c "import json,sys; s=json.load(sys.stdin); sys.exit(0 if s.get('run_id')==sys.argv[1] and s.get('finished_at','')>sys.argv[2] else 1)" "$RUN_ID" "$T0"; do
  [ "$(TZ=Asia/Tokyo date +%H%M)" -ge $LIMIT ] && { echo TIMEOUT; exit 1; }
  sleep 60
done
rm -rf $A/panels && mkdir -p $A/panels && git archive FETCH_HEAD manga/note/$D | tar -x -C $A/panels --strip-components=3
cat $A/panels/status.json
```

- `TIMEOUT` → 漫画なし（理由「時間切れ」）。
- `auth` が `expired` / `persist_failed` → 漫画なし（理由「Codex の再ログインが必要。docs/manga/README.md」）。

## 5. 確認・描き直し

コマ画像（`$A/panels/p{n}.png`、1920×1080）を Read で見て、朝マンガ設計 §7.4 の1〜5に当たるコマを描き直す。加えて:

6. カードやナレーションを置く場所（場面プロンプトで空けさせた場所）に、人物や物が描かれている

- 描き直すコマだけを `panels` に入れ、場面プロンプトに直す点を英語で足して、手順3から（`run_id` を進める）。
- 上限（日次1回・4コマ、有料2回・8コマ）を超えたら、軽い問題（5）は採用、6 はカードの `x`・`y` を動かして置けるなら採用。重い問題（1〜3）が残れば漫画なし。

## 6. 組版

```bash
.venv/bin/python -m manga_pipeline.compose_note --script $A/script.json --panels $A/panels --out $A/out
```

- `$A/out/manga*.jpg` を Read で見る。吹き出しやカードが顔に重なっていれば、そのコマの `x`・`y` を直して組み直す。
- `$A/out/manga.json` ができていれば、納品のビルドで `assemble` が自動で拾い、記事の冒頭に置く（画像が1枚でも欠けていれば付かない）。

## 失敗時の動き（設計書 §8。どの場合も記事は漫画なしで納品する）

| 状況 | 動き |
|---|---|
| 記事がない日（休場・全体失敗） | 漫画も作らない |
| PM の漫画レビューで不合格 | その日は漫画なしで納品（日次）／1回だけ直させる（有料） |
| 17:40 までに組版が終わらない（日次） | 漫画なしで納品し、通知に「漫画：見送り（時間切れ）」 |
| Codex のログイン切れ | 漫画なしで納品し、通知に再ログインの案内 |
| 描き直しても重い問題が残る | 漫画なしで納品 |

- 漫画なしにするときは、`$A/out/` を消す（`rm -rf $A/out`）。残っていると `assemble` が拾ってしまう。
