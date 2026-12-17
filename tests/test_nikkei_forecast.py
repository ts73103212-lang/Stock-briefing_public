"""nikkei_forecast.py: 指示書の確認・メモ欄・読み取り・採点・描画・CLI（設計書 §6〜§9）。"""
import json
import re
import struct
import unicodedata

import pytest

import nikkei_forecast as nf

PREV = 58000.0


def _spec(**kw):
    s = {
        "date": "2026-12-17", "prev_close": PREV, "cme": 58300,
        "points": [
            {"time": "09:00", "price": 58300, "label": "寄り", "reason": "CME先物にさや寄せ"},
            {"time": "10:00", "price": 58600, "label": "前場高値", "reason": "半導体に買い"},
            {"time": "11:30", "price": 58450, "label": "前引け", "reason": "利益確定"},
            {"time": "12:30", "price": 58500, "label": "後場寄り", "reason": "日銀待ち"},
            {"time": "13:15", "price": 58900, "label": "後場高値", "reason": "日銀の現状維持で安心の買い"},
            {"time": "15:30", "price": 58800, "label": "大引け", "reason": "高値圏で引け"},
        ],
    }
    s.update(kw)
    return s


ALT = {"trigger": "日銀が利上げ", "points": [
    {"time": "12:30", "price": 58200, "reason": "利上げで円高"},
    {"time": "13:15", "price": 57700, "reason": "銀行以外が売られる"},
    {"time": "15:30", "price": 57900, "reason": "下げ渋り"}]}


def _bars_from_line(spec, shift=0.0, drop=()):
    """予想の折れ線どおりに動く5分足（shift は割合で上下にずらす）。"""
    pts = [(nf.to_min(p["time"]), p["price"]) for p in spec["points"]]
    out = []
    for start in nf.session_starts():
        if start in drop:
            continue
        a, b = nf.line_at(pts, start), nf.line_at(pts, start + 5)
        a, b = a * (1 + shift), b * (1 + shift)
        out.append({"t": nf.to_hhmm(start), "o": a, "h": max(a, b) + 1, "l": min(a, b) - 1, "c": b})
    return out


# ---- 指示書の確認 ----

def test_valid_spec_passes():
    nf.validate(_spec())
    nf.validate(_spec(alt=ALT))


@pytest.mark.parametrize("mutate,msg", [
    (lambda s: s["points"].pop(0), "09:00"),
    (lambda s: s["points"].pop(), "15:30"),
    (lambda s: s["points"].pop(2), "11:30"),
    (lambda s: s["points"].insert(3, {"time": "12:00", "price": 58400, "label": "昼", "reason": "x"}), "取引時間"),
    (lambda s: s["points"][1].update(time="08:30"), "取引時間"),
    (lambda s: s["points"][1].update(time="09:00"), "順"),
    (lambda s: s["points"][1].update(price=5860), "15%"),
    (lambda s: s["points"][1].update(reason=""), "reason"),
    (lambda s: s["points"][1].update(label=""), "label"),
    (lambda s: s.update(prev_close=None), "prev_close"),
])
def test_invalid_spec_raises_with_reason(mutate, msg):
    s = _spec()
    mutate(s)
    with pytest.raises(nf.SpecError, match=msg):
        nf.validate(s)


def test_too_many_peaks_in_a_session():
    s = _spec()
    for t in ("09:30", "10:30", "11:00"):
        s["points"].insert(-4, {"time": t, "price": 58500, "label": "山", "reason": "x"})
    s["points"].sort(key=lambda p: p["time"])
    with pytest.raises(nf.SpecError, match="前場"):
        nf.validate(s)


def test_alt_is_checked_too():
    bad = json.loads(json.dumps(ALT))
    bad["points"][1]["price"] = 99999
    with pytest.raises(nf.SpecError, match="alt"):
        nf.validate(_spec(alt=bad))


# ---- メモ欄 ----

