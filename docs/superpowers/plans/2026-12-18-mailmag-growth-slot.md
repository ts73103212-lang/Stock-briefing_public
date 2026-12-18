# 新天地メルマガ分析（チーム版）グロース／スタンダード発掘枠 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 週末版のメールに「A プライム10選」と「B グロース／スタンダード10選（テーマ連動6＋数値発掘4）」を載せ、全フェーズの締切を「実行開始時刻 T0＋N分」の相対指定にする。

**Architecture:** 定量の発掘は新スクリプト `fetch_growth_scan.py`（JPX 上場銘柄一覧で市場区分、TradingView で数値）。テーマ連動の候補と裏取りは新エージェント `mm-growth-scout`（週末のみ、フェーズ1.5）。ほかは既存の手順書・エージェント定義・書式シートの改修で、文書の食い違いは `tests/test_docs_consistency.py` の文字列チェックで守る。

**Tech Stack:** Python 3（requests、openpyxl、既存の `tv_scanner.py`）、pytest、Markdown の手順書。

**Spec:** `docs/superpowers/specs/2026-12-18-mailmag-growth-slot-design.md`（以下「設計書」。§番号は設計書のもの）

## Global Constraints

- 個人用の分析。メルマガ本文・分析結果・発掘スクリプトの出力は `WORK/`（リポジトリ外または .gitignore 済み）にだけ置き、コミットしない。
- 出力書式は既存の `docs/mailmag-team/output-format.md` を踏襲（Gmail 用インライン style、表は4列まで、`table-layout:fixed`、フォント Meiryo UI）。
- Gmail 添付は10件まで。チャートは A上位5＋B上位5 の計10銘柄（既存の `mailmag_charts.py finalize` が10件以内にまとめる）。
- 締切の初期値: 平日 `T0+33分`、週末 `T0+45分`（設計書 §6.7）。固定の時刻（`7:27`・`8:00` など）は文書とエージェント定義に残さない。
- 発掘スクリプトの初期値: 売買代金 ≥ 1億円/日、時価総額 ≥ 100億円、RSI ≤ 80、上位60銘柄。scout の裏取り対象は最低15銘柄。
- B の推奨度は、グロース目線が「下」の週は★3まで。ETF（1357・1570）の入れ替えは A ブロックのみ。
- 平日版に B ブロックは足さない。Python の import は `tests` がリポジトリ直下から行う流儀（`import tv_scanner`）に合わせる。
- `requirements-note.txt` は note 用なので触らない。進行役が作る venv の install 行に `requests openpyxl` を足す（Task 5）。

## Review Focus

1. JPX の一覧で、コードが数値セル（`1301`）の銘柄と英数字（`285A`）の銘柄が混在する → どちらも4文字の文字列に正規化される（Task 1）。
2. TradingView の行に None が混ざる（上場直後で EMA25・3か月騰落が無い）→ 落ちずに、足切りで除外されるか、その項目の点が0になる（Task 1）。
3. 足切りを通る銘柄が60未満・0件でも、エラーにせず `status: "OK"` と少ない件数（0件なら空の `stocks`）で返す（Task 2）。
4. `--codes` に、JPX 一覧に無いコードや TradingView に無いコードが混ざる → `missing` に列挙して返し、落ちない（Task 2）。
5. 何時に実行しても打ち切られない: 文書・エージェント定義に絶対時刻が残らない（Task 3）。
6. グロース／スタンダードが足りない週にプライムで黙って埋めない: B ブロックの「空き」表記と PM のチェックが書かれている（Task 4・7）。

---

## ファイル構成

| ファイル | 役割 | 区分 |
|---|---|---|
| `fetch_growth_scan.py` | JPX 一覧の取り込み、TradingView の数値取得、足切り・採点、`scan`／`merge-spec` の CLI | 新規 |
| `tests/test_fetch_growth_scan.py` | 上記のオフラインテスト | 新規 |
| `tv_scanner.py` / `tests/test_tv_scanner.py` | `Query.offset()` を追加（ページ送り） | 変更 |
| `.claude/agents/mm-growth-scout.md` | 新担当（sonnet、週末のみ） | 新規 |
| `.claude/agents/mm-{reader,market,stock-checker,watchlist,analyst,pm}.md` | 締切の相対化、各担当の追加分 | 変更 |
| `docs/mailmag-team/{README,orchestrator-prompt,output-format}.md` | 時間割、フェーズ1.5、A／B の書式とチェック | 変更 |
| `tests/test_docs_consistency.py` | 文書の食い違いを守る文字列チェックを追記 | 変更 |

実行は `python3 -m pytest <ファイル> -v`（リポジトリ直下）。この環境では `matplotlib` が未導入のため `tests/test_mailmag_charts.py` は読み込みに失敗する（今回の変更とは無関係。見たいときは `pip install matplotlib pandas yfinance fonttools Pillow` を先に）。

---

### Task 1: 発掘スクリプトの核（市場区分の取り込み・足切り・採点）

**Files:**
- Create: `fetch_growth_scan.py`
- Test: `tests/test_fetch_growth_scan.py`

