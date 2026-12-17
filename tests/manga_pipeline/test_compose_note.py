import copy
import json
import random
import subprocess
import sys
from pathlib import Path

import pytest
from PIL import Image, ImageDraw

from manga_pipeline.compose_note import (IMAGE_H, MAX_BYTES, PANEL_H, PANEL_W, compose_note)

REPO = Path(__file__).resolve().parents[2]


def _script(n_panels=6):
    panels = []
    for n in range(1, n_panels + 1):
        p = {"n": n, "bubbles": [{"speaker": "mirai", "text": "先生、この会社の\n利益がすごいです！", "x": 0.25, "y": 0.04}]}
        if n == 2:
            p["bubbles"].append({"speaker": "kuro", "text": "でも織り込み済み\nかもしれないね", "x": 0.75, "y": 0.04})
            p["cards"] = [{"label": "営業利益", "value": "+45%", "sub": "前年同期比", "tone": "up", "x": 0.62, "y": 0.45}]
            p["narration"] = {"text": "11月27日・東証", "x": 0.015, "y": 0.80}
        panels.append(p)
    return {"lead": "まずは6コマで要点をどうぞ🐾", "panels": panels}


def _panels(d: Path, n_panels=6, size=(1920, 1080)):
    d.mkdir(parents=True, exist_ok=True)
    for n in range(1, n_panels + 1):
        Image.new("RGB", size, (200, 220, 230 + n)).save(d / f"p{n}.png")
    return d


def test_six_panels_make_three_images(tmp_path):
    paths = compose_note(_script(6), _panels(tmp_path / "p"), tmp_path / "out")
    assert [p.name for p in paths] == ["manga1.jpg", "manga2.jpg", "manga3.jpg"]
    for p in paths:
        with Image.open(p) as im:
            assert im.size == (PANEL_W, IMAGE_H) == (1920, 2184)
    meta = json.loads((tmp_path / "out/manga.json").read_text(encoding="utf-8"))
    assert meta == {"lead": "まずは6コマで要点をどうぞ🐾", "images": ["manga1.jpg", "manga2.jpg", "manga3.jpg"],
                    "panels": 6, "warnings": [], "mask": False,
                    "render": {str(n): None for n in range(1, 7)}, "runs": []}


@pytest.mark.parametrize("k", [4, 8])
def test_four_and_eight_panels(tmp_path, k):
    paths = compose_note(_script(k), _panels(tmp_path / "p", k), tmp_path / "out")
    assert len(paths) == k // 2


def test_each_image_under_1mb(tmp_path):
    """細かい模様の多い絵（陰影つきの漫画に近い）でも 1MB 以内に収める。"""
    d = tmp_path / "p"
    d.mkdir()
    rnd = random.Random(1)
    for n in range(1, 7):
        im = Image.linear_gradient("L").resize((1920, 1080)).convert("RGB")
        dr = ImageDraw.Draw(im)
        for _ in range(400):
            x, y = rnd.randrange(1900), rnd.randrange(1060)
            dr.rectangle((x, y, x + rnd.randrange(5, 80), y + rnd.randrange(5, 80)),
                         fill=(rnd.randrange(256), rnd.randrange(256), rnd.randrange(256)), outline="black", width=3)
        im.save(d / f"p{n}.png")
    for p in compose_note(_script(6), d, tmp_path / "out"):
        assert p.stat().st_size <= MAX_BYTES == 1024 * 1024