def test_memo_lines_fixed_form():
    m = nf.memo_lines(_spec(alt=ALT))
    assert "帯 ±0.25%" in m["header"]
    assert m["points"][0] == "① 09:00 寄り 58,300：CME先物にさや寄せ"
    assert m["points"][4] == "⑤ 13:15 後場高値 58,900：日銀の現状維持で安心の買い"
    assert m["alt_header"] == "外れたとき（日銀が利上げ）"
    assert m["alt"][1] == "外れたとき 13:15 57,700：銀行以外が売られる"
    assert m["data"] == ("予想データ 2026/12/17 帯±0.25% 09:00=58300 10:00=58600 11:30=58450 12:30=58500 "
                         "13:15=58900 15:30=58800 外れ 12:30=58200 13:15=57700 15:30=57900")


# ---- 読み取り ----

def _memo_text(spec):
    m = nf.memo_lines(spec)
    return "\n".join([m["header"], *m["points"], m.get("alt_header", ""), *m.get("alt", []), m["data"]])


def test_parse_prefers_data_line():
    p = nf.parse_memo("前置き\n" + _memo_text(_spec(alt=ALT)) + "\n後ろ")
    assert p["date"] == "2026-12-17" and p["band_pct"] == 0.25
    assert p["points"][0] == ("09:00", 58300.0) and p["points"][-1] == ("15:30", 58800.0)
    assert p["alt"] == [("12:30", 58200.0), ("13:15", 57700.0), ("15:30", 57900.0)]


def test_parse_wrapped_and_fullwidth_data_line():
    d = nf.memo_lines(_spec())["data"]
    k = d.rfind(" ", 0, 60)  # Gmail の折り返しは空白の所で切れる
    wrapped = d[:k] + "\n" + d[k + 1:]
    full = unicodedata.normalize("NFKC", wrapped).translate(str.maketrans("0123456789=:", "０１２３４５６７８９＝："))
    p = nf.parse_memo(full)
    assert p["points"][4] == ("13:15", 58900.0) and p["date"] == "2026-12-17"


def test_parse_falls_back_to_memo_text_plain_text_form():
    m = nf.memo_lines(_spec(alt=ALT))
    body = "\r\n".join(["  " + m["header"], *("  *" + l + " " for l in m["points"]),
                        m["alt_header"], *m["alt"]])
    p = nf.parse_memo(body)
    assert p["date"] is None and p["band_pct"] == 0.25
    assert [t for t, _ in p["points"]] == ["09:00", "10:00", "11:30", "12:30", "13:15", "15:30"]
    assert p["points"][1] == ("10:00", 58600.0)
    assert p["alt"][1] == ("13:15", 57700.0)
    # 丸数字が NFKC で数字に崩れていても読める
    p2 = nf.parse_memo(unicodedata.normalize("NFKC", body))
    assert p2["points"] == p["points"]


def test_parse_unreadable_returns_none():
    assert nf.parse_memo("今日はメモがありません") is None
    assert nf.parse_memo("① 09:00 寄り 58,300：x") is None  # 必須の点が足りない


# ---- 採点 ----

def _fc(spec):
    return nf.parse_memo(_memo_text(spec))


def test_perfect_day_scores_full():
    s = _spec()
    sc = nf.score(_fc(s), _bars_from_line(s))
    assert sc["in_band_pct"] == 100 and sc["shape"] == {"day": True, "am": True, "pm": True}
    assert sc["max_miss"] is None and not sc["big_miss"] and not sc["gaps"]
    assert sc["n"] == 66


def test_big_miss_day():
    s = _spec()
    sc = nf.score(_fc(s), _bars_from_line(s, shift=0.03))
    assert sc["in_band_pct"] == 0
    assert sc["max_miss"]["pct"] == pytest.approx(2.74, abs=0.05) and sc["big_miss"]
    sc = nf.score(_fc(s), _bars_from_line(s, shift=-0.05))
    assert sc["max_miss"]["pct"] < -4.5 and sc["big_miss"]


def test_gaps_and_lunch_bars():
    s = _spec()
    bars = _bars_from_line(s, drop={60, 65, 70})
    bars.append({"t": "11:35", "o": 1, "h": 1, "l": 1, "c": 1})  # Yahoo が昼休みに出す足は使わない
    sc = nf.score(_fc(s), bars)
    assert sc["gaps"] and sc["n"] == 63 and sc["in_band_pct"] == 100