**Interfaces:**
- Produces（Task 2 が使う。すべて `fetch_growth_scan.py`）:
  - 定数: `TARGET_MARKETS = ("グロース", "スタンダード")`、`MIN_TURNOVER_OKU = 1.0`、`MIN_MARKET_CAP_OKU = 100.0`、`MAX_RSI = 80.0`、`TOP_N = 60`
  - `normalize_market(raw: str) -> str` — `"グロース（内国株式）"`→`"グロース"`、同様に `"スタンダード（内国株式）"`・`"プライム（内国株式）"`。それ以外（ETF・REIT・外国株など）は文字列のまま返す
  - `parse_jpx_universe(path: str | Path) -> dict[str, dict]` — `data_j.xlsx` の全行を `{"1301": {"name": "極洋", "market": "プライム", "sector33": "水産・農林業"}}` の形に。コードは4文字の文字列
  - `build_row(entry: dict, tv: dict) -> dict` — `entry` は上の値1件、`tv` は TradingView の行（列名は下記）。返す dict のキー: `code, name, market, sector33, close, change, volume, vol_ratio, turnover_oku, market_cap_oku, rsi, ema5, ema25, dev25, perf_1m, perf_3m, score, passes`
  - `passes_filter(row: dict) -> bool`
  - `score_row(row: dict) -> float`
  - `select_candidates(universe: dict, tv_rows: list[dict], top_n: int = TOP_N) -> tuple[int, list[dict]]` — 戻りは（足切りを通った件数, スコア降順の上位 `top_n` 行）
- TradingView の列（`tv` のキー）: `name`（コード）、`close`、`change`、`volume`、`average_volume_10d_calc`、`market_cap_basic`（円）、`RSI`、`EMA5`、`EMA25`、`Perf.1M`、`Perf.3M`。`ticker` は `"TSE:3905"`。

- [x] **Step 1: 失敗するテストを書く** — `tests/test_fetch_growth_scan.py`。テスト用の `data_j.xlsx` は `openpyxl.Workbook()` で一時ファイルに作る（列は JPX と同じ `日付, コード, 銘柄名, 市場・商品区分, 33業種コード, 33業種区分, 17業種コード, 17業種区分, 規模コード, 規模区分`）。

```python
def test_normalize_market():
    assert normalize_market("グロース（内国株式）") == "グロース"
    assert normalize_market("ETF・ETN") == "ETF・ETN"

def test_parse_jpx_universe_mixes_numeric_and_alnum_codes(tmp_path):
    # 行: (20261130, 1301, "極洋", "プライム（内国株式）", ..., "水産・農林業") と (20261130, "285A", "キオクシアHD", "プライム（内国株式）", ...)
    u = parse_jpx_universe(xlsx)
    assert u["1301"] == {"name": "極洋", "market": "プライム", "sector33": "水産・農林業"}
    assert "285A" in u and all(len(k) == 4 for k in u)

def test_score_row_pinned_example():
    row = {"vol_ratio": 3.0, "ema5": 110, "ema25": 100, "perf_1m": 15.0, "dev25": 10.0, "perf_3m": 5.0}
    assert score_row(row) == 78.0     # 出来高 18 + EMA 25 + 1か月 10 + 乖離 15 + 3か月 10

def test_score_row_all_none_is_zero_and_does_not_raise():
    assert score_row({k: None for k in ("vol_ratio","ema5","ema25","perf_1m","dev25","perf_3m")}) == 0.0

def test_passes_filter_boundaries():
    base = {"turnover_oku": 1.0, "market_cap_oku": 100.0, "rsi": 80.0}
    assert passes_filter(base)
    assert not passes_filter({**base, "turnover_oku": 0.99})
    assert not passes_filter({**base, "market_cap_oku": 99.9})
    assert not passes_filter({**base, "rsi": 80.1})
    assert not passes_filter({**base, "rsi": None})

def test_build_row_with_missing_values_does_not_raise():
    # 上場直後: EMA25・Perf.3M・average_volume_10d_calc が None → 例外なし、vol_ratio/dev25/perf_3m は None、passes は False
def test_select_candidates_keeps_only_target_markets_sorted_and_capped():
    # universe にプライム1・グロース2・スタンダード1・足切り未達1。top_n=2 → hits==3、返り値2件でスコア降順、プライムは含まれない
```

- [x] **Step 2: 失敗を確かめる** — `python3 -m pytest tests/test_fetch_growth_scan.py -v` → `ModuleNotFoundError: fetch_growth_scan`。
- [x] **Step 3: `fetch_growth_scan.py` に上記の定数と関数を実装する。**
  - `vol_ratio = volume / average_volume_10d_calc`（平均が None か 0 なら None）。`turnover_oku = close × average_volume_10d_calc / 1e8`、`market_cap_oku = market_cap_basic / 1e8`、`dev25 = (close / ema25 − 1) × 100`、数値は小数1〜2桁に丸める。
  - `score_row` の式（初期値。変えたら設計書 §6.1 に反映）: 出来高 `min(vol_ratio,5)/5×30`、`ema5>ema25` で+25、1か月 `min(max(perf_1m,0),30)/30×20`、`-5≤dev25≤25` で+15、3か月は `≥0` で+10・`-30〜0` で+5・それ未満は0。None の項目は0点。合計を小数1桁に丸める。
  - `passes_filter` は `turnover_oku ≥ MIN_TURNOVER_OKU`、`market_cap_oku ≥ MIN_MARKET_CAP_OKU`、`rsi` が None でなく `≤ MAX_RSI`（すべて以上・以下を含む）。
  - `select_candidates` は `tv["name"]` を JPX のコードと突き合わせ、市場が `TARGET_MARKETS` の銘柄だけ `build_row` する。
