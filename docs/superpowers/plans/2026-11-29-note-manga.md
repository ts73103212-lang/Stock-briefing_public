# note 記事冒頭マンガ 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 完成した note 記事（日次 1 本は 6 コマ、有料は 8 コマ）の冒頭に、横長コマを縦 2 コマずつ重ねた漫画画像を付け、記事作成タスクの中で一度に納品する。

**Architecture:** 描画は既存の `manga_render.yml`／`render.sh` に `track`（morning/note/sheet）と `aspect`（square/wide/sheet）を足して使い回す。組版は新しい `manga_pipeline/compose_note.py`（既存 `compose.py` の関数を引数つきにして再利用）。納品は `note_pipeline` の記事 dict に任意の `manga` を足し、`assemble`→`build`→`page` が画像のコピーと記事冒頭への配置を受け持つ。台本は新しい担当 `note-manga`、確認は `note-pm` の新モード。

**Tech Stack:** Python 3.11、Pillow、pytest、bash、GitHub Actions、Codex CLI 0.171.0（gpt-image-2）

**Spec:** `docs/superpowers/specs/2026-11-29-note-manga-design.md`（朝マンガ設計 `docs/superpowers/specs/2026-11-23-morning-manga-design.md` も参照）

## Global Constraints

- 台本・セリフ・カード・完成画像はリポジトリに書かない・コミットしない（公開リポジトリ）。作業は `$WORK/manga/` か `WORK/`。
- AI に文字・数字を描かせない。数字はプログラムで重ねるカードだけ。
- コマ数は 4／6／8（日次 6、有料 8）。1 コマ 1920×1080、縦 2 コマを 1 枚に重ねる。
- 吹き出しは 1 コマ 3 つまで、1 つ 3 行・1 行 16 字まで、1 コマの合計 60 字まで（2026-11-30 に 4 行・18 字・100 字へ緩和。設計書 §4.3）。セリフの文字 64px。
- ナレーション枠は 1 コマ 1 つまで・20 字まで（2026-11-30 に 30 字へ緩和）。
- 画像は JPEG 品質 90 から下げて 1 枚 1MB 以内。
- 平日の時刻：note 漫画の打ち切り 17:40、note の納品・通知 17:50（17:55 を超えない）、朝マンガの夕方タスク開始 18:00（題材 18:15 → 台本 18:25 → 描画の待ちの打ち切り 19:30 → 納品・通知 19:45）。
- 描き直し：日次は 1 回・4 コマまで、有料は 2 回・8 コマまで。
- 新キャラのキーは `kuro`、設定画は `assets/manga/kuro_sheet.png`（1536×1024）。
- テストは `.venv/bin/python -m pytest tests -q` がすべて通ること。

## Review Focus

1. **ブランチ `manga` の古い分の削除：** `manga/` 直下に `note/` と `sheet/` ができても、朝マンガの日付フォルダが 7 日分残り、`note/`・`sheet/` も日付ごとに 7 日分残る（今の `ls | head -n -7` は `note` を 1 日分と数えてしまう）。→ Task 1 で削除の処理を Python に移してテストする。
2. **同じ日の朝マンガと note 漫画：** 置き場所が `manga/<date>/` と `manga/note/<date>/` に分かれ、互いの `status.json` を上書きしない。→ Task 1 のテスト。
3. **Codex が横長を出さず、正方形や縦長を返した場合：** 引き伸ばさずに中央で 16:9 に切り抜く。→ Task 2・Task 4 のテスト。
4. **漫画の画像が一部だけ欠けている記事：** 漫画を付けずに今までどおり納品する（全部そろったときだけ付ける）。→ Task 5 のテスト。
5. **吹き出し・カード・ナレーションが重なる、またはコマからはみ出す配置：** 黙って重ねず、エラーにする。→ Task 4 のテスト。

## 進め方（トークン節約のためのチャットの分け方・提案）