def test_shape_rules():
    s = _spec()
    fc = _fc(s)
    # 後場を逆の形（安値が先）に
    bars = _bars_from_line(s)
    for b in bars:
        m = nf.to_min(b["t"])
        if m >= 210:
            v = 58700 + (m - 210) * 15 if m < 240 else 59000 - (m - 240) * 8  # 高値が先、安値が後
            b.update(o=v, h=v + 1, l=v - 1, c=v)
    sc = nf.score(fc, bars)
    assert sc["shape"]["pm"] is False and sc["shape"]["am"] is True
    # 1日の方向: 下げの日
    sc = nf.score(fc, [dict(b, o=58300 - i * 10, h=58301 - i * 10, l=58299 - i * 10, c=58300 - i * 10)
                       for i, b in enumerate(_bars_from_line(s))])
    assert sc["shape"]["day"] is False


def test_score_line_and_history():
    s = _spec()
    sc = nf.score(_fc(s), _bars_from_line(s, shift=0.03))
    line = nf.score_line("2026-12-17", sc)
    assert line.startswith("採点 2026/12/17 帯内0%・形")
    assert re.search(r"最大外れ \+2\.[78]%（\d\d:\d\d）", line)
    p = nf.parse_score_line(line)
    assert p["date"] == "2026-12-17" and p["in_band_pct"] == 0
    lines = ["採点 2026/12/1%d 帯内%d%%・形%d/3（…）" % (i, 10 * i, i % 4) for i in range(1, 5)]
    assert nf.history(lines) == "直近4日: 帯内 平均25%・形 6/12"
    assert nf.history(lines * 3) == "直近4日: 帯内 平均25%・形 6/12"  # 同じ日は1回だけ数える
    assert nf.history([]) is None


# ---- 描画 ----

def _png_size(path):
    with open(path, "rb") as f:
        head = f.read(24)
    return struct.unpack(">II", head[16:24])


def test_y_range_contains_everything():
    lo, hi = nf.y_range([[100.0, 101.0], [96.0]], prev=100.0)
    assert lo < 96.0 and hi > 101.0


def test_min_band_visual_width():
    hw = nf.band_half(price=58000, y_span=4000)
    assert hw * 2 >= 4000 * nf.STYLE["min_band_frac"] - 1e-9
    assert nf.band_half(price=58000, y_span=100) == pytest.approx(58000 * 0.0025)


def test_render_forecast_and_review(tmp_path):
    s = _spec(alt=ALT)
    f = nf.render_forecast(s, tmp_path / "f.png")
    assert _png_size(f) [0] == 1360 and f.stat().st_size < 250_000
    big = nf.score(_fc(s), _bars_from_line(s, shift=-0.05))
    r = nf.render_review(_fc(s), _bars_from_line(s, shift=-0.05), big, "2026-12-17", tmp_path / "r.png")
    assert _png_size(r)[0] == 1360 and r.stat().st_size < 250_000


# ---- CLI と欄の HTML ----

def _tables_ok(html):
    tables = re.findall(r"<table\b[^>]*>", html)
    assert tables, "表が無い"
    for t in tables:
        assert "table-layout:fixed" in t and "word-break:break-all" in t
    for row in re.findall(r"<tr\b.*?</tr>", html, flags=re.S):
        assert len(re.findall(r"<t[dh]\b", row)) <= 4


def test_cli_forecast(tmp_path):
    spec = tmp_path / "forecast.json"
    spec.write_text(json.dumps(_spec(alt=ALT), ensure_ascii=False), encoding="utf-8")
    out = tmp_path / "nk"
    assert nf.main(["forecast", "--spec", str(spec), "--out", str(out)]) == 0
    html = (out / "forecast_section.html").read_text(encoding="utf-8")
    _tables_ok(html)
    assert "{{chart:nk_forecast}}" in html and "■ 今日の日経 値動き予想" in html
    assert "① 09:00 寄り 58,300：CME先物にさや寄せ" in html and "予想データ 2026/12/17" in html
    assert "<style" not in html and "<svg" not in html
    man = json.loads((out / "manifest.json").read_text())
    assert man["nk_forecast"]["file"] == "nk_forecast.png" and len(man["nk_forecast"]["sha256"]) == 64
    # 書いた HTML から、翌朝そのまま読み取れる
    text = re.sub(r"<[^>]+>", "\n", html)
    assert nf.parse_memo(text)["points"] == _fc(_spec())["points"]


