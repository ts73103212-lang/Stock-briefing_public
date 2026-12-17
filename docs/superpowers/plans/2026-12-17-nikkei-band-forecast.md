# 日経の値動き予想（折れ線帯）と前日の答え合わせ 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 朝ブリーフィングに「今日の日経 値動き予想」（狙い値の折れ線＋幅0.5%の帯＋番号＋メモ欄）と「前日の答え合わせ」（前日の帯＋実際の5分足＋採点）を、担当の指示書（JSON）から決まった書式のプログラムで描いて載せる。

**Architecture:** 朝6時の Actions が `fetch_nikkei_intraday.py` で前営業日の5分足を `nikkei_intraday.json` に保存する。朝のルーティンの段階2で起動する予想担当（opus）が `WORK/forecast.json` を書き、`nikkei_forecast.py` が確認・描画・メモ欄の作成・前日メモ欄の読み取り・採点を行う。図は既存の `mailmag_charts.finalize` と同じ manifest 形式（file/path/sha256）を出し、添付はファイル参照で渡す。手順の本体は `docs/nikkei-forecast/` に置き、ルーティンには短い貼り替え文だけを書く。

**Tech Stack:** Python 3.11、matplotlib、numpy、yfinance、pytest、GitHub Actions

**Spec:** `docs/superpowers/specs/2026-12-17-nikkei-band-forecast-design.md`

## Global Constraints

- 時刻はすべて日本時間。取引時間は前場 09:00–11:30、後場 12:30–15:30。
- 帯の幅・色などの書式の数値は `nikkei_forecast.py` の `STYLE` 1か所に置く（書式シートはそれを説明する）。
- 指示書の誤りはプログラムが理由を出して止まる（終了コード 2）。値の確認幅は前日終値の ±15%。
- 縦軸は帯（本命・外れたとき）と実際の値動きの両方が必ず入るように毎回計算する。帯は縦軸が広がっても最小の見た目の太さで塗る。
- 帯から 2% 以上外れた日は「想定外の値動き」の札を付ける。
- 予想・成績はメール以外に保存しない。読み取りはメモ欄（見える文）と、その下の灰色の「予想データ」行から行う。
- 図は PNG（幅 1360px＝表示 680px の2倍、1枚 250KB 以内を目安）。SVG・外部URL・`<style>` は使わない。
- 表はすべて `table-layout:fixed;word-break:break-all;`、4列まで。
- テストは `.venv/bin/python -m pytest tests -q` がすべて通ること。

## 建てる人に任せられた細部の決定（設計書 §13）

- **形の○×**: 
  - 1日の方向: 寄り→大引けの変化の符号が予想と実際で同じなら○。どちらかの変化が ±0.1% 以内なら「横ばい」とし、両方横ばいのときも○。
  - 前場の形・後場の形: その場（前場は 09:00–11:30、後場は 12:30–15:30）の中で「高値と安値のどちらが先に来たか」が予想（折れ点の最大・最小の時刻）と実際（5分足の高値・安値の時刻）で同じなら○。予想または実際の値幅が 0.3% 未満の場は「横ばい」とし、両方横ばいなら○、片方だけなら×。
- **帯内率**: 各5分足の終値を、その足の終わりの時刻（始まり＋5分）での帯と比べる。
- **最大の外れ**: 帯の外に出た足のうち、帯の端から最も離れたもの（帯の中心値に対する %、符号つき）と、その足の時刻。
- **縦軸の余白**: 全体の値幅の 12%（最小でも前日終値の 0.3%）を上下に足す。
- **帯の最小の見た目の太さ**: 縦軸の範囲の 1.2%。
- **札の位置**: 採点欄は左上、想定外の札は右上。
- **ライブラリの用意**: 既存の `.venv`（`requirements-note.txt`）に yfinance は不要（朝のルーティンは JSON を読むだけ）。

## Tasks

### Task 1: 前営業日の5分足の取得（`fetch_nikkei_intraday.py`）

**Files:** Create `fetch_nikkei_intraday.py`, `tests/test_fetch_nikkei_intraday.py`

- [ ] テストを書く: 5分足の DataFrame（JST の時刻）と「今日」を渡すと、今日より前で最新の日付の足だけを選ぶ（月曜は金曜分）。`prev_close` はその日より前の日足の終値。足が 30 本未満なら `status` は `PARTIAL`、0 本なら `NO_DATA`。取得が2回失敗したら `status: ERROR` で保存し、終了コードは 0。
- [ ] 失敗を確認 → 実装 → 通ることを確認。
- [ ] コミット。