- チャット A：Task 1〜3（描画の拡張・クロの設定画・横長の試し描き）。Task 3 はユーザーが設定画を選ぶ。
- チャット B：Task 4〜6（組版・納品ページ・担当とプロンプト）。
- チャット C：Task 7（手動の試しと定期タスクの更新）。

---

### Task 1: 依頼 JSON に track・aspect・kuro を足し、ワークフローの置き場所を分ける

**Files:**
- Modify: `manga_pipeline/request.py`
- Create: `manga_pipeline/publish_prune.py`
- Create: `docs/manga/prompt-common-wide.md`, `docs/manga/prompt-sheet.md`
- Modify: `.github/workflows/manga_render.yml`
- Test: `tests/manga_pipeline/test_request.py`, `tests/manga_pipeline/test_publish_prune.py`

**Interfaces:**
- Produces:
  - `REF_FILES["kuro"] = "assets/manga/kuro_sheet.png"`
  - `TRACKS = {"morning", "note", "sheet"}`、`ASPECTS = {"square", "wide", "sheet"}`
  - `COMMON_FILES = {"square": "docs/manga/prompt-common.md", "wide": "docs/manga/prompt-common-wide.md", "sheet": "docs/manga/prompt-sheet.md"}`
  - `load_request(text) -> dict`：`track` の既定は `"morning"`、`aspect` の既定は `"square"`。`track == "sheet"` のときだけ `aspect` は `"sheet"`、`refs` は空でよい（それ以外は今までどおり 1 つ以上）。
  - `build_jobs(req, repo) -> list[dict]`：各 job に `"aspect"` を足す。
  - `out_subdir(req) -> str`：`morning` → `"manga/<date>"`、`note` → `"manga/note/<date>"`、`sheet` → `"manga/sheet/<date>"`。
  - `publish_prune.prune(root: Path, keep: int = 7) -> list[Path]`：`root/manga/` 直下の日付フォルダ、`root/manga/note/`・`root/manga/sheet/` の日付フォルダを、それぞれ新しい順に `keep` 件だけ残して消し、消したパスを返す。日付の形でないフォルダは消さない。CLI: `python -m manga_pipeline.publish_prune <root>`

- [ ] **Step 1: 失敗するテストを書く**（`test_request.py` に足す）

```python
def test_track_and_aspect_defaults():
    req = load_request(json.dumps(_ok()))
    assert req.get("track", "morning") == "morning" and out_subdir(req) == "manga/2026-11-24"

def test_note_wide_subdir_and_common(tmp_path):
    r = _ok(); r.update(track="note", aspect="wide")
    req = load_request(json.dumps(r))
    assert out_subdir(req) == "manga/note/2026-11-24"
    jobs = build_jobs(req, REPO)
    assert jobs[0]["aspect"] == "wide"
    assert jobs[0]["prompt"].startswith((REPO / "docs/manga/prompt-common-wide.md").read_text().strip()[:40])

def test_sheet_allows_empty_refs():
    r = _ok(); r.update(track="sheet", aspect="sheet"); r["panels"][0]["refs"] = []
    assert out_subdir(load_request(json.dumps(r))).startswith("manga/sheet/")

@pytest.mark.parametrize("bad", [{"track": "x"}, {"aspect": "x"}, {"track": "note", "aspect": "sheet"},
                                 {"track": "morning", "refs_empty": True}])
def test_track_aspect_rejects(bad): ...  # すべて ValueError

def test_kuro_ref_known():
    assert "kuro" in REF_FILES
```

（`_ok()` は既存テストの正常な依頼。日付は 2026-11-24。）

`test_publish_prune.py`：

```python
def test_prune_keeps_seven_per_track(tmp_path):
    # manga/ に 2026-11-01..10、manga/note/ に 9 日分、manga/sheet/ に 1 日分を作る
    removed = prune(tmp_path)
    assert sorted(p.name for p in (tmp_path/"manga").iterdir() if p.name[0].isdigit())[0] == "2026-11-04"
    assert len([p for p in (tmp_path/"manga/note").iterdir()]) == 7
    assert (tmp_path/"manga/note").is_dir() and (tmp_path/"manga/sheet").is_dir()

def test_prune_ignores_non_date_dirs(tmp_path): ...  # manga/README のようなものは残る
```

