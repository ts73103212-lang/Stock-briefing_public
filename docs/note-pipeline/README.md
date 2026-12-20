# note / X 発信パイプライン

設計書: `docs/superpowers/specs/2026-11-04-note-content-pipeline-design.md`
実装計画: `docs/superpowers/plans/2026-11-04-note-content-pipeline.md`

体制（サブエージェント）: `docs/superpowers/plans/2026-11-08-note-subagent-organization.md`
- 進行役プロンプト: `candidates-task-prompt.md`（平日11:47、ネタ候補7本を12:10ごろ掲載 → 見どころを遅くとも12:30に書き足して通知（昼休みに選ぶ前提））、`daily-task-prompt.md`（平日16:15、選ばれた分だけ執筆）、`weekend-candidates-prompt.md`（東証休場日＝土日・祝日・年末年始の8:05、候補7本（来週の材料5＋売買テクニック2）を8:35ごろ掲載 → 見どころを9:30までに書き足し）、`weekly-paid-prompt.md`（東証休場日の16:30、選ばれた通常記事と有料記事を執筆）。休場日の2タスクは毎日起動し、`python -m note_pipeline.market` の判定で営業日なら何もせず終わる
- ネタ選びページ: `picker.html`（公開先 https://claude.ai/artifact/9VFKNAzE2WiupWAPoj7bir 。データベース `days/<日付>`＝候補、`picks/<日付>`＝選択、`notes/<日付>`＝12時の調査メモ。本人だけが読み書きできる）
- 週末のネタ選びページ: `weekend-picker.html`（公開先 https://claude.ai/artifact/CFwy1xxH6MQMp5V64fHHP1 。`days`・`picks`・`notes` の構造は平日と同じ。土日・祝日とも 16:00 締切。2026-12-19 から平日と同じく通常1〜3本・有料1本まで・自由記述1枠。`picker.html` を元に作っている）
- 有料記事の納品ページ（2026-12-11〜）: 1つの固定URLに、週末・祝日の有料記事と平日の長文（有料）記事を日付タブで直近7日分残す（`build --mode paid --prev-page 前回ページ`）。公開先 https://claude.ai/artifact/BJqrJgw8bgBmouRAEMF7hs （定期タスクのプロンプトの `<PAID_DELIVERY_URL>`）
- 見どころ下調べ（`highlights-plan.md`）: 各候補に `highlights`（出典付きの見どころ。平日3〜5点、週末5〜10点）を書き足し、ユーザーがページのチェックボックスで入れるものを選び、「これも入れて」を書く。`picks` に `highlights`・`extra` として保存され、執筆チームは選ばれた見どころの裏取りと肉付けから始める
- 見どころの視点分担（2026-11-19〜、平日）: 数字・需給（note-jp-equity）／歴史・アノマリー（note-market-analyst）／海外・マクロ（note-us-equity）／統計（note-quant）／技術（note-tech、2026-11-22〜）の5体が、PM の `highlight_plan` で割り当てられた項目だけを調べる。各候補に「数字＋歴史か比較＋意外か反対」をそろえ、`python -m note_pipeline.highlights --work WORK --cap 8 --min-points 5 --min-keep 5` で検査・並べ替えして8点まで。見どころ5点未満の候補は PM の順位の低いものから外す（最低5本は残す）。note-quant は16:15の日次タスクで統計チェック（`review/quant.md`）も行う。
- 平日の流れ: 11:47 候補7本（相場・市場・話題など3＋個別銘柄4。見どころ5点未満は外れて5〜7本）＋見どころ → 16:15 までにユーザーが「通常1〜3本・長文（有料）1本まで・自由記述1枠」と見どころを選ぶ → 16:15 選ばれた分だけ書く（通常は18:40まで、長文は20:30までに通知。どちらも冒頭マンガ付き：通常は選んだ通常記事すべてに6コマ（2026-12-17〜。それまでは1本目だけ）、長文は8コマ。選ばれなければお休み）
- 形で見せる主役の図（型V、2026-12-11〜）: 日次は1記事1〜2枚、長文・有料は2〜3枚。記事ごとに視覚化担当が2〜3案 → PM が選ぶ → 断面図・分解図・3D の絵は Codex が画像生成で部品として描き（`figreq --picks`）、視覚化担当が `note_pipeline/visual.py` で部品と名前・数字・データの図形をレイアウトする（文字は名前と数字だけ）。手順 `docs/figs/visual-figure-style.md`
- 型X（Codex の作図、2026-12-10〜。2026-12-11 から任意）: 型V で描けない点の多いデータの図だけ。手順 `docs/figs/README.md`
- 役割定義: `.claude/agents/note-*.md`（PM・相場分析・日本株・米国株・個別株分析・証券アナリスト・視覚化）
- 全員が読む編集ルール: `editorial-rules.md`

