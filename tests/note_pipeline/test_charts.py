from pathlib import Path

import pytest
from fontTools.ttLib import TTFont
from PIL import Image

from note_pipeline import charts, fonts, header, style

COMMON = {"title": "出来高は平常時の9倍", "subtitle": "2026年11月4日", "source": "出典：テスト"}

SPECS = {
    "A": {"dates": [f"2026-{m:02d}-01" for m in range(5, 11)] + ["2026-11-04"],
          "close": [100, 110, 105, 120, 118, 130, 150], "volume": [1, 2, 1, 3, 2, 4, 9],
          "annotations": [{"date": "2026-11-04", "text": "決算"}]},
    "B": {"periods": ["23/3", "24/3", "25/3", "26/3予"], "sales": [100, 120, 140, 160],
          "op_income": [10, 12, 15, 20], "forecast_from": 3},
    "C": {"columns": ["PER", "時価総額(億円)", "騰落率"],
          "rows": [{"name": "A社", "values": [12.3, 1500, 5.2]}, {"name": "B社", "values": [30.1, 800, -3.1]}],
          "shade_cols": [0, 2]},
    "D": {"cards": [{"label": "日経平均", "value": "62,188円", "sub": "−893円", "tone": "down"},
                    {"label": "ドル円", "value": "152.3円", "sub": "+0.4円", "tone": "up"},
                    {"label": "SOX", "value": "7,010", "sub": "+1.2%", "tone": "up"},
                    {"label": "米上院", "value": "54:44", "sub": "民主党", "tone": "navy"}]},
    "E": {"labels": ["電気機器", "銀行", "不動産"], "values": [-2.1, 1.3, 0.4], "highlight": "電気機器"},
    "F": {"table": {"header": ["論点", "過去", "今回", "私の見方"],
                    "rows": [["①", "a", "b", "c"], ["②", "d", "e", "f"]], "emphasis_col": 3}},
}


@pytest.mark.parametrize("kind", list(SPECS))
def test_each_chart_type_renders_1920x1080_jpeg(kind, tmp_path):
    spec = {"type": kind, **COMMON, **SPECS[kind]}
    out = charts.render(spec, tmp_path / f"fig_{kind}.jpg", number=1)
    im = Image.open(out)
    assert im.format == "JPEG"
    assert im.size == (1920, 1080)


def test_diagram_boxes_variant_renders(tmp_path):
    spec = {"type": "F", **COMMON, "boxes": [{"text": "利上げ"}, {"text": "円高"}, {"text": "輸出株安"}],
            "arrows": [[0, 1], [1, 2]]}
    assert Image.open(charts.render(spec, tmp_path / "f.jpg", number=2)).size == (1920, 1080)


def test_unknown_type_raises(tmp_path):
    with pytest.raises(ValueError):
        charts.render({"type": "Z", **COMMON}, tmp_path / "x.jpg", number=1)


def test_web_search_note_in_source():
    assert "Web検索値" in style.source_text("出典：株探", web_search=True)
    assert "Web検索値" not in style.source_text("出典：株探", web_search=False)


@pytest.mark.parametrize("kind", ["theme", "stock", "paid"])
def test_header_sizes_and_dark_bg(kind, tmp_path):
    out = header.render_header(kind, "テーマ", "見出しのテスト", "リード文", tmp_path / f"h_{kind}.jpg",
                               callouts=["+22%", "営業益 26億円"])
    im = Image.open(out).convert("RGB")
    assert im.size == (1920, 1005)
    r, g, b = im.getpixel((1900, 990))
    assert (r + g + b) / 3 < 110, (r, g, b)  # 暗い背景（インパクト重視）


def test_header_kinds_differ(tmp_path):
    px = {k: Image.open(header.render_header(k, "", "見出し", "", tmp_path / f"{k}.jpg")).convert("RGB").getpixel((1900, 20))
          for k in ("theme", "stock", "paid")}
    assert len(set(px.values())) == 3


