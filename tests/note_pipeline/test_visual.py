"""型V（note_pipeline/visual.py）の部品と、描画・文字の自己チェック。"""
import json

import pytest

from note_pipeline import charts, visual as v


def test_text_helpers_escape_and_mark_frame():
    s = v.T(10, 20, "A<B&C", 30, role="frame")
    assert "A&lt;B&amp;C" in s and 'data-role="frame"' in s and 'dominant-baseline="central"' in s
    assert v.tw("ab", 10) == pytest.approx(12) and v.tw("あい", 10) == pytest.approx(20)
    h = v.header("結論のタイトル", "サブ", 2)
    assert "結論のタイトル" in h and "②" in h and h.count('data-role="frame"') == 3


def test_page_uses_static_noto_fonts():
    html = v.page("<g/>")
    assert html.count("@font-face") == 2 and "NotoSansJP-400.ttf" in html and "NotoSansJP-700.ttf" in html
    assert 'viewBox="0 0 1920 1080"' in html and 'id="hGold"' in html and 'id="mkAir"' in html


def test_parts_are_proportional():
    # タンクの液面の高さは値に比例する（level=85 なら 100 の 85%）
    s = v.tank(100, 500, 120, 200, "level", level=85)
    assert 'y="330.0"' in s or 'y="330"' in s
    w = v.waffle(0, 0, 85, 0)
    assert w.count('stroke-dasharray="6 5"') == 15      # 減る分 15 マス
    w2 = v.waffle(0, 0, 75, 10)
    assert w2.count('url(#hNavy)') == 10 and w2.count('stroke-dasharray="6 5"') == 15
    assert v.iso_bar(0, 100, 50, 40).count("<path") == 2
    assert not hasattr(v, "turbofan")      # 物の絵は Codex の部品で描く（手本のエンジンは見本のファイルの中だけ）


def test_cutout_and_image_place_codex_part(tmp_path):
    from PIL import Image, ImageDraw
    src = tmp_path / "part.png"
    im = Image.new("RGB", (600, 400), (250, 248, 243))
    d = ImageDraw.Draw(im)
    d.rectangle([200, 100, 399, 299], fill=(30, 58, 95))
    d.rectangle([280, 180, 319, 219], fill=(250, 248, 243))      # 物の中の白い部分（透明にしない）
    im.save(src)
    size = v.cutout(src, tmp_path / "cut.png", pad=10)
    assert size == (220, 220)
    cut = Image.open(tmp_path / "cut.png")
    assert cut.mode == "RGBA" and cut.getpixel((2, 2))[3] == 0 and cut.getpixel((110, 110))[3] == 255
    part = v.image(tmp_path / "cut.png", 960, 300, h=440, anchor="middle")
    assert part.scale == 2 and part.box == (740, 300, 1180, 740)
    assert part.at(110, 110) == (960, 520)
    assert part.svg.startswith('<image href="data:image/png;base64,')
    assert v.grid_preview(tmp_path / "cut.png", tmp_path / "grid.png") and (tmp_path / "grid.png").exists()
    c = v.callout(500, 400, 700, 300, "ファン")
    assert 'text-anchor="start"' in c and "M686.0 300.0" in c


def test_type_v_uses_src_like_type_x(tmp_path):
    from PIL import Image
    src = tmp_path / "v.png"
    Image.new("RGB", (1920, 1080), "white").save(src)
    out = charts.render({"type": "V", "title": "t", "src": str(src)}, tmp_path / "fig1.jpg", number=1)
    assert Image.open(out).size == (1920, 1080)
    fb = {"type": "D", "title": "代わり", "subtitle": "", "source": "出典：x",
          "cards": [{"label": "a", "value": "1", "sub": "", "tone": "navy"}]}
    out2 = charts.render({"type": "V", "src": str(tmp_path / "none.png"), "fallback": fb}, tmp_path / "f2.jpg", number=2)
    assert out2.exists()


needs_browser = pytest.mark.skipif(not v.available(), reason="node と Playwright が無い環境")


@needs_browser
def test_render_reports_overlap_outside_small_and_wordiness(tmp_path):
    body = (v.header("タイトル", "サブ", 1)
            + v.T(300, 400, "重なる文字その一", 40) + v.T(320, 405, "重なる文字その二", 40)
            + v.T(1900, 600, "はみ出す文字", 40) + v.T(300, 800, "小さい", 18)
            + v.source_line("出典：テスト"))
    rep = v.render(v.page(body), tmp_path / "a.png")
    kinds = {i["kind"] for i in rep["issues"]}
    assert {"overlap", "outside", "small"} <= kinds
    assert rep["body_chars"] == len("重なる文字その一重なる文字その二はみ出す文字小さい")   # 見出し・出典は数えない
    assert (tmp_path / "a.png").exists() and (tmp_path / "a.html").exists()
    wordy = v.render(v.page(v.T(100, 500, "あ" * 210, 26)), tmp_path / "b.png")
    assert any(i["kind"] == "too_wordy" for i in wordy["issues"])


@needs_browser
def test_render_png_size_and_cli(tmp_path):
    from PIL import Image
    html = tmp_path / "c.html"
    html.write_text(v.page(v.header("見出し", "", 1) + v.T(400, 500, "本文", 40)), encoding="utf-8")
    assert v.main(["--html", str(html), "--out", str(tmp_path / "c.png"), "--json"]) == 0
    assert Image.open(tmp_path / "c.png").size == (1920, 1080)
