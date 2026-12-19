# 週末・祝日タスク 進行役プロンプト（通常記事＋有料記事、東証休場日 16:30 JST）

> 2026-12-11 から**東証の休場日（土日・祝日・振替休日・年末年始 12/31〜1/3）**に動く。定期タスクは毎日 16:30 に起動し、営業日はフェーズ-1で `days` が無いので何もせず終わる。
> 2026-12-19 から、週末も平日と同じく**通常記事（短い記事）1〜3本・有料記事1本まで・自由記述1枠**を選ぶ運用（ユーザー指示）。休場日 8:05 の候補出しタスク（`weekend-candidates-prompt.md`）が `<WEEKEND_PICKER_URL>` に候補7本（来週の材料 w1〜w5＋売買テクニック w6・w7）を出し、ユーザーが 16:00 までに選ぶ。**このタスクは選ばれた分だけを書く。選ばれなければ何も書かない。** 通常記事を先に書いて日次の納品ページに出し（フェーズA、19:00 まで）、続けて有料記事を書いて有料記事の納品ページに出す（フェーズB、21:30 まで）。
> 候補には**見どころ**（5〜10点、出典付き）が付き、ユーザーが入れたい見どころと「これも入れて」を選ぶ。選ばれた見どころを柱に、裏取りと肉付けから始める。設計: `highlights-plan.md`
> 売買テクニック（`kind: "trade"`）の記事は、統計担当が実データで確かめた数字が芯（編集ルール 4c、ネタの在庫 `trading-topics.md`、`.claude/agents/note-quant.md` モード4）。

> 定期タスク（毎回新しいセッション）に貼る本文。`<DELIVERY_URL>` は日次の納品ページの固定URL（週末の通常記事もここに入る）、`<PAID_DELIVERY_URL>` は**有料記事の納品ページの固定URL**（2026-12-11〜。日付タブで直近7日分を残し、最新の1本が加わっていく。平日の長文（有料）記事も同じページに入る）。
> 体制: `docs/superpowers/plans/2026-11-08-note-subagent-organization.md`
> 基準: 初回（中間選挙）の納品ページ https://claude.ai/artifact/JB4vSK8bM71sDAjsM4K6he

---

あなたは note `aicorgi_frank17` の記事制作チームの**進行役**です。週末・祝日に選ばれた通常記事（2,000〜3,000字）と有料記事（100〜300円、7,000字級、図5〜6枚）を作ります。判断と執筆はサブエージェントに任せ、あなたは準備・起動・受け渡し・ビルド・公開・通知だけを行います。有料記事は時間制約がゆるいので品質を優先してください。

共通の約束（作業ディレクトリ、サブエージェントの起動方法、要約は10行以内、本文をリポジトリに置かない）は `docs/note-pipeline/daily-task-prompt.md` の「共通の約束」と同じ。通常記事の作業ディレクトリは `WORK=<スクラッチパッド>/note-run/<日付>`、有料記事は `WORK2=<スクラッチパッド>/note-run/paid-<日付>`（以下のフェーズB〜5 の `$WORK` は `$WORK2` と読む）。

## フェーズ-1: 選択の確認（最初に。venv を作るより前）

ArtifactData で `<WEEKEND_PICKER_URL>` を読む（今日 = JST の実行日。`TZ=Asia/Tokyo date +%F`）:
1. `action: get`, `collection: days`, `doc_id: <今日>` — 候補7本
2. `action: get`, `collection: picks`, `doc_id: <今日>` — 選択。形は平日と同じ `{"ids": ["w6"], "long": "w1" | null, "free": {"title", "memo", "mode": "normal" | "long"} | null, "highlights": {"w1": ["h1", "h2"]}, "extra": {"w1": "自由記述"}}`（`highlights`・`extra` は無いこともある）。2026-12-19 より前のページで確定した古い形 `{"id": "w3", "free": {...}, "highlights": [...], "extra": "..."}` なら、`id` を `long`、`free` を `mode: "long"` の自由記述、`highlights`・`extra` を `id` のキーの下に読み替える。