def test_square_source_is_cropped_not_stretched(tmp_path):
    """正方形の元画像（上下が赤・中央が白）→ 16:9 に中央を切り抜くので、コマの上下の端に赤が出ない。"""
    d = tmp_path / "p"
    d.mkdir()
    for n in range(1, 7):
        im = Image.new("RGB", (1024, 1024), "red")
        im.paste("white", (0, 200, 1024, 824))
        im.save(d / f"p{n}.png")
    s = _script(6)
    for p in s["panels"]:  # 端を見たいので、吹き出しを真ん中に寄せる
        p["bubbles"] = [{"speaker": "mirai", "text": "テスト", "x": 0.5, "y": 0.4}]
        p.pop("cards", None)
        p.pop("narration", None)
    paths = compose_note(s, d, tmp_path / "out")
    with Image.open(paths[0]) as im:
        r, g, b = im.getpixel((300, 20))       # 1コマ目の上端の近く（枠の内側）
        assert r > 200 and g > 200 and b > 200
        r, g, b = im.getpixel((300, PANEL_H - 20))
        assert r > 200 and g > 200 and b > 200


def _mut(name):
    def m(s):
        p0 = s["panels"][0]
        if name == "n_count_5":
            s["panels"] = s["panels"][:5]
        elif name == "duplicate_n":
            s["panels"][1]["n"] = 1
        elif name == "four_bubbles":
            p0["bubbles"] = [{"speaker": "mirai", "text": "あ", "x": 0.1 + 0.2 * i, "y": 0.04} for i in range(4)]
        elif name == "line_19_chars":
            p0["bubbles"][0]["text"] = "あ" * 19
        elif name == "five_lines":
            p0["bubbles"][0]["text"] = "あ\nい\nう\nえ\nお"
        elif name == "panel_total_101_chars":
            p0["bubbles"] = [{"speaker": "mirai", "text": "\n".join(["あ" * 18] * 4), "x": 0.3, "y": 0.04},
                             {"speaker": "corgi", "text": "え" * 18 + "\n" + "お" * 11, "x": 0.8, "y": 0.5}]
        elif name == "bubble_not_dict":
            p0["bubbles"][0] = "あ"
        elif name == "card_not_dict":
            s["panels"][1]["cards"][0] = "カード"
        elif name == "emoji_in_bubble":
            p0["bubbles"][0]["text"] = "すごい🐾"
        elif name == "emoji_in_card":
            s["panels"][1]["cards"][0]["label"] = "利益🔥"
        elif name == "unknown_speaker":
            p0["bubbles"][0]["speaker"] = "bob"
        elif name == "bad_tone":
            s["panels"][1]["cards"][0]["tone"] = "pink"
        elif name == "three_cards":
            s["panels"][1]["cards"] = s["panels"][1]["cards"] * 3
        elif name == "narration_31_chars":
            s["panels"][1]["narration"]["text"] = "あ" * 31
        elif name == "x_out_of_range":
            p0["bubbles"][0]["x"] = 1.2
        elif name == "no_lead":
            s["lead"] = ""
    return m


@pytest.mark.parametrize("name", [
    "n_count_5", "duplicate_n", "four_bubbles", "line_19_chars", "five_lines", "panel_total_101_chars",
    "unknown_speaker", "bad_tone", "three_cards", "narration_31_chars", "x_out_of_range", "no_lead",
    "bubble_not_dict", "card_not_dict", "emoji_in_bubble", "emoji_in_card"])
def test_rejects_bad_script(tmp_path, name):
    s = copy.deepcopy(_script(6))
    _mut(name)(s)
    with pytest.raises(ValueError):
        compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")
    assert not (tmp_path / "out").exists() or not list((tmp_path / "out").iterdir())


def test_rejects_overlap(tmp_path):
    s = _script(6)
    s["panels"][0]["cards"] = [{"label": "A", "value": "1", "sub": "", "tone": "up", "x": 0.2, "y": 0.06}]
    with pytest.raises(ValueError, match="overlap"):
        compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")


def test_rejects_box_outside_panel(tmp_path):
    s = _script(6)
    s["panels"][0]["bubbles"][0]["y"] = 0.95
    with pytest.raises(ValueError, match="outside"):
        compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")


def test_rejects_missing_panel_image(tmp_path):
    d = _panels(tmp_path / "p")
    (d / "p3.png").unlink()
    with pytest.raises(FileNotFoundError):
        compose_note(_script(6), d, tmp_path / "out")