- [x] **Step 4: テストが通ることを確かめる** — 同じコマンドで全件 PASS。
- [x] **Step 5: コミット**

```bash
git add fetch_growth_scan.py tests/test_fetch_growth_scan.py
git commit -m "feat: growth/standard scan core (JPX universe, filter, score)"
```

---

### Task 2: 取得と CLI（JPX ダウンロード・TradingView のページ送り・scan・merge-spec）

**Files:**
- Modify: `tv_scanner.py`、`tests/test_tv_scanner.py`、`fetch_growth_scan.py`、`tests/test_fetch_growth_scan.py`

**Interfaces:**
- Consumes: Task 1 の関数・定数。`tv_scanner.Query`／`col`。
- Produces（Task 5・6 の手順書が使うコマンドの正体）:
  - `tv_scanner.Query.offset(self, start: int) -> Query` — 件数（`limit` の値）を保ったまま開始位置を `start` にする（`range = [start, start + 件数]`）。
  - `JPX_URL = "https://www.jpx.co.jp/markets/statistics-equities/misc/tvdivq0000001vg2-att/data_j.xlsx"`、`TV_COLUMNS: list[str]`、`TV_PAGE = 500`、`TV_MAX_PAGES = 8`
  - `download_jpx(dest: Path) -> Path` — `requests.get`（User-Agent 付き、timeout 付き、HTTP 4xx/5xx は例外）で `dest` に保存。
  - `fetch_tv_rows(codes: list[str] | None = None) -> list[dict]` — `codes` なし: 日本市場を `market_cap_basic ≥ 100億円` で絞り、時価総額の降順に `TV_PAGE` 件ずつ `offset` で `TV_MAX_PAGES` ページまで取る。`codes` あり: `col("name").isin(codes)` だけで1回取る。
  - `merge_chart_spec(base: dict, extra: dict) -> dict` — `jp` を `code` で重複排除して結合（`base` が先）。`us` は `base` のまま。入力は書き換えない。
  - `main(argv: list[str] | None = None) -> int` — サブコマンド:
    - `scan --out-dir DIR [--codes 3905,4755]` — `--codes` なしは `DIR/jpx_universe.json`（全銘柄）と `DIR/growth_scan.json`（`{"fetched_at": "YYYY-MM-DD HH:MM JST", "status": "OK", "total_hits": 足切り通過数, "universe_counts": {"グロース": n, "スタンダード": n}, "stocks": [...上位60行]}`）を書く。`--codes` あり: `DIR/growth_codes.json`（`{"fetched_at", "status": "OK", "stocks": [...指定コードの build_row（足切り前・passes 付き）], "missing": [取得できなかったコード], "missing_reason": {コード: "JPX一覧に無い" | "対象外の市場（プライム等）" | "TradingViewに無い"}}`）。
    - `merge-spec --base PATH --extra PATH` — 結合して `--base` に上書きする。
    - どのコマンドも失敗時は `{"fetched_at", "status": "ERROR", "error": "..."}` を出力ファイルに書き、`1` を返す（`fetch_stophigh.py` と同じ流儀）。成功は `0`。

- [x] **Step 1: 失敗するテストを書く**
  - `tests/test_tv_scanner.py` に `test_offset_keeps_size`: `Query().limit(50).offset(100).payload()["range"] == [100, 150]`。
  - `tests/test_fetch_growth_scan.py` に（`download_jpx` と `fetch_tv_rows` は `mock.patch` で差し替え、ネットワークに出ない）:
    - `test_scan_writes_universe_and_growth_scan`: 小さな JPX xlsx（プライム1・グロース2・スタンダード1）と TV 行を渡す。`main(["scan","--out-dir",d])==0`、`growth_scan.json` の `status=="OK"`・`stocks` にプライムが無い・`universe_counts` が合う、`jpx_universe.json` に4銘柄とも入る。
    - `test_scan_zero_hits_is_ok_not_error`: 足切りを通る銘柄が0 → `status=="OK"`、`stocks==[]`、戻り値 `0`（Review Focus 3）。
    - `test_scan_error_is_written_and_returns_1`: `download_jpx` が例外 → `growth_scan.json` が `status=="ERROR"` と `error` を持ち、戻り値 `1`。
    - `test_codes_mode_lists_missing`: `--codes 3905,9999,7203`（9999 は JPX に無い、7203 はプライム）→ `growth_codes.json` の `stocks` に 3905、`missing` に `"9999"` と `"7203"`（プライムは対象外として missing に入れ、理由は `missing_reason` の辞書に書く）。落ちない（Review Focus 4）。
    - `test_merge_chart_spec_dedupes_by_code_and_keeps_us_and_inputs`: 同じ `code` は `base` を採用、`us` は `base` のまま、引数の dict が変更されない。
    - `test_merge_spec_cli_overwrites_base`: 一時ファイルで `main(["merge-spec",...])`。