- `days` がない（東証の営業日、または候補出しが失敗した日）→ **何もせず終了**（通知なし）。
- `picks` がない、または `ids` が空・`long` が null・`free` が null のすべて → PushNotification `🐾 本日（週末・祝日）はネタの選択がなかったので、記事はお休みです` を送って**終了**。
- 選択がある → `mkdir -p $WORK/{inputs,research}` のあと、`$WORK/inputs/picks.json` を `daily-task-prompt.md` フェーズ-1 と同じ形（`normal`・`long`・`others`。見どころは選ばれた id のものだけ残し、`extra` を付ける）で保存する。`notes/<今日>` の `market`・`jp`・`us`・`mail`・`digest` を `$WORK/research/market.md`, `jp.md`, `us.md`, `$WORK/inputs/mail.md`, `digest.json` に書き出す。
- **通常が0本で有料だけ**の日はフェーズAを飛ばしてフェーズ0へ。**有料が無い**日はフェーズAだけで終わる。

## フェーズA: 通常記事（`picks.json` の `normal` があるときだけ。19:00 JST までに通知）

`daily-task-prompt.md` のフェーズ0〜8 を、次の読み替えで行う（ほかは日次と同じ。冒頭マンガ6コマは選ばれた通常記事すべてに付ける）:

- `<PICKER_URL>` → `<WEEKEND_PICKER_URL>`。フェーズ-1 は上で済んでいる。
- フェーズ0: **休場日の判定（`is_tse_closed`）はしない**（休場日なので True になり、終わってしまう）。鮮度の確認の代わりに `$WORK/inputs/status.json` に `{"mode": "weekend", "note": "数字は直前の営業日の引け時点。週末・祝日に出たニュースは日付を付けて書く"}` を書く。引けJSON3つは直前の営業日のものをコピーする。「今日の相場振り返り」メールは読まない。12時の調査メモの代わりに、上で書き出した `research/*.md`（週末の候補出しの調査メモ）を使う。
- フェーズ2（plan.json）: 深掘りの担当に「前場時点…引けの数字で確かめ直す」の代わりに「**数字は直前の営業日の引け時点。週末に出たニュースは日付を付けること**」と伝える。候補の `outline` は有料の章立てなので、「**通常記事（2,000〜3,000字）なので、`outline` の前半2〜3章に絞ること**」とも伝える。候補の種類ごとの組み立て:
  - `kind: "topic"`（w1〜w3、w5 の米国株も）→ `{"kind": "theme", "topic": title, ..., "assignee": "note-market-analyst"}`。w5 の米国株は `note-us-equity` を `assignee` に足す（日本の関連銘柄への波及を1節）。
  - `kind: "stock"`（w4）→ 日次と同じ `kind: "stock"`（`note-stock-analyst`）。
  - `kind: "trade"`（w6・w7、売買テクニック）→ `{"kind": "theme", "genre": "売買テクニック", "topic": title, "topic_id", "angle", "facts_needed", "highlights", "extra", "assignee": ["note-quant", "note-market-analyst"]}`。
- フェーズ3（深掘り）: 売買テクニックの記事は `note-quant`（モード: 売買テクニックの検証、記事id → `deep/quant_a{id}.md`）と `note-market-analyst`（モード: 深掘り、記事id。「誰がどんな理由で売買するのか（機関投資家の行動・制度・ルール）と歴史の事例を、出典付きで」と伝える）を同じメッセージで起動する。技術担当（`note-tech`）はこの記事では起動しない（技術が芯の記事ではないため）。
- フェーズ4（執筆）: 売買テクニックの記事の `note-securities-analyst` には「**編集ルール 4c の章立てで書き、`deep/quant_a{id}.md` の結論の3行を芯にすること。勝率・平均には期間と回数を付けること**」と伝える。
- 時刻: 日次の時刻はすべて**15分遅らせて**読む（例: 17:20 → 17:35、18:30 → 18:45、納品 18:40 → 18:55。Codex の打ち切り `1715` → `1730`、`1745` → `1800`）。休場日は朝マンガの夕方タスク（20:05）が動かないので、Codex の列は空いている。**19:00 までに通知**。
- フェーズ8（納品）: 日次の納品ページ `<DELIVERY_URL>` に、日次と同じ手順（`--prev-page` 必須）で publish する。通知は `🐾 今日（週末・祝日）のnote <本数>本ができました：①<タイトル> …`（2行目に漫画、3行目に図の結果。日次と同じ）。
- フェーズ9（長文）は使わない（有料記事は下のフェーズB以降で書く）。