- [ ] **Step 2: テストを走らせて失敗を確かめる**

Run: `.venv/bin/python -m pytest tests/manga_pipeline/test_request.py tests/manga_pipeline/test_publish_prune.py -q`
Expected: FAIL（`out_subdir`・`publish_prune` が無い）

- [ ] **Step 3: request.py と publish_prune.py を実装し、共通文を 2 つ書く**

`prompt-common-wide.md`（そのまま書く）:
```
Use the attached character sheets as references; keep faces, outfits and colors identical.
Single manga panel, Japanese manga style, clean line art with soft cel shading, bright colors.
WIDE LANDSCAPE 16:9 composition (generate 1536x1024); keep important content away from the top and bottom edges.
Leave the top 25% of the panel as simple background for speech bubbles added later.
Do NOT draw any text, letters, numbers, speech bubbles or logos (charts may use simple shapes only).
Scene:
```
`prompt-sheet.md`:
```
Character design reference sheet, Japanese manga style, clean line art with soft cel shading, 1536x1024 landscape.
Show the same character from the front, three-quarter view and back, plus three facial expressions, on a plain light background.
Do NOT draw any text, letters, numbers or logos.
Character:
```

- [ ] **Step 4: ワークフローを直す**

`manga_render.yml` の「Validate request」で `subdir=$(python -c ... out_subdir)` を `GITHUB_OUTPUT` に出し、「Publish」で `manga/$MANGA_DATE` の代わりに `$SUBDIR` へコピーし、`ls | head -n -7` の行を `python -m manga_pipeline.publish_prune "$PUB"` に置き換える。入力の説明文に `track`・`aspect` を足す。

- [ ] **Step 5: テストを走らせて通ることを確かめる**

Run: `.venv/bin/python -m pytest tests/manga_pipeline -q`
Expected: PASS（既存のテストも含めて全部）

- [ ] **Step 6: コミット**

```bash
git add manga_pipeline/request.py manga_pipeline/publish_prune.py docs/manga/prompt-common-wide.md docs/manga/prompt-sheet.md .github/workflows/manga_render.yml tests/manga_pipeline
git commit -m "manga: track/aspect in render requests, kuro ref, per-track branch folders"
```

### Task 2: render.sh を aspect に合わせて切り抜く

**Files:**
- Modify: `manga_pipeline/render.sh`（「1024x1024 にそろえる」の Python 部分）
- Test: `tests/manga_pipeline/test_render_sh.py`

**Interfaces:**
- Consumes: Task 1 の job の `"aspect"`（無ければ `"square"`）
- Produces: 出力 `p{n}.png` の大きさ：square → 1024×1024、wide → 1920×1080、sheet → 1536×1024。どれも中央で縦横比に合わせて切り抜いてから大きさをそろえる（引き伸ばしで縦横比を変えない）。

- [ ] **Step 1: 失敗するテストを書く**

```python
def test_render_wide_crops_to_16_9(tmp_path):   # スタブは 1536x1024 を返す
    r, st, out, _ = _run(tmp_path, STUB_OK, aspect="wide")
    assert Image.open(out / "p1.png").size == (1920, 1080)

def test_render_wide_from_square_source(tmp_path):  # スタブが 1024x1024 を返す場合（Review Focus 3）
    r, st, out, _ = _run(tmp_path, STUB_FAIL_ON_2, n_panels=1, aspect="wide")
    assert Image.open(out / "p1.png").size == (1920, 1080)

def test_render_sheet_keeps_3_2(tmp_path):
    r, st, out, _ = _run(tmp_path, STUB_OK, aspect="sheet")
    assert Image.open(out / "p1.png").size == (1536, 1024)
```

（`_run` に `aspect` 引数を足し、job に入れる。`refs` は空でもよいようにする。）

- [ ] **Step 2: 走らせて失敗を確かめる**

Run: `.venv/bin/python -m pytest tests/manga_pipeline/test_render_sh.py -q`
Expected: FAIL（出力が 1024×1024）