- [x] **Step 2: 失敗を確かめる** — `python3 -m pytest tests/test_tv_scanner.py tests/test_fetch_growth_scan.py -v` → 新しいテストが FAIL。
- [x] **Step 3: 実装する** — `Query.offset`、上記の関数、`if __name__ == "__main__": raise SystemExit(main())`。`fetched_at` は JST（`fetch_stophigh.py` の `now_jst` と同じ形式）。`fetch_tv_rows` は取得件数が `TV_PAGE` 未満のページで止める。
- [x] **Step 4: 通ることを確かめる** — 同じコマンドで全件 PASS。
- [x] **Step 5: 実環境で1回だけ実行する** — `cd <repo> && python3 fetch_growth_scan.py scan --out-dir /tmp/claude-0/s/550226940784/scratchpad/growth_live` → 戻り値0、`growth_scan.json` の `stocks` が数十件、すべての `market` が `グロース` か `スタンダード`、`jpx_universe.json` にグロース約593・スタンダード約1,552が入る。足切りの水準が厳しすぎ・緩すぎで、60件に遠く及ばない（または全件通る）ときは定数を調整し、設計書 §6.1 の初期値も書き換える。続けて `--codes 3905` も実行して `growth_codes.json` を確認する。
- [x] **Step 6: コミット**

```bash
git add tv_scanner.py tests/test_tv_scanner.py fetch_growth_scan.py tests/test_fetch_growth_scan.py
git commit -m "feat: growth scan CLI (JPX download, TradingView paging, scan/codes/merge-spec)"
```

---

### Task 3: 締切を「実行開始時刻 T0＋N分」に相対化する

**Files:**
- Modify: `docs/mailmag-team/orchestrator-prompt.md`、`docs/mailmag-team/README.md`、`.claude/agents/mm-{reader,market,stock-checker,watchlist,analyst,pm}.md`
- Test: `tests/test_docs_consistency.py`

**Interfaces:**
- Consumes: 設計書 §6.7 の時間割。
- Produces: 進行役が各エージェントに渡す「締切」の言い方 — `T0+N分`（N は分）。Task 5・6・7 の文書はこの言い方を使う。

- [x] **Step 1: 失敗するテストを書く**（`tests/test_docs_consistency.py` の末尾）

```python
import re
MM_AGENTS = ["mm-reader", "mm-market", "mm-stock-checker", "mm-watchlist", "mm-analyst", "mm-pm"]

def test_mailmag_deadlines_are_relative_to_start():
    files = ["docs/mailmag-team/README.md", "docs/mailmag-team/orchestrator-prompt.md"] + \
            [f".claude/agents/{a}.md" for a in MM_AGENTS]
    for rel in files:
        assert not re.search(r"\b[78]:\d\d", _t(rel)), f"{rel} に固定の時刻が残っている"
    o = _t("docs/mailmag-team/orchestrator-prompt.md")
    assert "T0=$(date +%s)" in o and "T0+33分" in o and "T0+45分" in o and "timeline.txt" in o
    for a in MM_AGENTS:
        assert "進行役から渡される締切" in _t(f".claude/agents/{a}.md"), a
```

- [x] **Step 2: 失敗を確かめる** — `python3 -m pytest tests/test_docs_consistency.py::test_mailmag_deadlines_are_relative_to_start -v` → FAIL。
- [x] **Step 3: `orchestrator-prompt.md` を書き換える。** 入れる内容:
  - 冒頭の最優先事項を「**締切 `deadline` までにメールを送ること**（平日 `T0+33分`、週末 `T0+45分`）」に。起動が何時でも同じ（ルーティンでも手動でも）と書く。
  - 共通の約束に、`T0=$(date +%s)` を最初に記録し、`echo "T0=$T0 deadline=T0+<N>分(<平日|週末>)" > $WORK/timeline.txt` と、経過分を出す `MIN=$(( ($(date +%s) - T0) / 60 ))` を使うことを書く。日付・曜日は従来どおり `TZ=Asia/Tokyo date` で決める（UTC との取り違えを避ける理由の説明は、固定時刻を使わず一般形で書き直す）。
  - フェーズ見出しの時刻をすべて設計書 §6.7 の表の `T0+a〜b分` に置き換える（平日と週末で別表。週末にはフェーズ1.5 の行を入れる。中身は Task 6）。
  - 「時間が足りないとき」を相対化: フェーズ1・2が各フェーズ終了時刻（平日 `T0+20分`、週末 `T0+28分`）を過ぎたら、その担当の報告なしで進む。PM は平日 `T0+30分`、週末 `T0+41分` を過ぎても終わらなければ、アナリストの下書きのまま進む。締切の6分前（平日 `T0+27分`、週末 `T0+39分`）を過ぎたら PM を飛ばして送る。
  - エージェントへの依頼に「締切は `T0+N分`。いまは T0 から M 分」と必ず添える。