このリポジトリは公開のため、**記事本文は置きません**。ここにあるのは図表・見出し画像・納品ページの生成コード（`note_pipeline/`）、ブランド素材（`assets/brand/`）、定期タスク用プロンプトだけです。

## セットアップ

```bash
python3 -m venv .venv && .venv/bin/python -m pip install -r requirements-note.txt  # OS の Pillow との衝突を避けるため venv を使う
.venv/bin/python -m pip install pytest && .venv/bin/python -m pytest tests/note_pipeline -q
```

初回実行時に Noto Sans JP の可変フォントを GitHub（google/fonts）から取得し、Regular(400)/Bold(700) の静的フォントを `~/.cache/note_pipeline/fonts` に作ります（matplotlib が可変フォントを細字で描くため）。

## 使い方

```bash
.venv/bin/python -m note_pipeline.build --input day.json --out out/ [--mode daily|paid] [--prev-page prev.html]
```

- `out/index.html` と `out/img/*.jpg`（JPEG 品質90）ができる。日次は `<日付>/a{記事id}_header.jpg` / `<日付>/a{記事id}_fig{n}.jpg`（日次ページは日付タブで直近14日分を残すため日付のフォルダに分ける。公開用の一覧は `out/img_manifest.json`）、有料は `<日付>/header.jpg` / `<日付>/fig{n}.jpg`（有料のページも日付タブで直近7日分を残す）。
- 終了コード: 0＝OK、2＝警告あり（推奨表現・X投稿文の字数/タグ数・免責文の欠落。出力は作られる）、1＝入力エラー。
- `--prev-page`: 前回の納品ページ HTML（日次なら日次の、有料なら有料のページ。取り違えると終了コード1）。過去の日を日付タブで引き継ぐ（日次14日・有料7日）。埋め込まれた銘柄履歴（`<meta name="note-pipeline:history">`）を引き継ぎ、14日より古い分を消して今日の `codes` を足す。

### サブエージェントの成果物をまとめる

```bash
.venv/bin/python -m note_pipeline.figs --spec WORK/figs/a1.json --out WORK/figs/a1/     # 視覚化担当の確認用
.venv/bin/python -m note_pipeline.assemble --work WORK --out WORK/day.json             # plan.json + drafts + figs + verdict → day.json
```

納品ページには銘柄履歴（14日）と今週の記事一覧（`note-pipeline:digest`、7日）が埋め込まれ、翌日・週末のタスクが読み戻します。

## day.json の書式

```json
{
  "date": "2026-11-05",
  "mode": "daily",
  "notes": ["メルマガ未着のため、ニュースとデータだけでテーマを選びました"],
  "candidates": [{"title": "候補の銘柄・テーマ", "reason": "選外の理由"}],
  "articles": [
    {
      "id": "1",
      "kind": "theme",
      "label": "テーマ",
      "titles": ["タイトル案1", "タイトル案2", "タイトル案3"],
      "summary": "一行要約",
      "header": {"title": "見出し画像の大きな文字", "lead": "見出し画像の小さな文字"},
      "body_html": "<p>はじめに…</p><h2>1. 数字で見る現状</h2><!--fig:1--> … <p><b>🐾投資判断はご自身で🐾</b></p>",
      "figures": [{"type": "D", "title": "結論を一言で", "subtitle": "2026年11月5日", "source": "出典：…", "cards": []}],
      "xposts": ["案1", "案2"],
      "sources": [{"label": "株探 …", "url": "https://…"}],
      "notes": ["日経平均終値は報道の大引け値を採用（JSONは…）"],
      "codes": ["6857"]
    }
  ]
}
```