def test_cli(tmp_path):
    sf = tmp_path / "s.json"
    sf.write_text(json.dumps(_script(6), ensure_ascii=False), encoding="utf-8")
    r = subprocess.run([sys.executable, "-m", "manga_pipeline.compose_note", "--script", str(sf),
                        "--panels", str(_panels(tmp_path / "p")), "--out", str(tmp_path / "out"), "--no-mask"],
                       cwd=REPO, capture_output=True, text=True)       # テストではモデル（約170MB）を落とさない
    assert r.returncode == 0, r.stderr
    assert (tmp_path / "out/manga3.jpg").exists()
    assert json.loads((tmp_path / "out/manga.json").read_text(encoding="utf-8"))["mask"] is False


def test_cli_uses_the_character_mask_by_default(tmp_path, monkeypatch):
    import manga_pipeline.figure_mask as fm
    from manga_pipeline.compose_note import main
    seen = []
    monkeypatch.setattr(fm, "character_mask", lambda img: seen.append(img.size) or np.zeros((1080, 1920), bool))
    sf = tmp_path / "s.json"
    sf.write_text(json.dumps(_script(6), ensure_ascii=False), encoding="utf-8")
    main(["--script", str(sf), "--panels", str(_panels(tmp_path / "p")), "--out", str(tmp_path / "out")])
    assert len(seen) == 6
    assert json.loads((tmp_path / "out/manga.json").read_text(encoding="utf-8"))["mask"] is True