- [x] **Step 4: `README.md` と6つのエージェント定義を書き換える。** `README.md` の冒頭の「定期タスク 7:27 起動、8:00 までに送信」は「実行開始時刻 T0 から平日33分・週末45分以内に送信（ルーティンでも手動でも同じ）」に。エージェント定義の「**8:00 までに下書きを届ける必要があるので、10分以内に終える**こと」は「**進行役から渡される締切までに届ける必要があるので、10分以内に終える**こと」に。`mm-analyst`・`mm-pm` は既存の「8分以内」「7分以内」の近くに「締切は進行役から渡される締切（T0＋分）」の一文を足す。PM の `7:57` が出る箇所があれば同様に直す。
- [x] **Step 5: 通ることを確かめる** — Step 2 のコマンド → PASS。`grep -rnE "\b[78]:[0-9]{2}" docs/mailmag-team .claude/agents/mm-*.md` が空。
- [x] **Step 6: コミット**

```bash
git add docs/mailmag-team .claude/agents/mm-*.md tests/test_docs_consistency.py
git commit -m "docs: mailmag team deadlines relative to start time T0"
```

---

### Task 4: 週末の出力書式（A／B ブロック・安全チェック・ETF・チェックリスト）

**Files:**
- Modify: `docs/mailmag-team/output-format.md`
- Test: `tests/test_docs_consistency.py`

**Interfaces:**
- Produces: 週末版の書式の呼び名 — 「A プライム10選」「B グロース／スタンダード10選」。Task 6・7 のエージェント定義がこの呼び名を使う。

- [x] **Step 1: 失敗するテストを書く**

```python
def test_output_format_weekend_ab_blocks():
    t = _t("docs/mailmag-team/output-format.md")
    for s in ("A プライム10選", "B グロース／スタンダード10選", "当チームの発掘枠・新天地さんの見立てではありません",
              "テーマ連動6", "発掘4", "メルマガ言及", "◎/○/発掘", "A上位5＋B上位5",
              "空き", "プライムで埋めない", "★3", "逆指値", "安全チェック", "増資", "継続企業", "Aブロックだけ"):
        assert s in t, s
    assert "（プライム10・グロース10）" not in t
```

- [x] **Step 2: 失敗を確かめる** — `python3 -m pytest tests/test_docs_consistency.py::test_output_format_weekend_ab_blocks -v` → FAIL。
- [x] **Step 3: `output-format.md` を設計書 §6.4・§6.5 のとおりに書き換える。**
  - 冒頭: 「週末は…20選（プライム10・グロース10）」を「週末は A プライム10選＋B グロース／スタンダード10選（テーマ連動6＋発掘4）の20選」に。
  - ①: 平日の10選はそのまま。週末は A・B の2表。B の見出しは「B グロース／スタンダード10選（当チームの発掘枠・新天地さんの見立てではありません）」。列と見本の形は既存の4列＋「提案理由」行のまま。銘柄の2行目は「市場区分・セクター」。提案理由（50字以内）に、枠（テーマ連動／発掘）、メルマガ言及（◎/○/発掘）、「小ロットと逆指値が前提」を入れる。
  - ②: チャート画像は週末は「A上位5＋B上位5」の計10銘柄。B の各銘柄に「安全チェック」の1行（流動性・増資・継続企業・赤字・決算日・信用規制の結果）を足す。
  - 「グロース／スタンダード用の安全チェックと採点」の節を新設: 減点と注意書きの対象（直近3か月以内の公募増資・第三者割当・MSワラント、継続企業の疑義、継続赤字、日々公表・信用規制、1週間以内の決算発表、売買代金の急な細り）。推奨度は「テーマ適合・資金流入・トレンド・材料」の加点から付け、メルマガの裏付けは要らない。③のグロース目線が「下」の週は B の推奨度を★3までにする。
  - B が10銘柄に満たないときは、プライムで埋めない（「プライムで埋めない」と明記）。表の末尾に「空き: n枠。理由: …」を書く。
  - ETF のルールに「週末は A ブロックだけで入れ替える（B は入れ替えない）」を追記（「Aブロックだけ」の語を使う）。
  - 検証メモに、B の構成（テーマ連動k／発掘m）、発掘リスト（`growth_scan.json`）が使えたか、使ったテーマ、を書く旨を追記。
  - 送信前チェックに追記: 週末は A10・B10（または空き表記）か、B に市場区分と安全チェックがあるか、B に「当チームの独自提案」の明示があるか、チャートが A5＋B5 か、ETF が A のみか、B のグロース目線による★上限を守っているか。
- [x] **Step 4: 通ることを確かめる** — Step 2 のコマンド → PASS。
- [x] **Step 5: コミット**

```bash
git add docs/mailmag-team/output-format.md tests/test_docs_consistency.py
git commit -m "docs: weekend output format with prime block A and growth/standard block B"
```

---

### Task 5: 読解担当・市場目線担当の追加分と、進行役の準備フェーズ

**Files:**
- Modify: `.claude/agents/mm-reader.md`、`.claude/agents/mm-market.md`、`docs/mailmag-team/orchestrator-prompt.md`
- Test: `tests/test_docs_consistency.py`

