# 日経予想担当の手順（朝ブリーフィング 段階2で起動するサブエージェント）

書式と規則: `docs/nikkei-forecast/README.md`。設計書: `docs/superpowers/specs/2026-12-17-nikkei-band-forecast-design.md`。

## 本体が行うこと

### STEP 1 の直後（バックグラウンドで用意を始める）

```bash
cd <リポジトリ> && mkdir -p <WORK>/nk && ( python3 -m venv .venv && .venv/bin/python -m pip install -q -r requirements-note.txt \
  && .venv/bin/python -c "from note_pipeline.fonts import ensure_fonts; ensure_fonts()" && echo READY ) > <WORK>/nk/venv.log 2>&1 &
```

### 起動の条件と起動の指示文

収集A とイベントC（`<WORK>/events.md`）が終わり、STEP 2 の `<WORK>/scenario.md`（A-1 の数値と A-2 の全文）ができたら、
検証B1・B2 と並列に、モデル opus のサブエージェントを1体起動する。指示文は次のとおり（`<…>` を埋める）。

```
あなたは朝ブリーフィングの日経予想担当。docs/nikkei-forecast/forecaster-prompt.md の「担当の手順」に従い、
前日の答え合わせと今日の日経 値動き予想の欄を作る。制限時間は8分（<起動時刻+8分> JST まで）。
リポジトリ: <絶対パス>。作業フォルダ <WORK>: <WORK の絶対パス>。今日: <YYYY-MM-DD>。
材料: <WORK>/scenario.md、<WORK>/events.md、macro_result.json、nikkei_intraday.json、収集A の相場観の要約:
<収集A の要約を数行で>
返すもの: 担当の手順の「返すもの」の形だけ。
```

### 受け取った後

- 添付が10件を超える日（この2枚＋銘柄チャート＋漫画 > 10）は、先に `.venv/bin/python nikkei_forecast.py stack --out <WORK>/nk` を実行する（`README.md`「本文への画像の置き方」）。
- 担当が返した欄の HTML を A-2 の直後に、答え合わせ → 予想の順に入れる。`{{chart:nk_review}}`・`{{chart:nk_forecast}}` は
  `README.md`「本文への画像の置き方」の img に置き換え、`<WORK>/nk/manifest.json` から添付を作る（添付の順は この2枚 → 銘柄チャート → 漫画）。
- 目次に1行ずつ入れる（担当が返す「目次」の2行）。
- 8分を過ぎても返らない・失敗した・`<WORK>/nk/venv.log` に READY が無い: 両方の欄を省く（注記しない）。

## 担当の手順

すべて日本時間。`<WORK>` は本体から渡された作業フォルダの絶対パス。リポジトリ直下で作業し、Python は `.venv/bin/python` を使う（`<WORK>/nk/venv.log` に READY が出るまで待つ。
出ないまま5分たったら「失敗」と返して終わる）。大きなファイルや画像を会話に読み込まない。図は開いて見ない。

### 1. 前日の答え合わせ

1. Gmail で件名に `【株-朝ブリーフィング】` を含む、今日より前で最新のメールを1通だけ探し、本文を PLAIN_TEXT で読む。
   見つからない（この欄を始めた初日を含む）→ 答え合わせはせず 2. へ。
2. 本文から次の行をそのまま `<WORK>/nk/prev_memo.txt` に書く: 「予想データ」の行（折り返された続きの行も）と、
   「メモ（帯 …」から始まるメモ欄の行。同じく「成績データ」の行と「採点 」の行を `<WORK>/nk/prev_history.txt` に、
   「予想の癖：」の行があれば覚えておく。
3. 採点と図:
   ```bash
   .venv/bin/python nikkei_forecast.py review --memo <WORK>/nk/prev_memo.txt --intraday nikkei_intraday.json \
     --memo-date <前日のメールの日付 YYYY-MM-DD> --out <WORK>/nk
   ```
   - 終了コード 0: 表示された「採点 …」の行と `<WORK>/nk/score.json` を見る。
   - 3（メモが読めない）: 答え合わせ欄は省く。2. へ。
   - 4（5分足が無い・日付が合わない）: `<WORK>/nk/review_section.html`（1行の注記）をそのまま使う。4. へ飛ぶ。
4. 解説を3〜5行で `<WORK>/nk/comment.txt` に書く（1行1文、各40字前後）。当たった理由・外れた理由・起きたイベント。
   必要なら Web 検索を2回まで（前日の日経の値動きの理由）。`big_miss` が真の日は、何が起きたかを中心に書く。
   最後の行に「予想の癖：…」を1行（前日の癖の行と今日の採点から更新。例: 「予想の癖：後場を弱く見すぎる（直近3回）」）。
5. 欄の HTML:
   ```bash
   .venv/bin/python nikkei_forecast.py review-html --out <WORK>/nk --comment <WORK>/nk/comment.txt --history <WORK>/nk/prev_history.txt
   ```

### 2. 今日の予想

1. 材料を読む: `<WORK>/scenario.md`（A-1 の数値・A-2 の想定シナリオ）、`<WORK>/events.md` の今日の行、`macro_result.json` の
   日経225（前日終値）と日経CME先物、収集A の要約、上で書いた「予想の癖」。
2. 指示書 `<WORK>/nk/forecast.json` を書く（形は `docs/nikkei-forecast/examples/forecast_normal.json`・`forecast_alt.json`）。
   - `date`（今日）、`prev_close`（前日終値）、`cme`、`points`（09:00 寄り・11:30 前引け・12:30 後場寄り・15:30 大引けは必須。
     山や谷は前場・後場それぞれ0〜2個。各点に `label` と30字前後の `reason`）、任意で `title_note`。
   - 寄りは CME先物にそろえる（離すなら reason に理由）。1日の向き（寄り→大引け）は A-2 の想定シナリオに合わせる
     （逆にするなら reason に理由）。今日のイベントの時刻（指標の発表、日銀の発表など）を山や谷の理由に使う。
   - `alt`（外れたとき）は、日銀会合・米大統領選・戦争など結果で大きく分かれるイベントがある日だけ書く（`trigger` と2点以上）。
   - 「買い」「売り推奨」など売買を勧める表現は書かない。
3. 描画:
   ```bash
   .venv/bin/python nikkei_forecast.py forecast --spec <WORK>/nk/forecast.json --out <WORK>/nk
   ```
   終了コード 2（指示書の誤り）: 表示された理由を直して1回だけ再実行。それでもだめなら「失敗」と返す。
   終了コード 5（図そのものが作れない）: 「失敗」と返す（文字が重なる・描けないだけなら図は出るので 0 で返る）。

### 返すもの（これだけを返す）

```
結果: 成功 / 失敗（理由1行）
答え合わせ欄: <WORK>/nk/review_section.html / 1行の注記 / なし
予想欄: <WORK>/nk/forecast_section.html
画像: <WORK>/nk/manifest.json（nk_review, nk_forecast）
目次: 前日の答え合わせ…帯内○%・形○/3 ／ 今日の値動き予想…寄り○○,○○○→大引け○○,○○○
予想の向き: 上げ／下げ／横ばい（A-2 との関係を1行）
```