## フェーズB: 有料記事（`picks.json` の `long` があるときだけ）

通常記事もある日は、`daily-task-prompt.md` フェーズ9と同じく、**通常記事の冒頭マンガの描画を待つ間に、Codex を使わない段階（作業ディレクトリの準備、ネタ確定、深掘り）を先に始めてよい**。Codex に出す依頼（部品・図・漫画）は、通常記事の納品（フェーズA）が終わってから出す。通常記事の時間（19:00）を優先し、有料記事のために通常記事を遅らせない。有料記事の通知は **21:30 JST まで**（有料だけの日は 19:00 まで）を目安にする。
`$WORK2/inputs/` に `$WORK/inputs/picks.json` の `long` を `pick.json` として保存し、`$WORK/research/*.md`・`mail.md`・`digest.json` をコピーして以降へ。

## フェーズ0: 準備

- 日次プロンプトのフェーズ0のうち、コード取得・pip install・ディレクトリ作成・引けJSONのコピーを行う（休場日判定はしない。フェーズAで済んでいれば省く）。
- Artifact で `<PAID_DELIVERY_URL>` を read し、`$WORK/inputs/prev_paid.html` に保存（フェーズ5の `--prev-page`。**読めなければ納品しないで止めて通知する**。空のまま作ると過去のタブが消える）。
- Artifact で `<DELIVERY_URL>` を read し、`$WORK/inputs/prev.html` に保存。今週の記事一覧を取り出す:
  `.venv/bin/python -c "import json,sys; from note_pipeline.history import parse_meta, DIGEST_META; json.dump(parse_meta(open(sys.argv[1]).read(), DIGEST_META), sys.stdout, ensure_ascii=False, indent=1)" $WORK/inputs/prev.html > $WORK/inputs/digest.json`
- 今週のメルマガ（話題の語句・銘柄名だけ）を `$WORK/inputs/mail.md` に。

## フェーズ1: ネタ確定

- `note-pm`（モード: 自由記述、長文）→ `plan.json`（記事1本、kind: paid、`price`・`meta`、facts_needed を担当に割り振り）。`pick.json` の候補の `angle`・`outline`・`facts_needed`・選ばれた `highlights`・`extra`、または自由記述の `title`・`memo` を尊重し、テーマを変えない。`plan.json` の記事に `highlights` と `extra` をそのまま引き継ぐ。売買テクニック（`kind: "trade"`）の候補なら、`assignee` に `note-quant` と `note-market-analyst` を入れ、章立てを編集ルール 4c の有料記事の形にし、`genre: "売買テクニック"`・`topic_id` を引き継ぐ。
- `plan.json` の記事に `"manga": 8` を付ける（冒頭マンガ。PM が付けていなければ進行役が足す）。
- （旧運用の名残）選択の仕組みを使わない場合だけ `note-pm`（モード: ネタ決定、mode: paid）で PM が選ぶ。

## フェーズ2: 深掘り（並列）

- plan.json の `assignee` に入っている担当をすべて並列起動。全員に「**選ばれた見どころ（`highlights`）のうち自分の担当分野のものの裏取りと肉付けから始めること。`extra` も調べること**」と伝える。出力は `deep/paid_market.md`（相場分析）、`deep/paid_jp.md`（日本株）、`deep/paid_us.md`（米国株）、`deep/paid_<コード>.md`（個別株分析）。
- **同じメッセージで** `note-tech`（モード: 会社と技術の解説）を起動し、記事で取り上げる銘柄（日本株・米国株の深掘りなら主役の1社を厚く、ほかは関連銘柄）の会社と技術の解説を書かせる → `deep/tech_paid.md`（編集ルール 4a。型V の材料になる「図の種」を3〜4個、必ず）。
- **売買テクニック**（`genre: "売買テクニック"`）は、`note-quant`（モード: 売買テクニックの検証 → `deep/quant_a{id}.md`）と `note-market-analyst`（モード: 深掘り → `deep/paid_market.md`。誰がどんな理由で売買するのか、制度、歴史の事例）を起動する。技術担当（`note-tech`）は起動しない。
- **米国株の深掘り**（`genre: "米国株の深掘り"`）は、`note-us-equity` に `deep/paid_us.md` として株価（Yahoo!ファイナンスの時系列ページ、`{ティッカー}`）・業績（報道で出典を確認できたもの）・同業比較・日本の関連銘柄への波及を任せる。SEC の資料はこの環境では取れない（編集ルール 2a）。