- [ ] **Step 3: 実装する**

`job_field "$i" aspect`（無ければ square）を Python に渡し、目標 `(W,H)` = `{"square": (1024,1024), "wide": (1920,1080), "sheet": (1536,1024)}`。元画像から `W/H` の比の最大の中央矩形を切り抜き、LANCZOS で `(W,H)` にする。

- [ ] **Step 4: 走らせて通ることを確かめる**

Run: `.venv/bin/python -m pytest tests/manga_pipeline -q`
Expected: PASS

- [ ] **Step 5: コミット**

```bash
git add manga_pipeline/render.sh tests/manga_pipeline/test_render_sh.py
git commit -m "manga: crop rendered panels by aspect (square, wide 16:9, sheet 3:2)"
```

### Task 3: クロの設定画と横長の試し描き（運用作業。ユーザーが選ぶ）

**Files:**
- Create: `assets/manga/kuro_sheet.png`（ユーザーが選んだ 1 枚）
- Modify: `docs/superpowers/specs/2026-11-29-note-manga-design.md` §3（確定した見た目と名前）、§7.2（横長の確認結果）

**Interfaces:**
- Consumes: Task 1・2（main に入っていること。ワークフローは main で動く）
- Produces: `assets/manga/kuro_sheet.png`。横長の可否の結論（設計書 §7.2 に追記）

- [ ] **Step 1:** Task 1・2 をユーザーの承認を得て main に入れる（`workflow_dispatch` は `ref: main` で動くため）。
- [ ] **Step 2:** `track: sheet` で 4 案を依頼する（`run_id: r1`、`panels` 4 件、`refs: []`）。各案の文は設計書 §3 の見た目に、案ごとの違い（ネクタイかマフラーか、メガネの形、虫めがねの持ち方）を英語で足す。
- [ ] **Step 3:** `manga/sheet/<date>/p1〜p4.png` を取り出し、4 枚を 1 枚に並べてユーザーに見せる（SendUserFile）。ユーザーが 1 案と名前を選ぶ。
- [ ] **Step 4:** 選ばれた絵を `assets/manga/kuro_sheet.png` に置く。
- [ ] **Step 5:** `track: note, aspect: wide` で 1 コマを試す（先生とクロが向かい合い、右 1/3 が空いたボード）。確かめる点：16:9 の構図で描かれているか、上 25% と右 1/3 が空いているか、2 匹の見た目が設定画どおりか。
- [ ] **Step 6:** 結果を設計書 §3・§7.2 に書き、コミットする。

```bash
git add assets/manga/kuro_sheet.png docs/superpowers/specs/2026-11-29-note-manga-design.md
git commit -m "manga: add Kuro character sheet and record the wide-panel check"
```

- 横長が崩れる（人物が上下で切れる・空けた場所に物を描く）なら、ここで止めてユーザーに相談する。

### Task 4: note 用の組版 `compose_note.py`

**Files:**
- Modify: `manga_pipeline/compose.py`（`wrap_lines` と `_save_jpeg` に引数を足す。既定値は今の値のまま）
- Create: `manga_pipeline/compose_note.py`
- Test: `tests/manga_pipeline/test_compose_note.py`