def test_cli_forecast_bad_spec_exit_2(tmp_path):
    s = _spec()
    s["points"].pop()
    spec = tmp_path / "f.json"
    spec.write_text(json.dumps(s), encoding="utf-8")
    assert nf.main(["forecast", "--spec", str(spec), "--out", str(tmp_path / "o")]) == 2


def _intraday(tmp_path, bars, date="2026-12-17", status="OK"):
    p = tmp_path / "nikkei_intraday.json"
    p.write_text(json.dumps({"date": date, "prev_close": PREV, "bars": bars, "status": status}), encoding="utf-8")
    return p


def test_cli_review_flow(tmp_path):
    s = _spec()
    memo = tmp_path / "prev_memo.txt"
    memo.write_text(_memo_text(s), encoding="utf-8")
    out = tmp_path / "nk"
    intr = _intraday(tmp_path, _bars_from_line(s, shift=0.03))
    assert nf.main(["review", "--memo", str(memo), "--intraday", str(intr), "--out", str(out)]) == 0
    sc = json.loads((out / "score.json").read_text(encoding="utf-8"))
    assert sc["big_miss"] and sc["line"].startswith("採点 2026/12/17")
    cm = tmp_path / "comment.txt"
    cm.write_text("CPIが強く朝から買われた。\n帯の上に外れた。", encoding="utf-8")
    hist = tmp_path / "hist.txt"
    hist.write_text("成績データ 2026/12/17=99/0 2026/12/16=40/2\n", encoding="utf-8")  # 同じ日の古い行は使わない
    assert nf.main(["review-html", "--out", str(out), "--comment", str(cm), "--history", str(hist)]) == 0
    html = (out / "review_section.html").read_text(encoding="utf-8")
    _tables_ok(html)
    assert "■ 前日の答え合わせ（12/17）" in html and "{{chart:nk_review}}" in html
    assert "想定外の値動き" in html and "CPIが強く" in html and "直近2日: 帯内 平均20%・形" in html
    assert sc["line"] in html
    assert re.search(r"成績データ 2026/12/17=0/\d 2026/12/16=40/2", html)
    assert "予想データ" not in html  # 答え合わせ欄に予想データ行を置かない（翌朝の読み取りを乱さない）
    assert json.loads((out / "manifest.json").read_text())["nk_review"]["file"] == "nk_review.png"


def test_cli_review_date_mismatch_or_no_data_gives_one_line(tmp_path):
    s = _spec()
    memo = tmp_path / "m.txt"
    memo.write_text(_memo_text(s), encoding="utf-8")
    for intr in (_intraday(tmp_path, _bars_from_line(s), date="2026-12-16"),
                 _intraday(tmp_path, [], status="ERROR"),
                 _intraday(tmp_path, _bars_from_line(s)[:5])):
        out = tmp_path / "o"
        assert nf.main(["review", "--memo", str(memo), "--intraday", str(intr), "--out", str(out)]) == 4
        html = (out / "review_section.html").read_text(encoding="utf-8")
        assert "本日は答え合わせのデータ取得不可" in html and "{{chart" not in html
    assert nf.main(["review", "--memo", str(memo), "--intraday", str(tmp_path / "none.json"),
                    "--out", str(tmp_path / "o2")]) == 4


def test_cli_review_unreadable_memo_exit_3(tmp_path):
    memo = tmp_path / "m.txt"
    memo.write_text("なし", encoding="utf-8")
    intr = _intraday(tmp_path, _bars_from_line(_spec()))
    assert nf.main(["review", "--memo", str(memo), "--intraday", str(intr), "--out", str(tmp_path / "o")]) == 3


def test_cli_review_memo_without_date_uses_memo_date(tmp_path):
    s = _spec()
    m = nf.memo_lines(s)
    memo = tmp_path / "m.txt"
    memo.write_text("\n".join(m["points"]), encoding="utf-8")
    intr = _intraday(tmp_path, _bars_from_line(s))
    args = ["review", "--memo", str(memo), "--intraday", str(intr), "--out", str(tmp_path / "o")]
    assert nf.main(args + ["--memo-date", "2026-12-17"]) == 0
    assert nf.main(args + ["--memo-date", "2026-12-16"]) == 4