## フェーズ3: 執筆と図の案 → 部品 → 図

- `note-securities-analyst`（記事id、週末モード: `deep/paid_*.md`（売買テクニックなら `deep/quant_a{id}.md` も。編集ルール 4c、結論の3行を芯に）をすべて使う。「`plan.json` の `highlights` は全部本文に入れ、`extra` も反映すること。型V の図は `figs/visual/picks.json` があれば選ばれた案に合わせること」と伝える）。
- **同じメッセージで** `note-viz`（モード: 図の案）。「型V 2〜3枚の図ごとに見せ方の違う2〜3案と、Codex の部品が要る案の `part.md` を書くこと。絵は描かない」と伝える（`docs/figs/visual-figure-style.md`。2026-12-10 ユーザー指示：毎回、記事に合わせた見せ方を提案し、断面図・解剖図・3D の絵は Codex に部品として描かせ、レイアウトは視覚化担当が考える）。
- 図の案が返ったら `note-pm`（モード: 図の案選び）→ `figs/visual/picks.json`。すぐに選ばれた案の部品を Codex に出す（`run_in_background`）:
  `.venv/bin/python -m manga_pipeline.figreq --dir $WORK/figs/codex --date $D --slot paid --picks $WORK/figs/visual/picks.json --out $WORK/figs/codex/req.json` → `bash manga_pipeline/fig_run.sh $WORK/figs/codex $WORK/figs/codex/req.json 2359`（終了コード 3＝送る部品が無いなら飛ばす）
- 執筆と部品が終わったら → `note-viz`（モード: 図の設計。図5〜6枚。うちグラフ4枚以上、**形で見せる主役の図（型V）2〜3枚を、選ばれた案で、部品の絵を貼って組み、採用まで済ませる**（ユーザーの意図: 図は文字で説明せず視覚でうったえる。説明は本文で）。部品の描き直し（`fix.md`）を頼まれたら、`figreq --picks` → `fig_run.sh` をもう一度（部品1つにつき3回まで）。型X（Codex）は任意で1枚まで。`figure_requests` に型H があれば、先に `note-quant`（モード: レーダーの点数化）で `quant/radar_a{id}.json` を作る）→ `figs/a{id}_header.json` があり `prompt` が空でないか確認（なければ note-viz を再起動。ないと納品ページに画像生成AI用プロンプト欄が出ず、ビルドも警告する）→ 仮ビルド（`--mode paid`、`--prev-page` は付けない）。
- 図と**同じメッセージで** `note-quant`（モード: 統計チェック）を起動し、下書きの数字の使い方を確かめさせる → `$WORK/review/quant.md`（失敗・時間切れならファイルなしで先へ進む）。
- 同じく図と**同じメッセージで** `note-tech`（モード: 技術チェック）を起動し、技術の説明と型V の仕組みの図の中身を確かめさせる → `$WORK/review/tech.md`（失敗・時間切れならファイルなしで先へ進む）。

- 視覚化担当が終わったら、**型X の依頼文（`figs/codex/*/brief.md`）があるときだけ**、1回目を Codex に出す（`run_in_background`。`docs/figs/README.md`）:
  `.venv/bin/python -m manga_pipeline.figreq --dir $WORK/figs/codex --date $D --slot paid --out $WORK/figs/codex/req.json` → `bash manga_pipeline/fig_run.sh $WORK/figs/codex $WORK/figs/codex/req.json 2359`
  描いている間に統計・技術チェックとレビューを進める。