- `kind`: `theme`（見出し画像ネイビー）/ `stock`（グリーン、`codes` 必須）/ `paid`（ゴールド）
- `manga`（任意）: 記事冒頭のマンガ `{"lead": "まずは6コマで要点をどうぞ🐾", "src": ["<絶対パス>/manga1.jpg", …], "alt": ["漫画 1〜2コマ目", …]}`。
  `assemble` が `WORK/manga/a{id}/out/manga.json` と画像から作る（画像が1枚でも欠けていれば付けない）。
  ページでは本文の先頭に `lead` の1行と画像（日次 `<日付>/a{id}_manga{k}.jpg`、有料 `manga{k}.jpg`）を置く。
  設計書: `docs/superpowers/specs/2026-11-29-note-manga-design.md`
- `body_html`: `<h2>` `<h3>` `<p>` `<b>` `<ul>` `<blockquote>` 程度。`<!--fig:N-->` が［図N：タイトル］と画像に置き換わる。有料記事は `<!--paywall-->` が有料エリア境界。
- 有料モードは `price`（例 "300円（案）"）と `meta`（字数・無料/有料の範囲の説明）を追加。

### 図の型（`figures[].type`）

共通キー: `title`（結論を一言で）, `subtitle`, `source`, 任意 `web_search: true`（出典に「Web検索値」）, 任意 `alt`

**グラフ＝A・B・E・G・H・I、文字中心の図＝C・D・F**（`charts.GRAPH_TYPES` / `charts.TEXT_TYPES`）。型V・型X はグラフとして数える。型F は 2026-12-11 から使わない（仕組みの図解は型V）。記事に入れる比率は `editorial-rules.md` の 8。

| 型 | 用途 | キー |
|---|---|---|
| A | 株価（終値線）＋出来高、重要日に注釈。指数・為替も可（出来高がすべて null か省略なら下の段を出さない） | `dates`(ISO), `close`, `volume`（欠損は null、指数・為替は省略可）, `annotations: [{date, text, pos?, y?, style?, highlight?}]`, `hlines: [{y, label?, color?, style?}]`, `ylim: [lo, hi]` |
| B | 売上・営業利益（予想は斜線） | `periods`, `sales`, `op_income`, `forecast_from`(予想が始まる添字), 任意 `unit`, `series_labels`（例 ["売上収益","営業利益"]） |
| C | 同業比較表（大小を色の濃さで） | `columns`, `rows: [{name, values}]`, `shade_cols`(濃淡を付ける列の添字) |
| D | 指標カード（最大6枚） | `cards: [{label, value, sub, tone: up/down/navy}]` |
| E | 横棒の順位（騰落率） | `labels`, `values`, `highlight`(ゴールドにする1本), 任意 `unit` |
| F | 図解（フロー）または表 | `boxes: [{text, note?, emphasis?}]` + `arrows: [[i, j]]`、または `table: {header, rows, emphasis_col}` |
| G | 折れ線の比較（2〜4本）。右端に最後の値のラベル、イベントの縦線 | `dates`(ISO), `series: [{label, values}]`（欠損は null、1本目が主役で太線）, 任意 `normalize: true`（起点＝100にそろえる。ラベルは起点からの騰落率）, `annotations: [{date, text}]`（2つまで）, `unit`（指数化しないときの単位）, `hlines` |
| H | レーダーチャート（2〜3銘柄 × 5〜6項目、0〜100点） | `axes: [{label, raw?}]`（`raw` は点数の元になった実際の値。項目名の下に小さく出る）, `series: [{label, scores}]`, 任意 `note`（右下の注記） |
| I | 縦棒（時系列・カテゴリ）。正負で緑・赤、強調1本はゴールド、値ラベル付き | `labels`, `values`（欠損は null）, `highlight`(ゴールドにする1本のラベル), 任意 `unit`（既定 "%"）, `decimals`, `signed`, `color_by_sign`（false で全部ネイビー。売上など正の値だけの推移向け）, `hlines`（平均線など） |
| V | **形で見せる主役の図（Codex の部品の絵＋視覚化担当のレイアウト）**。断面図・分解図・3D の物（Codex の画像生成）と、立体のタンク・100マス・立体の柱・流れ（SVG）。文字は名前と数字だけ（`docs/figs/visual-figure-style.md`、部品は `note_pipeline/visual.py`） | `src`（`visual.render` の PNG の絶対パス）, `fallback`（描けなかったときの型A〜I の spec）, `title`, `alt` |
| X | **Codex の作図（任意）**。型A〜I にない形（ドットプロット・ヘアチャート・断面図など）。視覚化担当が依頼文を書き、進行役が Codex に出す（`docs/figs/README.md`） | `src`（採用した PNG の絶対パス。1920×1080 にそろえて使う。タイトル等は画像の中）, `fallback`（間に合わなかったときの型A〜I の spec）, `title`, `alt` |