### Task 2: 指示書の確認とメモ欄の作成（`nikkei_forecast.py`）

**Files:** Create `nikkei_forecast.py`, `tests/test_nikkei_forecast.py`

- [ ] テストを書く: 必須の点（09:00・11:30・12:30・15:30）が無い／時刻が取引時間外・順番違い／値が ±15% の外 → `SpecError`。昼休みに点がある → エラー。`alt` は任意で、`alt.points` の時刻・値も同じ確認。
- [ ] テストを書く: `memo_lines(spec)` が `① 09:00 寄り 59,550：理由` の形、外れたときは `外れたとき 13:15 59,050：理由`、見出しに `帯 ±0.25%`、データ行が `予想データ 2026/12/17 帯±0.25% 09:00=59550 … 外れ 12:30=59500 …`。
- [ ] 実装 → 通ることを確認 → コミット。

### Task 3: 前日メモ欄の読み取り

- [ ] テストを書く: `parse_memo(text)` が、データ行があればそれを優先し、無ければメモ欄の文を読む。全角数字・全角コロン・カンマ・丸数字（①、NFKC で崩れたもの）を吸収する。Gmail PLAIN_TEXT 形（行の前後に空白、`*`）でも読める。読めなければ `None`。
- [ ] 実装 → 通る → コミット。

### Task 4: 採点

- [ ] テストを書く: 予想どおりの足 → 帯内100%・形3/3。全体が3%上にずれた足 → 帯内0%・最大外れ＋約2.7%・`big_miss` が真。欠けのある足 → 描けた本数で計算し `gaps` が真。形の判定（横ばいの扱い）。`score_line(score)` と `parse_score_line`、`history(lines)` が「直近10日: 帯内 平均○%・形 ○/30」を作る。
- [ ] 実装 → 通る → コミット。

### Task 5: 描画（予想図・答え合わせ図）

- [ ] テストを書く: `render_forecast`／`render_review` が PNG を書き、幅 1360px、250KB 以内。大きく外れたデータでも例外を出さず、縦軸の範囲に帯と実際の値動きがすべて入る（関数 `y_range` のテスト）。帯の最小の太さ。
- [ ] 実装（`STYLE` に色・帯の幅・余白を集約。前場・後場ごとに帯を塗り、昼休みは灰色、折れ点に丸数字、帯の外の足は赤）→ 通る → コミット。

### Task 6: CLI と欄の HTML

- [ ] テストを書く: `forecast` サブコマンドが `nk_forecast.png`・`forecast_section.html`・`manifest.json` を出す。`review` が前日メモと `nikkei_intraday.json` から `nk_review.png`・`review_section.html`・`score.json` を出す。日付が合わない／データが無い → 1行の注記だけの HTML（終了コード 0）。前日のメモが読めない → 欄を出さない（終了コード 3）。指示書の誤り → 終了コード 2。HTML の表はすべて `table-layout:fixed`、4列以内。
- [ ] 実装 → 通る → コミット。

### Task 7: Actions・書式シート・手順書・見本

**Files:** Modify `.github/workflows/Fetch_morning_r2.yml`, `docs/briefing-charts.md`; Create `docs/nikkei-forecast/README.md`（書式シート）、`docs/nikkei-forecast/forecaster-prompt.md`（予想担当の手順と起動の指示文）、`docs/nikkei-forecast/routine-snippet.md`（ルーティンへの貼り替え文）、`assets/nikkei_forecast/*.png`（見本4枚）、`tests/test_docs_consistency.py` に整合テストを追加。

- [ ] Actions に取得の手順（`continue-on-error: true`）とコミット対象を追加。
- [ ] 書式シート・手順書・貼り替え文を書く。整合テスト（手順書のファイル名・CLI 名がプログラムと合う、帯の幅の記述が `STYLE` と合う）。
- [ ] 見本4枚を作る（2026-12-17 の実データの5分足を使う）→ コミット・push。

### Task 8: 見本メールでの表示確認

- [ ] 表（4列以内）→ 図の順の本文を作り、`mailmag_charts.finalize` で cid と添付リストを作る。送る前に、全 table の `table-layout:fixed`、cid 番号と添付の数・順番、画像の幅とサイズを検査する。
- [ ] Gmail の create_draft（ts73103212@gmail.com だけ宛て）→ send。件名「【テスト】日経の値動き予想 見本 YYYY/MM/DD」。
- [ ] ユーザーに PC と iPhone の Gmail アプリで4枚とも表示されるかを確かめてもらう。了承後に貼り替え文を渡し、main への取り込みの了承を得る。