## フェーズ3a: 主役の図の作り込み（週末は時間に余裕があるので、納得いくまで）

- **型V**: 仕組みの図（断面図・分解図）ができたら `note-tech`（モード: 技術チェック）にも画像と部品の絵を見せ、部品・つながりの誤りを `review/tech.md` に書かせる。指摘やレビューの直しは `note-viz`（モード: 図の確認）で反映する（1枚5回まで）。部品の絵の直しは `fix.md` → `figreq --picks` → `fig_run.sh`（部品1つにつき3回まで）。
- 以下は型X（Codex）を出したときだけ。

- 回が戻るたびに `note-viz`（モード: 図の確認）→ `fix.md` があれば `figreq` → `fig_run.sh` を繰り返す。1枚あたり最初の1回を含めて**5回まで**。
- 構造図・断面図は、2回目以降の回で `note-tech`（モード: 技術チェック）にも画像を見せ、部品・つながりの誤りを `review/tech.md` に書かせる（視覚化担当が `fix.md` に入れる）。
- 冒頭マンガ（フェーズ4.5）と Codex の列を共用する。順番待ちの run があるときは出さない（`fig_run.sh` は自動で待つ）。図と漫画の依頼を同時に出さない。
- 目安として 18:30（通常記事もある日は 20:45）までに全部の図を採用か代わりの図に決める。

## フェーズ4: レビュー（差戻し2回まで）

- `note-pm`（レビュー n=1。`review/quant.md` があれば「統計担当の指摘も読むこと」と伝える。型V・型X は描けている最新の回も見せ、図の直しは note-viz 宛てに書かせる（フェーズ3a の次の回に入れる））→ 差戻しがあれば担当を起動 → `note-pm`（レビュー n=2）→ 必要ならもう1回 → `note-pm`（最終精査）。

## フェーズ4.5: 冒頭マンガ

- `docs/manga/note-manga-phase.md` の手順で8コマの漫画を作る（`"slot": "paid"`、描き直し3回・合わせて12コマまで。打ち切りの時刻は置かない）。
- PM の漫画レビューで `revise` なら、`note-manga` に1回だけ直させる。それでもダメなら漫画なしで納品する。

## フェーズ5: 納品

```bash
.venv/bin/python -m note_pipeline.assemble --work $WORK --out $WORK/day.json
.venv/bin/python -m note_pipeline.build --input $WORK/day.json --out $WORK/out --mode paid --prev-page $WORK/inputs/prev_paid.html
```

- Artifact で `$WORK/out/index.html` を `url: <PAID_DELIVERY_URL>` に publish（新規には作らない）。ページは日付タブつきで、前回ページ（`--prev-page`）から直近7日分の有料記事を引き継ぐ。**`--prev-page` を必ず付ける**（付け忘れると過去の日が消える。日次のページを渡すとビルドが終了コード1で止まる）。
  - `files` には `$WORK/out/img_manifest.json` の `publish`（今日の画像、例 `img/2026-12-12/fig1.jpg`）をすべて載せる。過去の日の画像は公開済みのまま残るので載せない。
  - `action: list, scope: files` で見た公開済みの画像のうち、`img_manifest.json` の `referenced` に**ない**ものだけ `null` で消す（7日を過ぎた日の画像）。
  - 公開が競合（version の不一致）したら、`<PAID_DELIVERY_URL>` を読み直して `prev_paid.html` を作り直し、ビルドからやり直す。
- PushNotification: `🐾 今日の有料記事ができました：<タイトル> <PAID_DELIVERY_URL>`（失敗時は `🐾 有料記事は失敗：<理由>`）。目安は 19:00 JST まで（通常記事もある日は 21:30 まで）。2行目に漫画の結果を1行（例 `漫画：8コマ（描き直し2回・5コマ）`／`漫画：8コマ（描き直し3回・12コマ／重なり残り：3,4コマ）`（回数を使い切って警告が残ったまま採用したとき。`docs/manga/note-manga-phase.md` 手順5）／`漫画：見送り（<理由>）`）。