### 型A の追加オプション

- `hlines`: 水平線。`color` は gold（既定）/ up / down / navy / muted、`style` は dashed（既定）/ dotted / solid。例: `{"y": 1851.5, "label": "自社株買い価格 1,851.5円"}`
- 注釈の `pos`: 吹き出しの位置。above / below / left / right / above-left / above-right / below-left / below-right。省略時は自動。
- 注釈の `y`: 終値以外の点を指す（場中高値、ストップ高の値など）。
- 注釈の `style: "note"`: 枠なしの小さな注記（点と出来高の色付けもしない）。`highlight: false` で金の点・出来高の色付けだけを止める。
- `ylim`: 縦軸の範囲。
- 指数・為替: `volume` を省略するか全部 null にすると、出来高の段を出さずに上の段を全面に使う。縦軸の小数桁は値幅に合わせて自動（ドル円なら小数1桁など）。

### 型G・H・I の使い方

- **型G（折れ線の比較）**: 銘柄・同業・日経平均、日経平均とドル円のように**単位や水準が違う系列は `normalize: true`**（起点＝100）。軸の上に「起点（日付）＝100」、右端に「名前／起点からの騰落率」が出る。指数化しないときは `unit`（例 "円"）を付けると右端の値に単位が付く。`dates` は全系列で共通（休場日のずれは null で埋める）。系列名は8字以内（例「三菱UFJ」）。長いと自動で小さくなる。
- **型H（レーダー）**: 点数は統計担当（`.claude/agents/note-quant.md` のモード3）が出す。既定は「比べる会社群の中での順位を0〜100点」（`charts.radar_scores`）。`subtitle` に点数の出し方（例「同業8社の中の順位を0〜100点に。PERは低いほど高得点」）を必ず書く。`raw` には表示銘柄の実際の値（例「PER 12.3倍 / 18.5倍」）。
- **型I（縦棒）**: 月ごとの推移、過去◯回のその後の騰落率、季節性（例: 過去20年の11月）など。`unit` が "%" 以外（"億円" など）のときは軸の上に「単位：億円」が出て、目盛り・値ラベルは数字だけになる。棒は12本までが読みやすい（20本まで描けるが文字が小さくなる）。

## 動作確認（設計書 §10）

1. 定期実行を有効にする前に、対話チャットで `daily-task-prompt.md` の手順を1回手動で実行し、納品ページを作る（このとき固定URLができる。サイドバーにピン留め）。
2. ページの見た目・各コピー・画像の長押し保存を確認する。
3. 「本文をコピー → note に貼り付け」で見出し・太字が崩れないことを実機で確認する。
4. 問題なければ、`<DELIVERY_URL>` を埋めたプロンプトで平日 16:15 JST の定期タスクを作る（Gmail コネクタを付ける）。

## 実装時の注意（設計書 §11）

- Yahoo Finance（`query1/query2.finance.yahoo.com`, `fc.yahoo.com`）は環境のネットワーク設定で拒否・制限されることがある。型A・B の個別株データに必要。
- 長期の米国株は `raw.githubusercontent.com/datasets/s-and-p-500`（Shiller 月次）で取得できる。
- `macro_result_closing.json` の日経平均終値（15:35取得）は報道の大引け値と一致しない日がある。記事では報道値を優先し、差異を出典欄に記す。
- ブランド素材のうち `corgi_hunting.png`（注目銘柄の見出し）と `thank_you.png` は未配置。`assets/brand/README.md` 参照。