def test_figures_have_no_logo(tmp_path):
    spec = {"type": "D", **COMMON, **SPECS["D"]}
    im = Image.open(charts.render(spec, tmp_path / "d.jpg", number=1)).convert("RGB")
    r, g, b = im.getpixel((1860, 1040))
    assert min(r, g, b) > 235, (r, g, b)  # 右下は背景のまま（ロゴを貼らない）


def test_title_is_large_for_phone():
    assert style.SIZES["title"] >= 34 and style.SIZES["tick"] >= 17 and style.SIZES["label"] >= 20


def test_fonts_are_static_400_700():
    paths = fonts.ensure_fonts()
    for key, weight in (("regular", 400), ("bold", 700)):
        f = TTFont(paths[key])
        assert "fvar" not in f
        assert f["OS/2"].usWeightClass == weight


def test_comparison_table_allows_missing_values(tmp_path):
    spec = {"type": "C", **COMMON, "columns": ["PER", "騰落率"],
            "rows": [{"name": "赤字社", "values": ["—", 3.0]}, {"name": "B社", "values": [20.0, None]},
                     {"name": "C社", "values": [10.0, -1.0]}], "shade_cols": [0, 1]}
    assert Image.open(charts.render(spec, tmp_path / "c.jpg", number=1)).size == (1920, 1080)


def test_price_chart_allows_missing_volume_and_sparse_dates(tmp_path):
    spec = {"type": "A", **COMMON, "dates": ["2026-07-17", "2026-08-06", "2026-09-02", "2026-11-05", "2026-11-06"],
            "close": [1500, 1800, 1850, 1919, 2076], "volume": [None, 120000, None, None, 457900],
            "annotations": [{"date": "2026-11-06", "text": "上方修正"}]}
    assert Image.open(charts.render(spec, tmp_path / "a.jpg", number=1)).size == (1920, 1080)


def test_month_labels_not_duplicated():
    import matplotlib.dates as mdates
    from datetime import datetime
    labels = charts.date_tick_labels([datetime(2026, 7, 17), datetime(2026, 11, 6)])
    assert len(labels) == len(set(labels))


def test_header_wrap_no_leading_punctuation():
    from PIL import ImageDraw, ImageFont
    f = ImageFont.truetype(str(fonts.ensure_fonts()["bold"]), 84)
    d = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    text = "全面安の日にストップ高、決算とガイダンスが示した次の論点は何か"
    for width in range(600, 1000, 13):
        lines = header._wrap(d, text, f, width)
        assert all(ln[:1] not in header.NO_LINE_START for ln in lines[1:]), lines


def test_header_wrap_prefers_break_after_punctuation():
    from PIL import ImageDraw, ImageFont
    f = ImageFont.truetype(str(fonts.ensure_fonts()["bold"]), 84)
    d = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    lines = header._balanced_wrap(d, "日経平均3,643円安の理由、中間選挙とデータセンター", f, 1002)
    assert lines[0].endswith("、")


def test_volume_tick_format():
    assert charts.fmt_volume(500000) == "50万"
    assert charts.fmt_volume(2_000_000) == "200万"
    assert charts.fmt_volume(1.2e8) == "1.2億"
    assert charts.fmt_volume(0) == "0"


def test_header_wrap_keeps_numbers_together():
    from PIL import ImageDraw, ImageFont
    f = ImageFont.truetype(str(fonts.ensure_fonts()["bold"]), 104)
    d = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    for width in range(500, 1100, 17):
        lines = header._wrap(d, "日経平均3,643円安の理由とSOX指数", f, width)
        assert not any(ln.endswith(("3", "3,", "3,6", "3,64")) and nxt[:1].isdigit()
                       for ln, nxt in zip(lines, lines[1:])), lines


def test_table_font_fits_cell():
    size = charts.fit_fontsize("終値前日比(%)", col_w=0.2, base=20)
    assert size < 20
    assert charts.fit_fontsize("A社", col_w=0.2, base=20) == 20