**Interfaces:**
- Consumes: `compose.wrap_lines(text, max_lines=3, max_chars=12)`、`compose._save_jpeg(img, out, quality=85, max_bytes=200*1024, min_quality=60)`、`compose._font(size)`、`note_pipeline.style.PALETTE`・`TONE`
- Produces:
  - `compose_note(script: dict, panel_dir: Path, out_dir: Path) -> list[Path]`：`out_dir/manga1.jpg …manga{N/2}.jpg` と `out_dir/manga.json`（`{"lead": str, "images": ["manga1.jpg", …], "panels": N}`）を書き、画像のパスを返す。
  - script の書式:
    ```json
    {"lead": "まずは6コマで要点をどうぞ🐾",
     "panels": [{"n": 1,
       "bubbles": [{"speaker": "kuro", "text": "…", "x": 0.7, "y": 0.04}],
       "cards": [{"label": "営業利益", "value": "+45%", "sub": "前年同期比", "tone": "up", "x": 0.66, "y": 0.30}],
       "narration": {"text": "11月27日・東証", "x": 0.02, "y": 0.02}}]}
    ```
    - `n` は 1..N をちょうど 1 回ずつ。N は 4／6／8。`bubbles` 1〜3 個、`cards` 0〜2 枚、`narration` は任意。
    - `x`・`y` は 0〜1。吹き出しの `x` は話者の横位置（尻尾の先）、`y` は吹き出しの上端。カード・ナレーションの `x`・`y` は左上。
    - `speaker` は `corgi`／`mirai`／`gonda`／`kuro`。`tone` は `up`／`down`／`navy`。
  - 定数：`PANEL_W, PANEL_H = 1920, 1080`、`GAP = 24`（2 コマの間の白）、画像は 1920×2184。`FONT_SIZE = 64`、`MAX_CHARS = 16`、`MAX_LINES = 3`、`MAX_PANEL_CHARS = 60`、`NARRATION_MAX = 20`、カードの数字 100px・ラベル 40px・補足 36px、ナレーション 44px、`JPEG_QUALITY = 90`、`MAX_BYTES = 1024 * 1024`、`MIN_QUALITY = 70`。吹き出しの寸法は朝マンガの値を約 1.9 倍にする（余白・角の丸み・枠・尻尾・番号の丸）。
  - コマ画像が 16:9 でなければ中央で切り抜いてから 1920×1080 にする。
  - CLI: `python -m manga_pipeline.compose_note --script S.json --panels DIR --out DIR`

- [ ] **Step 1: 失敗するテストを書く**

```python
def test_six_panels_make_three_images(tmp_path):     # 1920x1080 の白い p1..p6 を用意
    paths = compose_note(_script(6), panels, tmp_path/"out")
    assert [p.name for p in paths] == ["manga1.jpg", "manga2.jpg", "manga3.jpg"]
    assert all(Image.open(p).size == (1920, 2184) for p in paths)
    assert json.loads((tmp_path/"out/manga.json").read_text())["images"] == ["manga1.jpg", "manga2.jpg", "manga3.jpg"]

def test_eight_panels_make_four_images(tmp_path): ...
def test_each_image_under_1mb(tmp_path): ...          # ノイズ画像でも 1MB 以内
def test_square_source_is_cropped_not_stretched(tmp_path): ...  # 1024x1024 の左右に色帯 → 出力の上下端に帯が出ない

@pytest.mark.parametrize("mutate", [
    "n_count_5", "duplicate_n", "four_bubbles", "line_17_chars", "four_lines",
    "panel_total_61_chars", "unknown_speaker", "bad_tone", "three_cards",
    "narration_21_chars", "x_out_of_range"])
def test_rejects_bad_script(tmp_path, mutate): ...    # すべて ValueError、画像は書かない

def test_rejects_overlap(tmp_path):                    # Review Focus 5
    s = _script(6); s["panels"][0]["cards"] = [{"label": "A", "value": "1", "sub": "", "tone": "up", "x": 0.3, "y": 0.04}]
    with pytest.raises(ValueError, match="overlap"):    # 吹き出し（x 0.3, y 0.04）と重なる
        compose_note(s, panels, tmp_path/"out")

def test_rejects_box_outside_panel(tmp_path): ...      # y 0.95 の吹き出しは下にはみ出す → ValueError
def test_cli(tmp_path): ...
```

既存の `test_compose.py` は手を付けずに通ること。

- [ ] **Step 2: 走らせて失敗を確かめる**

Run: `.venv/bin/python -m pytest tests/manga_pipeline/test_compose_note.py -q`
Expected: FAIL（モジュールが無い）

- [ ] **Step 3: 実装する**