def test_default_narration_position_is_valid(tmp_path):
    """ナレーションの位置を省略しても、docstring の例どおりでも通る（レビュー指摘1）。"""
    s = _script(6)
    s["panels"][0]["bubbles"][0]["x"] = 0.6
    s["panels"][0]["narration"] = {"text": "11月27日・東証"}
    s["panels"][2]["bubbles"][0]["x"] = 0.6
    s["panels"][2]["narration"] = {"text": "11月27日・東証", "x": 0.02, "y": 0.03}
    assert len(compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")) == 3


def test_docstring_example_composes(tmp_path):
    import manga_pipeline.compose_note as cn
    doc = cn.__doc__
    start = doc.index('{"lead"')
    end = doc.index("}, …]}", start)
    example = json.loads(doc[start:end] + "}]}".replace("\\\\n", "\\n"))
    p1 = example["panels"][0]
    s = {"lead": example["lead"], "panels": [p1] + [{"n": k, "bubbles": [{"speaker": "mirai", "text": "はい", "x": 0.3}]}
                                                    for k in range(2, 7)]}
    assert len(compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")) == 3


def test_rejects_tail_over_card(tmp_path):
    """吹き出しの尻尾がカードに刺さる配置もエラーにする（レビュー指摘2）。"""
    s = _script(6)
    s["panels"][0]["bubbles"] = [{"speaker": "mirai", "text": "テスト", "x": 0.25, "y": 0.04}]
    s["panels"][0]["cards"] = [{"label": "営業利益", "value": "+45%", "sub": "", "tone": "up", "x": 0.21, "y": 0.17}]
    with pytest.raises(ValueError, match="overlap"):
        compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")


def test_accepts_relaxed_text_limits(tmp_path):
    # note のコマは大きいので、1行18字・4行・1コマ合計100字・ナレーション30字まで使える（2026-11-30 ユーザー判断）
    s = _script(6)
    s["panels"][0]["bubbles"] = [{"speaker": "mirai", "text": "\n".join(["あ" * 18] * 4), "x": 0.3, "y": 0.04},
                                 {"speaker": "corgi", "text": "え" * 18 + "\n" + "お" * 10, "x": 0.8, "y": 0.5}]
    s["panels"][1]["narration"]["text"] = "あ" * 30
    s["panels"][1]["cards"][0].update(label="一二三四五六七八九十一二", sub="一二三四五六七八九十一二三四五六")
    assert len(compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")) == 3


def test_failed_recompose_leaves_no_stale_manga_json(tmp_path, monkeypatch):
    # 組み直しの途中で失敗したら manga.json を残さない（古い manga.json が新旧の画像を混ぜて納品させないように）
    out = tmp_path / "out"
    compose_note(_script(6), _panels(tmp_path / "p"), out)
    import manga_pipeline.compose_note as cn
    calls = {"n": 0}
    real = cn._save_jpeg
    def flaky(*a, **k):
        calls["n"] += 1
        if calls["n"] == 2:
            raise OSError("disk full")
        return real(*a, **k)
    monkeypatch.setattr(cn, "_save_jpeg", flaky)
    with pytest.raises(OSError):
        compose_note(_script(6), _panels(tmp_path / "p"), out)
    assert not (out / "manga.json").exists()


# --- カードの白板はプログラムで描く（AI が描いた白板とカードがずれないように。2026-11-30） ---
from manga_pipeline.compose_note import BOARD_PAD, _Fonts, _layout, _validate  # noqa: E402


def _card_panel(**extra):
    s = _script(6)
    p = s["panels"][1]          # 吹き出し2つ（上）＋カード1枚（x 0.62, y 0.45）＋ナレーション
    p.update(extra)
    return s, p


def test_cards_get_a_board_that_contains_them():
    s, p = _card_panel()
    items = _layout(_validate(s)[1], _Fonts())
    boards = [box for kind, box, _ in items if kind == "board"]
    cards = [box for kind, box, _ in items if kind == "card"]
    assert len(boards) == 1
    l, t, r, b = boards[0]
    for cl, ct, cr, cb in cards:
        assert l + BOARD_PAD <= cl and t + BOARD_PAD <= ct and cr <= r - BOARD_PAD and cb <= b - BOARD_PAD


def test_board_is_drawn_behind_the_cards(tmp_path):
    s, p = _card_panel()
    items = _layout(_validate(s)[1], _Fonts())
    (l, t, r, b), = [box for kind, box, _ in items if kind == "board"]
    (cl, ct, cr, cb), = [box for kind, box, _ in items if kind == "card"]
    out = compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")[0]
    with Image.open(out) as im:
        y0 = PANEL_H + 24                                  # 2コマ目は下段
        px = im.getpixel(((l + cl) // 2 + 2, y0 + (ct + cb) // 2))   # 白板の内側・カードの外
    assert min(px) > 235                                   # 白板の白（元の絵は (200, 220, 23x)）


def test_board_can_be_turned_off():
    s, p = _card_panel(board=False)
    assert not [k for k, _, _ in _layout(_validate(s)[1], _Fonts()) if k == "board"]


def test_board_overlapping_a_bubble_is_rejected(tmp_path):
    s, p = _card_panel()
    p["cards"][0].update(x=0.62, y=0.27)                   # 白板の余白がクロの吹き出しの尻尾に掛かる
    with pytest.raises(ValueError, match="board"):
        compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")


# --- 吹き出しを絵の空いた場所へ寄せる（2026-12-02） ---
import numpy as np  # noqa: E402
from manga_pipeline.compose_note import BUSY_WARN, TAIL_REACH, _busy_map  # noqa: E402


def _striped(path: Path, busy_box):
    """白い壁の上に、busy_box の範囲だけ細かい縞（人物の代わり）を描く。"""
    im = Image.new("RGB", (PANEL_W, PANEL_H), (245, 240, 230))
    d = ImageDraw.Draw(im)
    l, t, r, b = busy_box
    for x in range(l, r, 8):
        d.line((x, t, x, b), fill=(20, 20, 20), width=3)
    im.save(path)
    return im


def _one_bubble_panel(**b):
    s = _script(6)
    p = s["panels"][0]
    p["bubbles"] = [dict({"speaker": "corgi", "text": "あいうえおかきくけこ\nさしすせそ", "x": 0.3, "y": 0.04}, **b)]
    return s, p


def _bubble_box(items):
    return [box for kind, box, _ in items if kind == "bubble"][0]


def _busy_of(busy, box):
    l, t, r, b = box
    return float(busy[t // 4:b // 4, l // 4:r // 4].mean())


def test_bubble_moves_off_drawn_content(tmp_path):
    im = _striped(tmp_path / "p.png", (0, 60, 520, 1080))       # 左端に頭の高い人物（帽子がコマの上 6% まで）
    s, p = _one_bubble_panel(x=0.14, y=0.04)                    # 話者はその人物
    busy = _busy_map(im)
    hint = _bubble_box(_layout(_validate(s)[0], _Fonts()))
    placed = _bubble_box(_layout(_validate(s)[0], _Fonts(), busy))
    assert _busy_of(busy, hint) > 0.1
    assert _busy_of(busy, placed) < BUSY_WARN                   # 人物の横の空いた壁へ寄る
    l, _, r, _ = placed
    sx = round(0.14 * PANEL_W)
    assert l - TAIL_REACH <= sx <= r + TAIL_REACH               # 尻尾は斜めに伸ばして話者を指せる範囲


def test_fixed_bubble_is_not_moved(tmp_path):
    im = _striped(tmp_path / "p.png", (0, 0, 1000, 700))
    s, p = _one_bubble_panel(fixed=True)
    assert _bubble_box(_layout(_validate(s)[0], _Fonts(), _busy_map(im))) == \
        _bubble_box(_layout(_validate(s)[0], _Fonts()))


def test_warning_when_no_empty_space(tmp_path):
    d = tmp_path / "p"
    _panels(d)
    _striped(d / "p1.png", (0, 0, PANEL_W, PANEL_H))             # 1コマ目は全面が人物
    compose_note(_script(6), d, tmp_path / "out")
    meta = json.loads((tmp_path / "out" / "manga.json").read_text(encoding="utf-8"))
    assert [w["panel"] for w in meta["warnings"]] == [1]
    assert meta["warnings"][0]["what"].startswith("bubble")


def test_no_warnings_on_plain_panels(tmp_path):
    compose_note(_script(6), _panels(tmp_path / "p"), tmp_path / "out")
    assert json.loads((tmp_path / "out" / "manga.json").read_text(encoding="utf-8"))["warnings"] == []


# --- カードの背景のバリエーション（白板・黒板・モニター） ---
@pytest.mark.parametrize("style, dark", [("white", False), (True, False), ("black", True), ("monitor", True)])
def test_board_styles(tmp_path, style, dark):
    s, p = _card_panel(board=style)
    items = _layout(_validate(s)[1], _Fonts())
    (l, t, r, b), = [box for kind, box, _ in items if kind == "board"]
    (cl, ct, cr, cb), = [box for kind, box, _ in items if kind == "card"]
    out = compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")[0]
    with Image.open(out) as im:
        px = im.getpixel(((l + cl) // 2 + 2, PANEL_H + 24 + (ct + cb) // 2))
    assert (max(px) < 90) if dark else (min(px) > 235)


def test_unknown_board_style_rejected(tmp_path):
    s, p = _card_panel(board="neon")
    with pytest.raises(ValueError, match="board"):
        compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")


# --- 話者ごとの色分け・短い尻尾・板の影と持ち上げ（2026-12-07） ---
from manga_pipeline.compose_note import (BOARD_MAX_BOTTOM, BUBBLE_STYLES, TAIL_LEN, TAIL_MAX_ANGLE,  # noqa: E402
                                         _tail)


def test_every_speaker_has_a_bubble_color():
    from manga_pipeline.compose import SPEAKERS
    assert set(BUBBLE_STYLES) == set(SPEAKERS)


def test_bubble_is_filled_with_the_speaker_color(tmp_path):
    s, p = _one_bubble_panel(speaker="corgi", x=0.3, y=0.04)
    items = _layout(_validate(s)[0], _Fonts())
    l, t, r, b = _bubble_box(items)
    out = compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")[0]
    with Image.open(out) as im:
        px = im.getpixel((r - 50, b - 12))                  # 文字の無い右下の内側
    want = tuple(int(BUBBLE_STYLES["corgi"]["fill"][i:i + 2], 16) for i in (1, 3, 5))
    assert all(abs(a - w) < 10 for a, w in zip(px, want))


def test_tail_is_short_and_not_flat():
    box = (100, 40, 500, 200)
    for sx in (0.05, 0.2, 0.9):                            # 話者が吹き出しから遠くても
        base_c, (tx, ty) = _tail(box, {"x": sx})
        assert ((tx - base_c) ** 2 + (ty - 200) ** 2) ** 0.5 <= TAIL_LEN + 1
        assert ty - 200 >= TAIL_LEN * 0.6                  # 真下から TAIL_MAX_ANGLE 度までしか傾かない
    assert TAIL_MAX_ANGLE <= 50


def test_low_board_is_lifted_above_the_floor():
    s, p = _card_panel()
    p["cards"][0].update(y=0.62)                           # そのままだと板の下端が 0.9 近くまで下がる
    (_, _, _, b), = [box for kind, box, _ in _layout(_validate(s)[1], _Fonts()) if kind == "board"]
    assert b <= round(BOARD_MAX_BOTTOM * PANEL_H)


# --- セリフの中の強調（**…** は同じ大きさの色付きの太字。2026-12-10） ---
from manga_pipeline.compose_note import (EMPH_UNDERLINE, EMPH_UNDERLINE_GAP, FONT_SIZE,  # noqa: E402
                                         MAX_EMPH_PER_PANEL, PAD_Y, _segments)


def test_segments_split_emphasis():
    assert _segments("燃料は**15〜25%減**だ") == [("燃料は", False), ("15〜25%減", True), ("だ", False)]
    assert _segments("ふつうの行") == [("ふつうの行", False)]


@pytest.mark.parametrize("text", ["**閉じていない", "空の****強調"])
def test_bad_emphasis_rejected(tmp_path, text):
    s, p = _one_bubble_panel(text=text)
    with pytest.raises(ValueError, match="panel 1"):
        compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")


def test_emphasis_markers_do_not_count_as_characters(tmp_path):
    s, p = _one_bubble_panel(text="**" + "あ" * 18 + "**")    # 表示は18字ちょうど
    assert len(compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")) == 3


def test_too_many_emphasized_parts_rejected(tmp_path):
    s, p = _one_bubble_panel(text="\n".join(f"**{k}**" for k in range(MAX_EMPH_PER_PANEL + 1)))
    with pytest.raises(ValueError, match="emphasized"):
        compose_note(s, _panels(tmp_path / "p"), tmp_path / "out")


def test_emphasis_is_bold_underlined_at_the_same_size(tmp_path):
    plain, _ = _one_bubble_panel(text="あいうえおかきくけこ")
    marked, _ = _one_bubble_panel(text="**あいうえおかきくけこ**")
    hp = _bubble_box(_layout(_validate(plain)[0], _Fonts()))
    hm = _bubble_box(_layout(_validate(marked)[0], _Fonts()))
    assert hm[3] - hm[1] == hp[3] - hp[1]                    # 高さ（＝文字の大きさ）は同じ
    def underline_dark(script, box, d):
        out = compose_note(script, _panels(d / "p"), d / "out")[0]
        l, t, r, b = box
        y = t + PAD_Y + FONT_SIZE + EMPH_UNDERLINE_GAP + EMPH_UNDERLINE // 2   # 下線が引かれる高さ
        with Image.open(out) as im:
            return sum(max(im.getpixel((x, y))) < 80 for x in range(l + 40, r - 40, 4))
    assert underline_dark(marked, hm, tmp_path / "m") > 3 * underline_dark(plain, hp, tmp_path / "n") + 10


# --- 吹き出しは人物だけを避け、背景には重なってよい（2026-12-16） ---
from manga_pipeline.compose_note import _mask_map, _overlaps, _with_tail  # noqa: E402

FIGURE = (560, 400, 900, 1080)                                  # 人物（頭はコマの上から 37%）


def _rect_masker(*boxes):
    def masker(img):
        m = np.zeros((img.size[1], img.size[0]), bool)
        for l, t, r, b in boxes:
            m[t:b, l:r] = True
        return m
    return masker


def _busy_background(path: Path):
    """窓や街並みのように、コマ全体に描き込みがある背景（以前は「人物」と区別できなかった）。"""
    return _striped(path, (0, 0, PANEL_W, PANEL_H))


def test_bubble_stays_above_the_speaker_over_a_busy_background(tmp_path):
    d = tmp_path / "p"
    _panels(d)
    _busy_background(d / "p1.png")
    s, p = _one_bubble_panel(x=0.38, y=0.04)                    # 話者は人物（x≒730）
    compose_note(s, d, tmp_path / "out", masker=_rect_masker(FIGURE))
    meta = json.loads((tmp_path / "out" / "manga.json").read_text(encoding="utf-8"))
    assert meta["warnings"] == [] and meta["mask"] is True
    img = Image.open(d / "p1.png")
    items = _layout(_validate(s)[0], _Fonts(), _busy_map(img), _mask_map(_rect_masker(FIGURE)(img)))
    (_, box, b), = [it for it in items if it[0] == "bubble"]
    assert not _overlaps(_with_tail(box, b), FIGURE)            # 人物には掛からない
    assert box[1] < 0.15 * PANEL_H                              # 背景の描き込みを避けて床へ下りない（上に残る）


def test_todays_case_bubbles_do_not_drop_to_the_floor(tmp_path):
    """2026-12-16 の1コマ目：上の背景（窓・街並み）が描き込みで埋まり、床だけが無地。人物2人の横の床へ下りていた。"""
    im = Image.new("RGB", (PANEL_W, PANEL_H), (235, 235, 240))  # 床（無地）
    d = ImageDraw.Draw(im)
    for x in range(0, PANEL_W, 8):
        d.line((x, 0, x, 500), fill=(20, 20, 20), width=3)      # 上半分は窓と街並み
    figs = [(640, 438, 825, 1050), (1035, 435, 1315, 1045)]
    for f in figs:
        d.rectangle(f, fill=(30, 30, 30))
    s = _script(6)
    s["panels"][0]["bubbles"] = [
        {"speaker": "mirai", "text": "日経平均が下げた日に\nオハラが**+22.95%**…？", "x": 0.30, "y": 0.04},
        {"speaker": "gonda", "text": "ストップ高っしょ！\n明日も上がるって！", "x": 0.70, "y": 0.04}]
    items = _layout(_validate(s)[0], _Fonts(), _busy_map(im), _mask_map(_rect_masker(*figs)(im)))
    for _, box, b in [it for it in items if it[0] == "bubble"]:
        assert not any(_overlaps(_with_tail(box, b), f) for f in figs)
        assert box[3] < 435                                     # 頭より上


def test_warning_when_a_bubble_must_cover_a_character(tmp_path):
    d = tmp_path / "p"
    _panels(d)
    compose_note(_script(6), d, tmp_path / "out", masker=_rect_masker((0, 0, PANEL_W, PANEL_H)))
    meta = json.loads((tmp_path / "out" / "manga.json").read_text(encoding="utf-8"))
    w = [x for x in meta["warnings"] if x["panel"] == 1]
    assert w and w[0]["what"].startswith("bubble") and w[0]["overlap"] > 0.5


def test_no_mask_warning_for_busy_background_alone(tmp_path):
    d = tmp_path / "p"
    _panels(d)
    for n in range(1, 7):
        _busy_background(d / f"p{n}.png")
    compose_note(_script(6), d, tmp_path / "out", masker=_rect_masker())   # 人物なし・背景だけ描き込み
    assert json.loads((tmp_path / "out" / "manga.json").read_text(encoding="utf-8"))["warnings"] == []


def test_mask_failure_falls_back_to_the_old_measure(tmp_path, capsys):
    def broken(img):
        raise RuntimeError("onnxruntime is not installed")
    compose_note(_script(6), _panels(tmp_path / "p"), tmp_path / "out", masker=broken)
    meta = json.loads((tmp_path / "out" / "manga.json").read_text(encoding="utf-8"))
    assert meta["mask"] is False and meta["warnings"] == []
    assert "character mask unavailable" in capsys.readouterr().err


def test_without_masker_the_old_measure_is_used(tmp_path):
    compose_note(_script(6), _panels(tmp_path / "p"), tmp_path / "out")
    assert json.loads((tmp_path / "out" / "manga.json").read_text(encoding="utf-8"))["mask"] is False


def test_floating_props_do_not_raise_warnings(tmp_path):
    """切り出しは人物のほかに、目立つ小物（吊るした鉢植え・棚の上の物）も拾うことがある（2026-12-16 の試し描き）。
    床まで届かない小さな塊は人物ではないとみなし、重なっても警告しない（なるべく避けはする）。"""
    d = tmp_path / "p"
    _panels(d)
    plant = (800, 26, 1050, 300)                                # 上の方に浮いた小物（下端はコマの 28%・面積 3.3%）
    compose_note(_script(6), d, tmp_path / "out", masker=_rect_masker(plant))
    meta = json.loads((tmp_path / "out" / "manga.json").read_text(encoding="utf-8"))
    assert meta["warnings"] == []


def test_mask_map_separates_characters_from_props():
    m = np.zeros((PANEL_H, PANEL_W), bool)
    m[400:1080, 560:900] = True                                 # 床に立つ人物
    m[100:300, 1400:1500] = True                                # 浮いた小物
    mm = _mask_map(m)
    assert mm[700 // 4, 700 // 4] == 2 and mm[200 // 4, 1450 // 4] == 1 and mm[50 // 4, 50 // 4] == 0


def test_large_character_cut_by_a_desk_is_still_a_character():
    m = np.zeros((PANEL_H, PANEL_W), bool)
    m[250:700, 600:1100] = True                                 # 机の後ろの上半身（下端 65%・面積 11%）
    assert _mask_map(m)[500 // 4, 800 // 4] == 2


def test_manga_json_carries_render_records(tmp_path):
    """p{n}.json（render.sh の描画の記録）があれば manga.json の "render" に写す。無いコマは null。"""
    _panels(tmp_path / "panels")
    rec = {"n": 1, "run_id": "r1", "result": "ok", "model": "gpt-6.3-astra", "reasoning_effort": "medium",
           "requested": {"model": "gpt-6.3-astra", "reasoning_effort": "medium"}, "secs": 95, "images": 1}
    (tmp_path / "panels" / "p1.json").write_text(json.dumps(rec))
    compose_note(_script(), tmp_path / "panels", tmp_path / "out")
    meta = json.loads((tmp_path / "out" / "manga.json").read_text())
    assert meta["render"]["1"]["reasoning_effort"] == "medium" and meta["render"]["1"]["secs"] == 95
    assert "result" not in meta["render"]["1"] and meta["render"]["2"] is None


def test_manga_json_carries_run_history(tmp_path):
    """runs.jsonl（ワークフローが依頼ごとに足す status.json）を manga.json の "runs" に写す。"""
    _panels(tmp_path / "panels")
    lines = [{"run_id": "r1", "panels": {"1": "ok", "2": "failed"}}, {"run_id": "r2", "panels": {"2": "ok"}}]
    (tmp_path / "panels" / "runs.jsonl").write_text("\n".join(json.dumps(x) for x in lines) + "\nbroken\n")
    compose_note(_script(), tmp_path / "panels", tmp_path / "out")
    meta = json.loads((tmp_path / "out" / "manga.json").read_text())
    assert [r["run_id"] for r in meta["runs"]] == ["r1", "r2"]