def test_header_wrap_keeps_unit_with_number():
    toks = header._TOKEN_RE.findall("日経平均3,643円安")
    assert "3,643円" in toks


def test_chart_a_hlines_positions_ylim_and_notes(tmp_path):
    spec = {"type": "A", **COMMON, **SPECS["A"], "ylim": [90, 170],
            "hlines": [{"y": 125, "label": "自社株買い価格 125円"},
                       {"y": 100, "label": "前回安値", "color": "down", "style": "dotted"}],
            "annotations": [{"date": "2026-11-04", "text": "11/4 決算", "pos": "above-left"},
                            {"date": "2026-11-04", "text": "場中高値160円", "y": 160, "pos": "below-left",
                             "highlight": False},
                            {"date": "2026-08-01", "text": "8/1 高値", "style": "note", "pos": "below"}]}
    assert Image.open(charts.render(spec, tmp_path / "a.jpg", number=1)).size == (1920, 1080)


@pytest.mark.parametrize("pos,expect", [
    ("above", (0, 1, "center")), ("below", (0, -1, "center")), ("left", (-1, 0, "right")),
    ("right", (1, 0, "left")), ("above-left", (-1, 1, "right")), ("below-right", (1, -1, "left"))])
def test_annotation_offset_direction(pos, expect):
    dx, dy, ha, va = charts.annotation_offset(pos)
    sign = lambda v: (v > 0) - (v < 0)  # noqa: E731
    assert (sign(dx), sign(dy), ha) == expect


def test_annotation_offset_rejects_unknown():
    with pytest.raises(ValueError):
        charts.annotation_offset("middle")


def test_chart_b_series_labels(tmp_path):
    spec = {"type": "B", **COMMON, **SPECS["B"], "series_labels": ["売上収益", "営業利益"]}
    assert Image.open(charts.render(spec, tmp_path / "b.jpg", number=1)).size == (1920, 1080)


# ---- 型G（折れ線の比較）・型H（レーダー）・型I（縦棒）・型A の指数対応 ----

DATES_G = [f"2026-{m:02d}-{d:02d}" for m in range(6, 12) for d in (3, 17)]
SPEC_G = {"type": "G", **COMMON, "normalize": True, "dates": DATES_G,
          "series": [{"label": "アドバンテスト", "values": [100 + i * 6 for i in range(12)]},
                     {"label": "東京エレクトロン", "values": [200 + i * 5 for i in range(12)]},
                     {"label": "日経平均", "values": [40000 + i * 300 for i in range(11)] + [None]}],
          "annotations": [{"date": "2026-08-03", "text": "8/3 決算"}, {"date": "2026-08-17", "text": "利下げ"}]}
SPEC_H = {"type": "H", **COMMON,
          "axes": [{"label": "割安さ", "raw": "PER 12倍"}, {"label": "成長", "raw": "増収率 +18%"},
                   {"label": "収益力", "raw": "ROE 15%"}, {"label": "財務", "raw": "自己資本比率 60%"},
                   {"label": "還元", "raw": "利回り 2.5%"}, {"label": "勢い", "raw": "3か月 +22%"}],
          "series": [{"label": "A社", "scores": [80, 60, 75, 90, 40, 70]},
                     {"label": "B社", "scores": [30, 90, 55, 50, 70, 35]}]}
SPEC_I = {"type": "I", **COMMON, "labels": ["2020", "2021", "2022", "2023", "2024", "2025"],
          "values": [3.2, -1.5, 0.8, 5.1, -2.4, 1.9], "highlight": "2023"}


@pytest.mark.parametrize("spec", [SPEC_G, SPEC_H, SPEC_I], ids=["G", "H", "I"])
def test_new_chart_types_render_1920x1080(spec, tmp_path):
    im = Image.open(charts.render(spec, tmp_path / f"{spec['type']}.jpg", number=1))
    assert im.format == "JPEG" and im.size == (1920, 1080)