## 2026-11-22 の変更

- 平日の候補を10本から7本に（相場・市場など3＋個別銘柄4）。見どころが5点未満の候補はページから外す（最低5本は残す）。
- 週末の候補5本は、w1 日本株1社の深掘り・w2 米国株1社の深掘り（今週〜週末に話題性の高いもの）＋広い範囲から3本。週末の調査に米国株担当を加えた。
- 技術担当 `note-tech` を追加（見どころの「技術」視点、会社と技術の解説 `deep/tech_*.md`、技術チェック `review/tech.md`、技術の図解の中身）。
- 文体: 一人称「私」を原則使わない。AIっぽい言い回しを禁止。個別株は「どんな会社か（事業・技術の強み・なぜ今注目か）」を必須に（編集ルール 3・4a）。技術の仕組みの図解は、文字中心の図の枚数に数えない。

## 2026-12-11 の変更

- 有料記事を1つの固定URLのページにまとめ、日付タブで直近7日分を残す（週末・祝日の有料記事と平日の長文記事の両方）。
- 週末の2タスク（候補出し・有料記事）を東証の休場日（土日・祝日・振替休日・12/31〜1/3）に動かす。定期タスクは毎日起動し、営業日は何もせず終わる。
- 週末・祝日の候補5本を「来週の日本株に効く材料」軸に変更: w1・w2 来週に効くニュースの深掘り、w3 来週の予定とシナリオ（必須）、w4 日本株1社（来週の材料つき）、w5 米国株1社（日本の関連株への波及つき）。調査の3体が直前の営業日の引け後〜今朝の日米ニュースを広く拾い、『来週に効くニュース』の表を作る。

## 2026-12-19 の変更

- 週末・祝日も平日と同じく、通常記事（短い記事）1〜3本と有料記事1本までを選べるようにした（`weekend-picker.html` は `picker.html` と同じ選び方。`picks` の形も平日と同じ。古い形は読み替える）。16:30 のタスクが通常記事を先に日次の納品ページへ（19:00 まで）、続けて有料記事を有料の納品ページへ（21:30 まで）出す。
- 週末の候補に**売買テクニック枠（w6・w7）**を足して7本に。アノマリー・時間帯・機関投資家の癖・板読み・大口の仕込みと業績ピークからのディストリビューションなど。ネタの在庫は `trading-topics.md`、書き方は編集ルール 4c、芯の数字は統計担当のモード4（日経平均の日足 2000年〜と5分足の直近60日で確かめる）。
- 見出し画像のプロンプト: 3枚ともコーギーあり（別々の場面・テイスト）、サイズは「1280×670px」とだけ書き（16:9 と書かない）、縁からの余白の制限をなくした。

## 2026-12-20 の変更（図の途中が欠けた事故の対策）

- 12/20 の週末記事の図①（型G、装置3社と日経平均）が、10/31〜11/9・12/1〜12/9 の終値が欠けたまま、線を途切れさせて納品された。原因: ①日足を Yahoo!ファイナンスの時系列ページ（20営業日ずつ）をめくって取り、2ページ分を取りこぼした ②取りこぼしを取り直さず「欠損」として図の依頼に書いた ③PM のレビューが「直線でつながず途切れさせる」という見せ方の直しを指示し、取り直しを求めなかった ④編集ルールが「Yahoo Finance API は拒否される」と古いまま書いていた。
- 対策: 日足は `note_pipeline.prices`（chart API で期間指定、東証の営業日と突き合わせて欠けを報告）で取る。型A・G は途中3日以上の欠けで描画がエラー（`charts.check_gaps`、例外は `allow_gaps`）。編集ルール 2a に「図のデータに欠けがあってはいけない」、PM のレビューに 6d（欠けは取り直しで差戻し）、視覚化担当に描く前の欠けの確認を足した。