**Interfaces:**
- Consumes: Task 3 の締切の言い方。Task 2 の `fetch_growth_scan.py scan` の出力（`$WORK/growth/jpx_universe.json`、`growth_scan.json`）。
- Produces: `$WORK/themes.md`（Task 6 の scout が読む）。候補表の「市場区分」列。`market.md` の「グロース市場の地合い」欄（Task 7 のアナリストが読む）。

- [x] **Step 1: 失敗するテストを書く**

```python
def test_reader_market_and_prep_for_growth_slot():
    r = _t(".claude/agents/mm-reader.md")
    for s in ("WORK/themes.md", "株探のテーマ名", "関連する技術・キーワード", "3〜5", "市場区分", "jpx_universe.json", "不明"):
        assert s in r, s
    m = _t(".claude/agents/mm-market.md")
    for s in ("グロース市場の地合い", "2516", "ラッセル2000", "取得不可"):
        assert s in m, s
    o = _t("docs/mailmag-team/orchestrator-prompt.md")
    assert "requests openpyxl" in o and "fetch_growth_scan.py scan --out-dir $WORK/growth" in o
```

- [x] **Step 2: 失敗を確かめる** — `python3 -m pytest tests/test_docs_consistency.py::test_reader_market_and_prep_for_growth_slot -v` → FAIL。
- [x] **Step 3: `mm-reader.md` を変更する（設計書 §6.2）。** 出力に `WORK/themes.md` を追加（メルマガが今注目しているテーマを3〜5個。各テーマに: テーマ名／株探のテーマ名の候補／関連する技術・キーワード／メルマガのどの記述か／強調の有無）。候補銘柄リストの表に「市場区分」列を足し、`WORK/growth/jpx_universe.json`（無い、または平日は「不明」）で引く。`chart_spec.json` の形は変えない。
- [x] **Step 4: `mm-market.md` を変更する（設計書 §6.6）。** 出力に「グロース市場の地合い」欄を追加: グロース250連動の代理指標（ETF 2516.T の日足の位置と出来高）、米小型株（ラッセル2000連動など）、米金利、新興の売買代金。取れないものは「取得不可」と書く。この欄が③のグロース目線と B の★上限の根拠になる旨も書く。
- [x] **Step 5: `orchestrator-prompt.md` のフェーズ0を変更する。** venv の install 行に `requests openpyxl` を足す。週末のみ、準備の最後にバックグラウンドで `cd <リポジトリ> && .venv/bin/python fetch_growth_scan.py scan --out-dir $WORK/growth` を起動する（`ERROR` や失敗でも止めない）。
- [x] **Step 6: 通ることを確かめる** — Step 2 のコマンド → PASS。
- [x] **Step 7: コミット**

```bash
git add .claude/agents/mm-reader.md .claude/agents/mm-market.md docs/mailmag-team/orchestrator-prompt.md tests/test_docs_consistency.py
git commit -m "docs: reader themes/market segment, growth sentiment, weekend scan prep"
```

---

### Task 6: 新担当 `mm-growth-scout` とフェーズ1.5

**Files:**
- Create: `.claude/agents/mm-growth-scout.md`
- Modify: `docs/mailmag-team/orchestrator-prompt.md`
- Test: `tests/test_docs_consistency.py`

**Interfaces:**
- Consumes: Task 5 の `themes.md`・`growth/growth_scan.json`・`growth/jpx_universe.json`。Task 2 の `scan --codes`・`merge-spec`。Task 4 の「安全チェック」の定義。
- Produces: `$WORK/growth.md`（表: コード｜銘柄名｜市場区分｜枠（テーマ連動/発掘）｜対応するテーマ｜数値｜裏付け強/中/弱/矛盾あり｜安全チェック。最低15銘柄）、`$WORK/chart_spec_growth.json`（`chart_spec.json` と同じ形）。進行役が `merge-spec` で `chart_spec.json` に結合する。

- [x] **Step 1: 失敗するテストを書く**

```python
def test_growth_scout_agent_and_phase_1_5():
    a = _t(".claude/agents/mm-growth-scout.md")
    assert a.startswith("---") and "name: mm-growth-scout" in a and "model: sonnet" in a
    for s in ("進行役から渡される締切", "WORK/themes.md", "growth_scan.json", "jpx_universe.json",
              "https://kabutan.jp/themes/?theme=", "fetch_growth_scan.py scan --out-dir", "--codes",
              "テーマ連動", "発掘", "15銘柄", "WORK/growth.md", "chart_spec_growth.json", "安全チェック", "8分以内"):
        assert s in a, s
    o = _t("docs/mailmag-team/orchestrator-prompt.md")
    for s in ("フェーズ1.5", "mm-growth-scout", "T0+13〜21分", "fetch_growth_scan.py merge-spec", "chart_spec_growth.json"):
        assert s in o, s
```