検証（文字数・個数・範囲）→ 各要素の矩形をすべて計算 → コマの内側にあるか・互いに重ならないか（尻尾は除く）を確かめる → ここまでで 1 つでもエラーがあれば画像を書かずに `ValueError`。描く順は、絵 → ナレーション → カード → 吹き出し → 枠 → 番号。カードは白地の角丸に `tone` の色で数字を描く（図の型 D と同じ見た目）。

- [ ] **Step 4: 走らせて通ることを確かめる**

Run: `.venv/bin/python -m pytest tests/manga_pipeline -q`
Expected: PASS

- [ ] **Step 5: 見本を作って目で見る**

設定画を切り抜いた仮のコマ 6 枚で `compose_note` を動かし、`manga1.jpg` を幅 360px に縮めた画像を Read で見る。セリフとカードの数字が読めればよい。読めなければ文字の大きさを上げて Step 4 からやり直す。

- [ ] **Step 6: コミット**

```bash
git add manga_pipeline/compose.py manga_pipeline/compose_note.py tests/manga_pipeline/test_compose_note.py
git commit -m "manga: note layout with 16:9 panels stacked in pairs, number cards and narration"
```

### Task 5: 納品ページに漫画を載せる（`note_pipeline`）

**Files:**
- Modify: `note_pipeline/assemble.py`, `note_pipeline/build.py`, `note_pipeline/page.py`, `note_pipeline/templates/page.css`（`.manga` の余白だけ）
- Modify: `docs/note-pipeline/README.md`（day.json の `manga` の説明）
- Test: `tests/note_pipeline/test_assemble.py`, `tests/note_pipeline/test_build.py`, `tests/note_pipeline/test_page.py`

**Interfaces:**
- Consumes: Task 4 の `$WORK/manga/a{id}/out/manga.json` と `manga{k}.jpg`
- Produces:
  - 記事 dict の任意キー `manga: {"lead": str, "src": [絶対パス…], "alt": ["漫画 1〜2コマ目", …]}`
  - `page.image_names(day, mode)` の各記事に `"manga": [ファイル名…]`（日次 `"<日付>/a{id}_manga{k}.jpg"`、有料 `"manga{k}.jpg"`。`manga` が無ければ空リスト）
  - `build.build` が `src` を `img/<names>` にコピーする（`img_manifest.json` の `publish` に自然に入る）
  - `page._article_block`：`<article>` の先頭に `<p>{lead}</p>` と、画像ごとの `<figure class="manga"><img src="img/…" alt="…" loading="lazy"></figure>`。本文のコピーでは `page.js` が `figure` を除くので、`lead` の文だけが残る。

- [ ] **Step 1: 失敗するテストを書く**

```python
# test_assemble.py
def test_manga_attached_when_all_images_exist(tmp_path):
    # manga/a1/out/manga.json（images 3 件）と 3 枚の jpg を置く
    a1 = _article(assemble(tmp_path), "1")
    assert a1["manga"]["lead"] == "まずは6コマで要点をどうぞ🐾" and len(a1["manga"]["src"]) == 3
    assert a1["manga"]["alt"][1] == "漫画 3〜4コマ目"

def test_manga_skipped_when_an_image_is_missing(tmp_path):   # Review Focus 4
    # images 3 件のうち 1 枚が無い → "manga" キーなし、notes に「漫画は画像がそろわず見送り」
    ...

def test_no_manga_dir_means_no_manga(tmp_path): ...

# test_page.py
def test_manga_at_top_of_article():
    html = render_daily(day_with_manga, names, "")
    body = html.split('id="body1"')[1]
    assert body.index("まずは6コマ") < body.index('class="manga"') < body.index("<h2")

def test_daily_manga_names():
    assert image_names(day_with_manga, "daily")["1"]["manga"][0] == "2026-11-05/a1_manga1.jpg"

def test_article_without_manga_unchanged(): ...   # 既存の fixture の HTML に "manga" が出ない

# test_build.py
def test_build_copies_manga_images(tmp_path):
    build(day_with_manga, tmp_path/"out", "daily")
    m = json.loads((tmp_path/"out/img_manifest.json").read_text())
    assert "img/2026-11-05/a1_manga1.jpg" in m["publish"] and "img/2026-11-05/a1_manga1.jpg" in m["referenced"]
```