def test_history_is_carried_forward_in_one_line():
    rows = nf.parse_history("成績データ 2026/12/16=40/2 2026/12/15=60/3\n採点 2026/12/14 帯内20%・形1/3（…）\n"
                            "成績データ 2026/12/16=99/0")
    assert [r["date"] for r in rows] == ["2026-12-16", "2026-12-15", "2026-12-14"]
    assert rows[0]["in_band_pct"] == 40
    assert nf.history_data_line(rows) == "成績データ 2026/12/16=40/2 2026/12/15=60/3 2026/12/14=20/1"
    many = [{"date": f"2026-11-{d:02d}", "in_band_pct": 50, "shape": 2} for d in range(30, 10, -1)]
    assert nf.history_data_line(many).count("=") == 10
    assert nf.history(many) == "直近10日: 帯内 平均50%・形 20/30"


def test_figures_are_always_drawn_even_if_text_fails(tmp_path, monkeypatch):
    """文字が重なる・描けないときも、線図（帯と値動き）だけは必ず出す（ユーザーの要望 2026-12-17）。"""
    s = _spec(alt=ALT)

    def boom(*a, **k):
        raise RuntimeError("文字の描画に失敗")

    monkeypatch.setattr(nf, "_numbers", boom)
    monkeypatch.setattr(nf, "_title", boom)
    assert _png_size(nf.render_forecast(s, tmp_path / "f.png"))[0] == 1360

    # 保存のとき（文字の描画の段階）に失敗しても、文字を外して線と帯だけで保存する
    from matplotlib.text import Text
    real = Text.draw

    def bad_draw(self, renderer):
        if self.get_text() == "外れたとき":
            raise RuntimeError("draw failed")
        return real(self, renderer)

    monkeypatch.setattr(Text, "draw", bad_draw)
    assert _png_size(nf.render_forecast(s, tmp_path / "f2.png"))[0] == 1360
    bars = _bars_from_line(s, shift=-0.05)
    sc = nf.score(_fc(s), bars)
    assert _png_size(nf.render_review(_fc(s), bars, sc, "2026-12-17", tmp_path / "r.png"))[0] == 1360


def test_long_texts_do_not_fail(tmp_path):
    s = _spec(title_note="とても長い一言" * 12)
    for p in s["points"]:
        p["label"] = "とても長いラベルの例" * 3
    assert _png_size(nf.render_forecast(s, tmp_path / "f.png"))[0] == 1360


def test_cli_stack_merges_two_figures_into_one(tmp_path):
    """添付が10件を超える日は、答え合わせ図と予想図を縦に重ねた1枚にする（Gmail の添付は10件まで）。"""
    s = _spec()
    spec = tmp_path / "f.json"
    spec.write_text(json.dumps(s, ensure_ascii=False), encoding="utf-8")
    memo = tmp_path / "m.txt"
    memo.write_text(_memo_text(s), encoding="utf-8")
    out = tmp_path / "nk"
    assert nf.main(["forecast", "--spec", str(spec), "--out", str(out)]) == 0
    assert nf.main(["review", "--memo", str(memo), "--intraday", str(_intraday(tmp_path, _bars_from_line(s))),
                    "--out", str(out)]) == 0
    assert nf.main(["review-html", "--out", str(out)]) == 0
    assert nf.main(["stack", "--out", str(out)]) == 0
    man = json.loads((out / "manifest.json").read_text())
    assert man["nk_both"]["file"] == "nk_both.png" and _png_size(out / "nk_both.png") == (1360, 1520 + 16)
    rv = (out / "review_section.html").read_text(encoding="utf-8")
    fc = (out / "forecast_section.html").read_text(encoding="utf-8")
    assert "{{chart" not in rv and "上段" in rv
    assert "{{chart:nk_both}}" in fc and "{{chart:nk_forecast}}" not in fc
    assert nf.main(["stack", "--out", str(out)]) == 0  # 2回目は何もしない


def test_cli_stack_without_review_does_nothing(tmp_path):
    spec = tmp_path / "f.json"
    spec.write_text(json.dumps(_spec(), ensure_ascii=False), encoding="utf-8")
    out = tmp_path / "nk"
    nf.main(["forecast", "--spec", str(spec), "--out", str(out)])
    assert nf.main(["stack", "--out", str(out)]) == 0
    assert "{{chart:nk_forecast}}" in (out / "forecast_section.html").read_text(encoding="utf-8")