- [x] **Step 2: 失敗を確かめる** — `python3 -m pytest tests/test_docs_consistency.py::test_growth_scout_agent_and_phase_1_5 -v` → FAIL。
- [x] **Step 3: `mm-growth-scout.md` を書く。** 既存のエージェント定義と同じ形（frontmatter `name`・`description`・`model: sonnet`、最初に README と output-format を読む、入力・出力・やらないこと・進行役への返答5行以内）。**8分以内**、締切は「進行役から渡される締切」。手順は設計書 §6.3 のとおり:
  1. `themes.md` の各テーマで `https://kabutan.jp/themes/?theme=<テーマ名をURLエンコード>` を `curl` で取り、`/stock/?code=` の銘柄コードを集める（複数ページあれば続きも）。`jpx_universe.json` でグロース／スタンダードだけ残し、`.venv/bin/python fetch_growth_scan.py scan --out-dir $WORK/growth --codes <コード,...>` で数値を得る（`passes` が偽のものは除く）。→ テーマ連動の候補
  2. `growth_scan.json` の上位から、1. に無い銘柄を取る。→ 発掘の候補
  3. 合わせて最低15銘柄を、IR・ニュース・増資・決算日・流動性で裏取りし、裏付け強/中/弱/矛盾ありを付ける。時間が足りなければ確認できた分だけ（確認できなかった銘柄を明記）
  4. 銘柄ごとに「安全チェック」（output-format.md の節）の結果を書く
  5. `growth.md` を書き、最終候補を `chart_spec_growth.json`（`{"jp": [{"code":..., "name":...}], "us": []}`）に書いて JSON が壊れていないか確かめる
  - `growth_scan.json` が無い・`ERROR` のときは、テーマ連動の候補だけで進め、その旨を `growth.md` の冒頭に書く。
  - 推奨度は付けない。メルマガの本文をそのまま長く書き写さない。リポジトリにファイルを書かない。
- [x] **Step 4: `orchestrator-prompt.md` にフェーズ1.5（週末のみ）を足す。** `T0+13〜21分`、`mm-growth-scout` を起動。終わったら `.venv/bin/python fetch_growth_scan.py merge-spec --base $WORK/chart_spec.json --extra $WORK/chart_spec_growth.json` を実行してからフェーズ2のチャート描画に進む。フェーズ2（週末）は `T0+21〜28分`。`growth.md` が `T0+21分` までに出なければ、scout 抜きで進み、アナリストに「B 未着」と伝える（B は空き表記）。
- [x] **Step 5: 通ることを確かめる** — Step 2 のコマンド → PASS。
- [x] **Step 6: 株探のテーマページを1つ実際に確かめる** — `curl -sL -A "Mozilla/5.0" "https://kabutan.jp/themes/?theme=%E3%83%87%E3%83%BC%E3%82%BF%E3%82%BB%E3%83%B3%E3%82%BF%E3%83%BC"` から `/stock/?code=` を抜き、1ページで取れる件数と、2ページ目以降の取り方（リンクの形）を確かめる。違いがあれば、`mm-growth-scout.md` の手順に書き足す。
- [x] **Step 7: コミット**

```bash
git add .claude/agents/mm-growth-scout.md docs/mailmag-team/orchestrator-prompt.md tests/test_docs_consistency.py
git commit -m "feat: mm-growth-scout agent and weekend phase 1.5"
```

---

### Task 7: アナリストと PM の週末ルール

**Files:**
- Modify: `.claude/agents/mm-analyst.md`、`.claude/agents/mm-pm.md`
- Test: `tests/test_docs_consistency.py`

**Interfaces:**
- Consumes: Task 4 の書式、Task 6 の `growth.md`、Task 5 の `market.md` のグロース地合い欄。

- [x] **Step 1: 失敗するテストを書く**

```python
def test_analyst_and_pm_weekend_ab_rules():
    a = _t(".claude/agents/mm-analyst.md")
    for s in ("WORK/growth.md", "A プライム10選", "B グロース／スタンダード10選", "メルマガの裏付けは要らない",
              "プライムで埋めない", "空き", "A上位5＋B上位5", "★3"):
        assert s in a, s
    p = _t(".claude/agents/mm-pm.md")
    for s in ("A10・B10", "空き", "市場区分", "安全チェック", "当チームの独自提案", "Aブロックだけ", "A5＋B5", "★3"):
        assert s in p, s
```

- [x] **Step 2: 失敗を確かめる** — `python3 -m pytest tests/test_docs_consistency.py::test_analyst_and_pm_weekend_ab_rules -v` → FAIL。
- [x] **Step 3: `mm-analyst.md` を変更する（設計書 §6.8）。** 入力に `WORK/growth.md` を追加。週末は A と B を別々に選ぶ: A は従来どおり（検証で裏付け強/中を優先）、B は `growth.md` から選び、メルマガの裏付けは要らない（テーマ適合・資金流入・トレンド・材料の加点と安全チェックの減点で付ける）。B はテーマ連動6・発掘4を目安にし、足りなければプライムで埋めない（「空き: n枠。理由」を書く）。③のグロース目線が「下」なら B の推奨度は★3まで。チャートは A上位5＋B上位5 に `{{chart:jp_<コード>}}`。ETF の入れ替えは A のみ。B の各銘柄に市場区分と安全チェックの1行を書く。
- [x] **Step 4: `mm-pm.md` を変更する。** 確認項目に追加: 週末は A10・B10（または理由付きの空き）か／B にプライム銘柄が混ざっていないか（市場区分で確認）／B の各銘柄に市場区分と安全チェックがあるか／B の見出しに「当チームの独自提案」の明示があるか／チャートが A5＋B5 か／ETF の入れ替えが Aブロックだけか／B の推奨度が目線に合っているか（目線が下なら★3まで）。直した点は `review.md` に書く。
- [x] **Step 5: 通ることを確かめる** — Step 2 のコマンド → PASS。
- [x] **Step 6: コミット**