- [ ] **Step 2: 走らせて失敗を確かめる**

Run: `.venv/bin/python -m pytest tests/note_pipeline -q`
Expected: FAIL（新しいテストだけ）

- [ ] **Step 3: 実装する**（`assemble` → `image_names` → `build` のコピー → `_article_block` の順）

- [ ] **Step 4: 走らせて通ることを確かめる**

Run: `.venv/bin/python -m pytest tests -q`
Expected: PASS（全部）

- [ ] **Step 5: コミット**

```bash
git add note_pipeline tests/note_pipeline docs/note-pipeline/README.md
git commit -m "note: place the opening manga at the top of each article on the delivery page"
```

### Task 6: 担当とプロンプト（`note-manga`・PM・日次・有料・朝マンガの時刻）

**Files:**
- Create: `.claude/agents/note-manga.md`
- Modify: `.claude/agents/note-pm.md`（モード1 に漫画の印、モード7「漫画レビュー」を追加。2026-11-29 の統合で、日次は選ばれた1本目に `"manga": 6`）
- Modify: `docs/note-pipeline/daily-task-prompt.md`（フェーズ7.5 を追加、締切を変更）
- Modify: `docs/note-pipeline/weekly-paid-prompt.md`（レビューの後に漫画のフェーズ）
- Modify: `docs/manga/evening-task-prompt.md`（18:00 開始・締切の繰り下げ・登場人物にクロ）
- Modify: `docs/superpowers/specs/2026-11-23-morning-manga-design.md` §6（時刻）、§3（クロ）
- Create: `docs/manga/note-manga-phase.md`（日次・有料の両方が参照する漫画フェーズの手順）
- Test: `tests/test_docs_consistency.py`（手順書の時刻と参照先が食い違わないことを確かめる軽いテスト）

**Interfaces:**
- Consumes: Task 1（依頼の `track: note, aspect: wide`、置き場所 `manga/note/<date>/`）、Task 4（`compose_note` の CLI と script の書式）、Task 5（`$WORK/manga/a{id}/out/` に置けば `assemble` が拾う）
- Produces:
  - `note-manga` の出力：`$WORK/manga/a{id}/script.json`（Task 4 の書式）、`request.json`（`track: note`, `aspect: wide`, `run_id: r1`）、`map.md`（セリフ・カードごとに本文の見出しと段落）
  - PM の漫画レビューの出力：`$WORK/manga/a{id}/review.json` = `{"verdict": "approve" | "revise" | "drop", "reasons": [str]}`。確かめる点は設計書 §4.2 の 1〜5 と §4.5。日次は `revise` を使わない（`drop` にする）。
  - `plan.json` の記事に `"manga": 6`（日次で 1 本だけ）または `"manga": 8`（有料）
  - `note-manga-phase.md` の手順：台本 → PM → 依頼直前の時刻を控える → `actions_run_trigger` → `manga/note/<date>/status.json` を待つ（日次は 17:40 で打ち切り）→ Read で確認（朝マンガ設計 §7.4 の 1〜5）→ 描き直し → `compose_note` → Read で確認 → `$WORK/manga/a{id}/out/`

- [ ] **Step 1: 失敗するテストを書く**

```python
REPO = Path(__file__).resolve().parents[1]  # パスはすべて REPO 起点にする

def test_evening_manga_starts_at_1800():
    t = (REPO / "docs/manga/evening-task-prompt.md").read_text()
    assert "平日 18:00 JST" in t and "19:30 で打ち切り" in t and "19:45" in t and "17:45" not in t

def test_daily_prompt_has_manga_phase_and_deadlines():
    t = (REPO / "docs/note-pipeline/daily-task-prompt.md").read_text()
    assert "docs/manga/note-manga-phase.md" in t and "17:40" in t and "17:50" in t

def test_weekly_prompt_references_manga_phase(): ...
def test_agent_files_exist():
    assert Path(".claude/agents/note-manga.md").exists()
    assert "漫画レビュー" in Path(".claude/agents/note-pm.md").read_text()

def test_manga_phase_waits_on_note_path():
    assert "manga/note/" in Path("docs/manga/note-manga-phase.md").read_text()
```