def test_line_compare_without_normalize_and_hlines(tmp_path):
    spec = {**SPEC_G, "normalize": False, "unit": "円",
            "series": [{"label": "日経平均", "values": [40000 + i * 300 for i in range(12)]},
                       {"label": "TOPIX連動", "values": [39000 + i * 250 for i in range(12)]}],
            "hlines": [{"y": 42000, "label": "前回高値"}]}
    assert Image.open(charts.render(spec, tmp_path / "g.jpg", number=1)).size == (1920, 1080)


@pytest.mark.parametrize("n", [1, 5])
def test_line_compare_rejects_series_count(n, tmp_path):
    spec = {**SPEC_G, "series": [{"label": f"s{k}", "values": list(range(1, 13))} for k in range(n)]}
    with pytest.raises(ValueError):
        charts.render(spec, tmp_path / "g.jpg", number=1)


def test_rebase_100_uses_first_valid_value():
    assert charts.rebase_100([None, 50, 75, None, 100]) == [None, 100.0, 150.0, None, 200.0]


def test_spread_positions_keeps_gap_and_bounds():
    ys = charts.spread_positions([0.50, 0.52, 0.51, 0.99], gap=0.15)
    assert all(0 <= y <= 1 for y in ys)
    s = sorted(ys)
    assert all(b - a >= 0.15 - 1e-9 for a, b in zip(s, s[1:]))
    assert ys[3] == max(ys)  # 元の並び順を保つ


@pytest.mark.parametrize("patch", [
    {"series": [{"label": "A社", "scores": [101, 60, 75, 90, 40, 70]}, {"label": "B社", "scores": [1] * 6}]},
    {"series": [{"label": "A社", "scores": [50] * 5}, {"label": "B社", "scores": [50] * 6}]},
    {"axes": [{"label": f"項目{k}"} for k in range(4)],
     "series": [{"label": "A社", "scores": [50] * 4}, {"label": "B社", "scores": [50] * 4}]},
    {"series": [{"label": f"S{k}", "scores": [50] * 6} for k in range(4)]}])
def test_radar_rejects_bad_spec(patch, tmp_path):
    with pytest.raises(ValueError):
        charts.render({**SPEC_H, **patch}, tmp_path / "h.jpg", number=1)


def test_radar_scores_percentile_and_direction():
    raw = {"A社": [10.0, 5.0], "B社": [20.0, 15.0], "C社": [30.0, 10.0]}
    s = charts.radar_scores(raw, higher_is_better=[False, True])
    assert s["A社"] == [100, 0] and s["B社"] == [50, 100] and s["C社"] == [0, 50]


def test_radar_scores_ties_share_score():
    s = charts.radar_scores({"A": [1.0], "B": [1.0], "C": [3.0]}, higher_is_better=[True])
    assert s["A"] == s["B"] == [25] and s["C"] == [100]


def test_vertical_bars_many_with_missing_and_no_sign_color(tmp_path):
    spec = {"type": "I", **COMMON, "labels": [f"{m}月" for m in range(1, 13)],
            "values": [120, 135, None, 150, 160, 158, 170, 180, 175, 190, 205, 210], "unit": "億円",
            "color_by_sign": False, "highlight": "12月", "hlines": [{"y": 160, "label": "平均"}]}
    assert Image.open(charts.render(spec, tmp_path / "i.jpg", number=1)).size == (1920, 1080)


def test_value_label_format():
    assert charts.bar_value_label(3.21, "%", signed=True, decimals=1) == "+3.2%"
    assert charts.bar_value_label(-2.0, "%", signed=True, decimals=1) == "−2.0%"
    assert charts.bar_value_label(1500, "億円", signed=False, decimals=0) == "1,500億円"