```bash
git add .claude/agents/mm-analyst.md .claude/agents/mm-pm.md tests/test_docs_consistency.py
git commit -m "docs: analyst and PM rules for the weekend A/B blocks"
```

---

### Task 8: README の更新と最終確認

**Files:**
- Modify: `docs/mailmag-team/README.md`
- Test: `tests/test_docs_consistency.py`

- [x] **Step 1: 失敗するテストを書く**

```python
def test_mailmag_readme_lists_growth_scout_and_scan():
    t = _t("docs/mailmag-team/README.md")
    for s in ("mm-growth-scout", "fetch_growth_scan.py", "フェーズ1.5", "T0+45分", "T0+33分", "テーマ連動6"):
        assert s in t, s
    for a in MM_AGENTS + ["mm-growth-scout"]:
        assert (REPO / f".claude/agents/{a}.md").exists(), a
```

- [x] **Step 2: 失敗を確かめる** — `python3 -m pytest tests/test_docs_consistency.py::test_mailmag_readme_lists_growth_scout_and_scan -v` → FAIL。
- [x] **Step 3: `README.md` を更新する。** 役割表に `mm-growth-scout`（sonnet、週末のみ。テーマ連動と数値発掘の候補・裏取り）を足し、`fetch_growth_scan.py` の説明（JPX で市場区分、TradingView で数値、出力は `WORK/growth/` でコミットしない）、週末のフェーズ1.5、締切（平日 `T0+33分`・週末 `T0+45分`）、B ブロックの構成（テーマ連動6＋発掘4、グロースとスタンダードは混ぜる）を書く。
- [x] **Step 4: 通ることを確かめる** — Step 2 のコマンド → PASS。
- [x] **Step 5: 関連テストをまとめて実行する** — `python3 -m pytest tests/test_tv_scanner.py tests/test_fetch_growth_scan.py tests/test_docs_consistency.py -v` → 全件 PASS。続けて `pip install matplotlib pandas yfinance fonttools Pillow` のあと `python3 -m pytest tests/test_mailmag_charts.py -v` → 既存どおり PASS（チャート側を変えていないことの確認）。
- [x] **Step 6: 試し実行の手順をユーザーに渡す** — 設計書 §7 の最後の2項目は、メール送信を伴うのでこのセッションでは行わない。ユーザーが週末版を「試し実行」（件名に【試し】）で、朝と午後の2回走らせて確認する。見るところ: B に10銘柄（または理由付きの空き）、チャートが添付10件以内、どの時刻に始めても打ち切られない。
- [x] **Step 7: コミットしてプッシュ**

```bash
git add docs/mailmag-team/README.md tests/test_docs_consistency.py
git commit -m "docs: mailmag team README for the growth slot and relative deadlines"
git push -u origin claude/stoic-lovelace-8jgkfw
```

---

## 実装メモ（2026-12-18 実行時）

- 実データ: `growth_scan.json` は足切り通過233件→上位60件（グロース19・スタンダード41）。`jpx_universe.json` はグロース593・スタンダード1,552。足切り・採点の初期値は変更なし。
- 株探のテーマページ: 1ページ15銘柄・コード順、`&market=3`（グロース）/`&market=2`（スタンダード）で絞れ、続きは `&page=n`。毎ページ指数などのコード（0000 等）が混ざるが JPX 照合で落ちる。`mm-growth-scout.md` に反映。
- 判断: `T0=$(date +%s)`（エポック秒は時間帯に依らない。設計書の `TZ=Asia/Tokyo` 付きと同値）。scout の時間は計画どおり8分（フェーズ1.5の枠に合わせる。設計書 §6.3 の10分より短い）。
- テストの実行時、Step 2 の失敗の確認は各テストを先に追加して行った（Step 5 の `test_mailmag_charts.py` は matplotlib 等を入れて10件 PASS）。

## Self-Review（作成者の確認結果）

- **設計書の網羅:** §6.1→Task 1・2、§6.2→Task 5、§6.3→Task 6、§6.4・§6.5→Task 4（採点の運用は Task 7）、§6.6→Task 5、§6.7→Task 3・6、§6.8→Task 7・8、§7 の検証→Task 2 Step 5、Task 6 Step 6、Task 8 Step 5〜6。
- **型・名前の一致:** `build_row` のキー（`turnover_oku`・`market_cap_oku`・`dev25`・`perf_1m`・`perf_3m`・`vol_ratio`・`passes`）は Task 1 で定義し、Task 2 の出力・Task 6 の `passes` の扱いと一致。コマンド名 `scan --out-dir`／`--codes`／`merge-spec` は Task 2 で定義し、Task 5・6 の文書と一致。ブロック名「A プライム10選」「B グロース／スタンダード10選」は Task 4 で定義し、Task 7 と一致。
- **比率:** 設計書より長いが、コード本体は署名・テスト・pin する値だけで、本文は文書変更の必須語句に絞った。