- [ ] **Step 2: 走らせて失敗を確かめる**

Run: `.venv/bin/python -m pytest tests/test_docs_consistency.py -q`
Expected: FAIL

- [ ] **Step 3: 手順書と担当を書く**

- `note-manga.md`：`model: opus`。入力・出力・登場人物表（4 人。クロの口調は設計書 §3）・コマ割り（設計書 §4.1）・釣りに見せない決まり（§4.2）・文字の量（§4.3）・カードは本文か図のデータの値だけ（§4.4）・場面プロンプトの書き方（人物の左右、空ける場所を英語で書く、文字を描かせない）・返答は 10 行以内。
- 日次プロンプト：フェーズ7（最終精査）の後に「フェーズ7.5: 漫画（`docs/manga/note-manga-phase.md`。17:40 で打ち切り）」。フェーズ8 の見出しを「納品（〜17:50。17:55 を超えない）」に変え、通知に漫画の 1 行を足す（設計書 §6.1）。冒頭の「17:30 JST までに通知」を「17:50 JST までに通知」に変える。
- `note-manga-phase.md` の末尾に、設計書 §8 の失敗時の表をそのまま載せる（どの場合も記事は漫画なしで納品する）。
- 有料プロンプト：フェーズ4 の後に、同じ手順を 8 コマ・描き直し 2 回で。
- 朝マンガの手順書：見出しを「平日 18:00 JST」、締切を「題材 18:15 → 台本 18:25 → 描画の待ちは 19:30 で打ち切り → 納品・通知 19:45」、フェーズ4 の `1915` を `1930` に、本文中の 19:15／19:30／17:45 を同じく繰り下げる。登場人物表とキー一覧に `kuro` を足す。
- 朝マンガ設計 §6 の図と文の時刻を同じく直す。

- [ ] **Step 4: 走らせて通ることを確かめる**

Run: `.venv/bin/python -m pytest tests -q`
Expected: PASS

- [ ] **Step 5: コミット**

```bash
git add .claude/agents docs tests/test_docs_consistency.py
git commit -m "note/manga: add the manga phase to note tasks and move the evening manga task to 18:00"
```

### Task 7: 手動の試しと定期タスクの更新（運用作業）

**Files:** なし（必要なら試しで見つかった直しを、それぞれの Task のファイルに入れる）

**Interfaces:**
- Consumes: Task 1〜6 が main に入っていること

- [ ] **Step 1:** 対話のチャットで、その日の日次記事 1 本に `note-manga-phase.md` の手順で 6 コマを付け、納品ページの別の試し用 Artifact に publish する（本番の納品ページは触らない）。かかった時間を控える。
- [ ] **Step 2:** 同じく、有料記事 1 本に 8 コマを付けて試す。
- [ ] **Step 3:** ユーザーが試し用ページを見て、note の下書きに漫画の画像と本文を貼り、スマホで見え方を確かめる。直しがあれば反映する。
- [ ] **Step 4:** 日次の所要時間が「最終精査の終わり → 漫画の組版」で 25 分以内に収まるかを確かめる。収まらなければ、日次を 4 コマにするか描き直しを止めるかを、ユーザーに相談する。
- [ ] **Step 5:** ユーザーの承認を得て、定期タスクを更新する。
  - 「朝マンガ 夕方制作」：実行時刻を平日 18:00 JST に変える（`update_trigger` の `cron_expression`）。プロンプトが手順書を参照しているだけなら、本文はそのまま。
  - note の日次・有料の定期タスク：プロンプトの本文を、Task 6 で書き換えた `daily-task-prompt.md`・`weekly-paid-prompt.md` の内容に差し替える（`update_trigger` の `prompt`）。
- [ ] **Step 6:** 次の平日、日次と朝マンガの両方が締切どおりに終わったかを通知で確かめる。