def test_price_chart_for_index_without_volume(tmp_path):
    spec = {"type": "A", **COMMON, "dates": DATES_G, "close": [148.2 + i * 0.4 for i in range(12)],
            "volume": [None] * 12, "annotations": [{"date": "2026-09-17", "text": "日銀会合"}]}
    assert not charts.has_volume(spec)
    assert not charts.has_volume({k: v for k, v in spec.items() if k != "volume"})
    assert charts.has_volume(SPECS["A"])
    assert Image.open(charts.render(spec, tmp_path / "a.jpg", number=1)).size == (1920, 1080)


def test_tick_decimals_follow_span():
    assert charts.tick_decimals(5000) == 0
    assert charts.tick_decimals(12) == 0
    assert charts.tick_decimals(3) == 1
    assert charts.tick_decimals(0.3) == 2


def test_graph_and_text_type_groups():
    assert charts.GRAPH_TYPES == {"A", "B", "E", "G", "H", "I"}
    assert charts.TEXT_TYPES == {"C", "D", "F"}


def test_chart_x_uses_external_image(tmp_path):
    from PIL import Image

    from note_pipeline import charts
    src = tmp_path / "p1.png"
    Image.new("RGB", (1600, 1000), "white").save(src)
    out = charts.render({"type": "X", "title": "外で描いた図", "src": str(src)}, tmp_path / "fig1.jpg", number=1)
    with Image.open(out) as im:
        assert im.size == (1920, 1080) and im.format == "JPEG"


def test_chart_x_requires_src(tmp_path):
    import pytest

    from note_pipeline import charts
    with pytest.raises(ValueError):
        charts.render({"type": "X", "src": str(tmp_path / "none.png")}, tmp_path / "f.jpg", number=1)


def test_chart_x_falls_back_when_src_missing(tmp_path):
    from PIL import Image

    from note_pipeline import charts
    spec = {"type": "X", "title": "t", "src": str(tmp_path / "none.png"),
            "fallback": {"type": "I", "title": "代わりの図", "subtitle": "s", "source": "出典：x",
                         "labels": ["a", "b"], "values": [1.0, -2.0]}}
    out = charts.render(spec, tmp_path / "f.jpg", number=2)
    with Image.open(out) as im:
        assert im.size == (1920, 1080)


# ---- 途中の欠け（2026-12-20 図①の事故）----

def _g_spec(values):
    dates = [f"2026-11-{d:02d}" for d in range(2, 2 + len(values))]
    return {"type": "G", "title": "t", "dates": dates, "normalize": True,
            "series": [{"label": "A", "values": values}, {"label": "B", "values": [100 + i for i in range(len(values))]}]}


def test_g_rejects_long_gap(tmp_path):
    import pytest
    v = [100, 101, None, None, None, 99, 98]
    with pytest.raises(ValueError, match="欠けている"):
        charts.render(_g_spec(v), tmp_path / "g.jpg", number=1)


def test_g_allows_short_gap_and_edges(tmp_path):
    # 日米の休場日のずれ（1〜2日）と、始まり・終わりの欠けは通す
    v = [None, 100, None, None, 99, 98, None]
    charts.render(_g_spec(v), tmp_path / "g.jpg", number=1)


def test_allow_gaps_with_reason(tmp_path):
    spec = _g_spec([100, None, None, None, 99])
    spec["allow_gaps"] = "売買停止"
    charts.render(spec, tmp_path / "g.jpg", number=1)


def test_a_rejects_long_gap(tmp_path):
    import pytest
    dates = [f"2026-11-{d:02d}" for d in range(2, 10)]
    spec = {"type": "A", "title": "t", "dates": dates, "close": [1, 2, None, None, None, None, 3, 4]}
    with pytest.raises(ValueError, match="取り直す"):
        charts.render(spec, tmp_path / "a.jpg", number=1)


def test_figs_cli_reports_gap(tmp_path, capsys):
    import json as _json
    from note_pipeline import figs
    p = tmp_path / "s.json"
    p.write_text(_json.dumps([_g_spec([100, None, None, None, 99])]), encoding="utf-8")
    assert figs.main(["--spec", str(p), "--out", str(tmp_path / "o")]) == 1
    assert "描けません" in capsys.readouterr().err
