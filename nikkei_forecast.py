"""
nikkei_forecast.py
------------------
朝ブリーフィングの「今日の日経 値動き予想」と「前日の答え合わせ」を、決まった書式で作る。

  check        指示書（WORK/forecast.json）を確かめる
  forecast     予想図 nk_forecast.png と予想欄の HTML（メモ欄・予想データ行つき）を作る
  review       前日のメモ欄の文と nikkei_intraday.json から採点し、答え合わせ図 nk_review.png を作る
  review-html  採点・解説・直近の成績から答え合わせ欄の HTML を作る
  stack        添付が10件を超える日に、答え合わせ図と予想図を縦に重ねた1枚にする

終了コード: 0=成功 / 2=指示書の誤り（理由を表示） / 3=前日のメモが読めない（答え合わせ欄を省く）
            / 4=5分足が無い・日付が合わない（答え合わせ欄は1行の注記だけ）
            / 5=図そのものが作れない（両方の欄を省く）。文字が重なる・描けないだけなら、線と帯の図は出す

書式（色・帯の幅・余白など）はこのファイルの STYLE 1か所で決める。説明は docs/nikkei-forecast/README.md。
設計書: docs/superpowers/specs/2026-12-17-nikkei-band-forecast-design.md
"""
from __future__ import annotations

import argparse
import hashlib
import html as _html
import json
import re
import sys
import unicodedata
from pathlib import Path

# ---------------------------------------------------------------- 書式（ここだけ直す）
STYLE = {
    "band_pct": 0.25,            # 帯の半幅（%）。帯の幅は 0.5%
    "min_band_frac": 0.012,      # 帯の最小の見た目の太さ（縦軸の範囲に対する割合）
    "pad_frac": 0.12,            # 縦軸の余白（値幅に対する割合）
    "pad_min_pct": 0.3,          # 縦軸の余白の最小（前日終値に対する %）
    "big_miss_pct": 2.0,         # 帯からこれ以上外れたら「想定外の値動き」の札
    "flat_day_pct": 0.1,         # 寄り→大引けがこれ以内なら「横ばい」
    "flat_session_pct": 0.3,     # 前場・後場の値幅がこれ未満なら「横ばい」
    "range_pct": 15.0,           # 指示書の値の確認幅（前日終値に対する ±%）
    "max_peaks": 2,              # 前場・後場それぞれの山や谷の数の上限
    "reason_max": 50,            # reason の字数の上限
    "width_px": 1360,            # 出力の幅（表示 680px の2倍）
    "height_px": 760,
    "font_scale": 1.5,          # 図の中の文字の大きさの倍率（1.0 が最初の見本）
    "lunch_w": 12,               # 図の上での昼休みの幅（分の目盛りで。実際は60分）
    "dpi": 200,
    "c_band": "#2F6FD0",         # 本命の帯・線（青）
    "band_alpha": 0.22,
    "c_alt": "#D0342C",          # 外れたときの帯（赤の斜線）
    "c_actual": "#111111",       # 実際の線（黒）
    "c_out": "#D0342C",          # 帯の外（赤）
    "c_lunch": "#E6E6E6",        # 昼休み（灰）
    "c_prev": "#888888",         # 前日終値の線
    "c_text": "#111111",
    "c_sub": "#5E6470",
}

AM = (0, 150)      # 09:00–11:30（09:00 からの分）
PM = (210, 390)    # 12:30–15:30
REQUIRED = ("09:00", "11:30", "12:30", "15:30")
CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫"
FONT_STACK = "font-family:'Meiryo UI',Meiryo,sans-serif;"
TABLE = ('<table style="width:100%;border-collapse:collapse;table-layout:fixed;word-break:break-all;'
         'font-size:13px;margin:4px 0 6px 0;">')
TD = 'style="border:1px solid #CCCCCC;padding:4px 6px;text-align:center;"'
TH = 'style="border:1px solid #CCCCCC;padding:4px 6px;text-align:center;background:#F2F4F7;font-weight:bold;"'
NO_DATA = "本日は答え合わせのデータ取得不可"


class SpecError(ValueError):
    pass


# ---------------------------------------------------------------- 時刻
def to_min(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return (int(h) - 9) * 60 + int(m)


def to_hhmm(m: int) -> str:
    return f"{9 + m // 60:02d}:{m % 60:02d}"


def in_session(m: int) -> bool:
    return AM[0] <= m <= AM[1] or PM[0] <= m <= PM[1]


def session_starts() -> list[int]:
    """1日の5分足の始まりの時刻（前場30本＋後場36本＝66本）。"""
    return list(range(AM[0], AM[1], 5)) + list(range(PM[0], PM[1], 5))


def line_at(pts: list[tuple[int, float]], m: float) -> float:
    """折れ線 pts（分, 値）の m での値（直線で補う）。"""
    if m <= pts[0][0]:
        return pts[0][1]
    for (m0, v0), (m1, v1) in zip(pts, pts[1:]):
        if m0 <= m <= m1:
            return v0 if m1 == m0 else v0 + (v1 - v0) * (m - m0) / (m1 - m0)
    return pts[-1][1]


def px(m: float) -> float:
    """時刻（09:00 からの分）→ 図の横位置。昼休みだけ lunch_w に縮める。"""
    return m if m <= AM[1] else m - (PM[0] - AM[1]) + STYLE["lunch_w"]


def fs(size: float) -> float:
    return size * STYLE["font_scale"]


def yen(v: float) -> str:
    return f"{v:,.0f}"


# ---------------------------------------------------------------- 指示書の確認
def _check_points(pts, prev, where, required):
    if not isinstance(pts, list) or len(pts) < 2:
        raise SpecError(f"{where}: points が2点未満")
    last = -1
    for i, p in enumerate(pts):
        t = str(p.get("time", ""))
        if not re.fullmatch(r"\d{2}:\d{2}", t):
            raise SpecError(f"{where}: {i + 1}点目の time が HH:MM でない（{t!r}）")
        m = to_min(t)
        if not in_session(m):
            raise SpecError(f"{where}: {t} は取引時間（09:00–11:30, 12:30–15:30）の外")
        if m <= last:
            raise SpecError(f"{where}: {t} が時刻の順になっていない")
        last = m
        try:
            price = float(p["price"])
        except (KeyError, TypeError, ValueError):
            raise SpecError(f"{where}: {t} の price が数値でない") from None
        if abs(price / prev - 1) * 100 > STYLE["range_pct"]:
            raise SpecError(f"{where}: {t} の price {price} が前日終値 {prev} の ±{STYLE['range_pct']:.0f}% の外（桁の誤り？）")
        if not str(p.get("reason", "")).strip():
            raise SpecError(f"{where}: {t} の reason が空")
        if len(str(p["reason"])) > STYLE["reason_max"]:
            raise SpecError(f"{where}: {t} の reason が{STYLE['reason_max']}字を超える")
    times = [p["time"] for p in pts]
    for r in required:
        if r not in times:
            raise SpecError(f"{where}: 必須の点 {r} が無い")


def validate(spec: dict) -> None:
    prev = spec.get("prev_close")
    if not isinstance(prev, (int, float)) or prev <= 0:
        raise SpecError("prev_close（前日終値）が無い・数値でない")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(spec.get("date", ""))):
        raise SpecError("date が YYYY-MM-DD でない")
    pts = spec.get("points")
    _check_points(pts, prev, "points", REQUIRED)
    for p in pts:
        if not str(p.get("label", "")).strip():
            raise SpecError(f"points: {p['time']} の label が空")
    for name, (s, e) in (("前場", AM), ("後場", PM)):
        inner = [p for p in pts if s < to_min(p["time"]) < e]
        if len(inner) > STYLE["max_peaks"]:
            raise SpecError(f"{name}の山や谷が{STYLE['max_peaks']}個を超える（{len(inner)}個）")
    alt = spec.get("alt")
    if alt:
        if not str(alt.get("trigger", "")).strip():
            raise SpecError("alt: trigger（何が起きたら）が空")
        _check_points(alt.get("points"), prev, "alt", ())


# ---------------------------------------------------------------- メモ欄
def memo_lines(spec: dict) -> dict:
    bp = STYLE["band_pct"]
    head = f"メモ（帯 ±{bp:g}%・前日終値 {yen(spec['prev_close'])}"
    if spec.get("cme"):
        head += f"・CME {yen(spec['cme'])}"
    out = {"header": head + "）", "points": []}
    for i, p in enumerate(spec["points"]):
        out["points"].append(f"{CIRCLED[i]} {p['time']} {p['label']} {yen(p['price'])}：{p['reason']}")
    data = f"予想データ {spec['date'].replace('-', '/')} 帯±{bp:g}% " + " ".join(
        f"{p['time']}={float(p['price']):.0f}" for p in spec["points"])
    alt = spec.get("alt")
    if alt:
        out["alt_header"] = f"外れたとき（{alt['trigger']}）"
        out["alt"] = [f"外れたとき {p['time']} {yen(p['price'])}：{p['reason']}" for p in alt["points"]]
        data += " 外れ " + " ".join(f"{p['time']}={float(p['price']):.0f}" for p in alt["points"])
    out["data"] = data
    return out


# ---------------------------------------------------------------- 読み取り
def _norm(text: str) -> str:
    return unicodedata.normalize("NFKC", text).replace("\r", "")


def _valid_main(pts):
    ts = [t for t, _ in pts]
    return all(r in ts for r in REQUIRED) and ts == sorted(ts, key=to_min)


def parse_memo(text: str) -> dict | None:
    """前日のメール本文（またはメモ欄の行）から予想を読む。データ行を優先し、無ければメモ欄の文。"""
    t = _norm(text)
    band = None
    mb = re.search(r"帯\s*±\s*(\d+(?:\.\d+)?)\s*%", t)
    if mb:
        band = float(mb.group(1))
    i = t.find("予想データ")
    if i >= 0:
        lines = t[i:].split("\n")
        chunk = [lines[0]]
        for ln in lines[1:]:
            if re.search(r"\d\s*=\s*\d", ln) or ln.strip().startswith("外れ"):
                chunk.append(ln)
            else:
                break
        s = " ".join(x.strip() for x in chunk)  # 折り返しは空白の所で切れる
        md = re.search(r"予想データ\s*(\d{4})/(\d{1,2})/(\d{1,2})", s)
        mb2 = re.search(r"帯\s*±\s*(\d+(?:\.\d+)?)\s*%", s)
        main_s, _, alt_s = s.partition("外れ")
        tok = r"(\d{1,2}:\d{2})\s*=\s*(\d[\d,]*(?:\.\d+)?)"
        pts = [(f"{int(a.split(':')[0]):02d}:{a.split(':')[1]}", float(b.replace(",", "")))
               for a, b in re.findall(tok, main_s)]
        alt = [(f"{int(a.split(':')[0]):02d}:{a.split(':')[1]}", float(b.replace(",", "")))
               for a, b in re.findall(tok, alt_s)]
        if _valid_main(pts):
            return {"date": f"{md.group(1)}-{int(md.group(2)):02d}-{int(md.group(3)):02d}" if md else None,
                    "band_pct": float(mb2.group(1)) if mb2 else (band or STYLE["band_pct"]),
                    "points": pts, "alt": alt, "source": "data"}
    pts, alt = [], []
    for ln in t.split("\n"):
        s = ln.strip().lstrip("*・-• ").strip()
        ma = re.match(r"外れたとき\s+(\d{1,2}):(\d{2})\s+(\d[\d,]*(?:\.\d+)?)\s*:", s)
        if ma:
            alt.append((f"{int(ma.group(1)):02d}:{ma.group(2)}", float(ma.group(3).replace(",", ""))))
            continue
        mp = re.match(r"(?:\(?\d{1,2}\)?\s+)?(\d{1,2}):(\d{2})\s+(\S+)\s+(\d[\d,]*(?:\.\d+)?)\s*:", s)
        if mp:
            pts.append((f"{int(mp.group(1)):02d}:{mp.group(2)}", float(mp.group(4).replace(",", ""))))
    if not _valid_main(pts):
        return None
    return {"date": None, "band_pct": band or STYLE["band_pct"], "points": pts, "alt": alt, "source": "memo"}


# ---------------------------------------------------------------- 採点
def _session_trend(series):
    """[(分, 高値, 安値)] → '安→高' / '高→安' / '横ばい'。"""
    hi = max(series, key=lambda x: x[1])
    lo = min(series, key=lambda x: x[2])
    if (hi[1] - lo[2]) / lo[2] * 100 < STYLE["flat_session_pct"]:
        return "横ばい"
    return "安→高" if lo[0] < hi[0] else ("高→安" if hi[0] < lo[0] else "横ばい")


def _day_dir(a, b):
    ch = (b - a) / a * 100
    return 0 if abs(ch) <= STYLE["flat_day_pct"] else (1 if ch > 0 else -1)


def _bars_in_session(bars):
    out = []
    for b in bars:
        try:
            m = to_min(b["t"])
            row = (m, float(b["o"]), float(b["h"]), float(b["l"]), float(b["c"]))
        except (KeyError, TypeError, ValueError):
            continue
        if AM[0] <= m < AM[1] or PM[0] <= m < PM[1]:
            out.append(row)
    return sorted(out)


def score(fc: dict, bars: list[dict]) -> dict:
    pts = [(to_min(t), v) for t, v in fc["points"]]
    bp = fc.get("band_pct", STYLE["band_pct"]) / 100
    rows = _bars_in_session(bars)
    n_in, worst = 0, None
    for m, o, h, l, c in rows:
        center = line_at(pts, m + 5)
        up, dn = center * (1 + bp), center * (1 - bp)
        if dn <= c <= up:
            n_in += 1
            continue
        miss = (c - up) / center * 100 if c > up else (c - dn) / center * 100
        if worst is None or abs(miss) > abs(worst["pct"]):
            worst = {"pct": round(miss, 2), "t": to_hhmm(m + 5)}
    n = len(rows)
    shape = {"day": False, "am": False, "pm": False}
    if rows:
        shape["day"] = _day_dir(pts[0][1], pts[-1][1]) == _day_dir(rows[0][1], rows[-1][4])
        for key, (s, e) in (("am", AM), ("pm", PM)):
            pr = [(m, v, v) for m, v in pts if s <= m <= e]
            ac = [(m, h, l) for m, o, h, l, c in rows if s <= m < e]
            if pr and ac:
                shape[key] = _session_trend(pr) == _session_trend(ac)
    return {
        "n": n, "n_in": n_in, "in_band_pct": round(n_in / n * 100) if n else 0,
        "shape": shape, "max_miss": worst,
        "big_miss": bool(worst and abs(worst["pct"]) >= STYLE["big_miss_pct"]),
        "gaps": n < len(session_starts()),
        "band_pct": fc.get("band_pct", STYLE["band_pct"]),
    }


def _ox(b):
    return "○" if b else "×"


def score_line(date: str, sc: dict) -> str:
    s = sc["shape"]
    k = sum(s.values())
    line = (f"採点 {date.replace('-', '/')} 帯内{sc['in_band_pct']}%・形{k}/3"
            f"（方向{_ox(s['day'])} 前場{_ox(s['am'])} 後場{_ox(s['pm'])}）")
    if sc["max_miss"]:
        line += f" 最大外れ {sc['max_miss']['pct']:+.1f}%（{sc['max_miss']['t']}）"
    if sc["gaps"]:
        line += " データ欠けあり"
    return line


def parse_score_line(line: str) -> dict | None:
    t = _norm(line)
    m = re.search(r"採点\s*(\d{4})/(\d{1,2})/(\d{1,2})\s*帯内\s*(\d+)%\s*・?\s*形\s*(\d)/3", t)
    if not m:
        return None
    return {"date": f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}",
            "in_band_pct": int(m.group(4)), "shape": int(m.group(5))}


def parse_history(text: str) -> list[dict]:
    """「採点 …」の行と「成績データ …」の行から、日ごとの成績を新しい順に返す（同じ日は先に出たもの）。"""
    rows, seen = [], set()
    for ln in _norm(text).split("\n"):
        found = []
        if "成績データ" in ln:
            for y, mo, d, pct, k in re.findall(r"(\d{4})/(\d{1,2})/(\d{1,2})\s*=\s*(\d+)\s*/\s*(\d)", ln):
                found.append({"date": f"{y}-{int(mo):02d}-{int(d):02d}", "in_band_pct": int(pct), "shape": int(k)})
        elif (r := parse_score_line(ln)):
            found.append(r)
        for r in found:
            if r["date"] not in seen:
                seen.add(r["date"])
                rows.append(r)
    return sorted(rows, key=lambda r: r["date"], reverse=True)


def history_data_line(rows: list[dict], n: int = 10) -> str:
    """翌朝に持ち越す成績の行（メールにだけ残す。設計書 §7-3）。"""
    return "成績データ " + " ".join(f"{r['date'].replace('-', '/')}={r['in_band_pct']}/{r['shape']}" for r in rows[:n])


def history(lines: list[str] | list[dict], n: int = 10) -> str | None:
    if lines and isinstance(lines[0], dict):
        rows = lines[:n]
    else:
        rows = parse_history("\n".join(lines))[:n]
    if not rows:
        return None
    k = len(rows)
    avg = round(sum(r["in_band_pct"] for r in rows) / k)
    return f"直近{k}日: 帯内 平均{avg}%・形 {sum(r['shape'] for r in rows)}/{3 * k}"


# ---------------------------------------------------------------- 描画
def y_range(series: list[list[float]], prev: float) -> tuple[float, float]:
    vals = [v for s in series for v in s] + [prev]
    lo, hi = min(vals), max(vals)
    pad = max((hi - lo) * STYLE["pad_frac"], prev * STYLE["pad_min_pct"] / 100)
    return lo - pad, hi + pad


def band_half(price: float, y_span: float, band_pct: float | None = None) -> float:
    bp = (band_pct if band_pct is not None else STYLE["band_pct"]) / 100
    return max(price * bp, y_span * STYLE["min_band_frac"] / 2)


def _setup():
    import matplotlib
    matplotlib.use("Agg")
    try:
        from note_pipeline.fonts import ensure_fonts
        ensure_fonts()
    except Exception as e:  # noqa: BLE001  フォントが無くても図は出す
        print(f"warning: 日本語フォントを用意できない（{e}）", file=sys.stderr)
    import matplotlib.pyplot as plt
    return plt


def _fig(plt):
    w, h, d = STYLE["width_px"], STYLE["height_px"], STYLE["dpi"]
    fig = plt.figure(figsize=(w / d, h / d), dpi=d)
    k = STYLE["font_scale"]
    bottom = 0.06 + 0.04 * k
    top = 0.955 - 0.155 * k
    ax = fig.add_axes([0.09 + 0.025 * k, bottom, 0.86 - 0.06 * k, top - bottom])
    return fig, ax


def _frame(ax, lo, hi, prev):
    from matplotlib.ticker import FuncFormatter
    x0, x1 = px(AM[1]), px(PM[0])
    ax.set_xlim(-6, px(PM[1]) + 6)
    ax.set_ylim(lo, hi)
    ax.axvspan(x0, x1, color=STYLE["c_lunch"], zorder=0, lw=0)
    # 細い昼休みの帯の中には書かず、図の上の縁の外に小さく札を出す（折れ点の番号と重ならない）
    ax.annotate("昼休み", ((x0 + x1) / 2, 1.0), xycoords=("data", "axes fraction"), xytext=(0, 3),
                textcoords="offset points", ha="center", va="bottom", fontsize=fs(5.5), color=STYLE["c_sub"],
                annotation_clip=False)
    ax.axhline(prev, color=STYLE["c_prev"], lw=0.7, ls=(0, (2, 2)), zorder=1)
    # 前日終値の札は図の右の外に置く（折れ点や番号と重ならない）
    ax.annotate(f"前日終値\n{yen(prev)}", (1.0, prev), xycoords=("axes fraction", "data"), xytext=(4, 0),
                textcoords="offset points", fontsize=fs(5.5), color=STYLE["c_sub"], va="center", ha="left",
                annotation_clip=False)
    ticks = [0, 60, 150, 210, 270, 330, 390]  # 11:00 は 11:30 と重なるので出さない
    ax.set_xticks([px(m) for m in ticks], [to_hhmm(m) for m in ticks])
    labels = ax.get_xticklabels()
    labels[2].set_ha("right")   # 11:30 と 12:30 は昼休みの両側に寄せて重ならないようにする
    labels[3].set_ha("left")
    ax.yaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{v:,.0f}"))
    ax.tick_params(labelsize=fs(6.5), length=2, colors=STYLE["c_sub"])
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set_color("#BBBBBB")
    ax.grid(axis="y", color="#EEEEEE", lw=0.6, zorder=0)


def _segments(pts):
    """折れ線を前場・後場に分けて、細かい点の列にする（帯を昼休みに塗らない）。"""
    segs = []
    for s, e in (AM, PM):
        inside = [m for m, _ in pts if s <= m <= e]
        if not inside:
            continue
        a, b = min(inside), max(inside)
        xs = [a + (b - a) * i / 60 for i in range(61)]
        segs.append(([px(x) for x in xs], [line_at(pts, x) for x in xs]))
    return segs


def _draw_band(ax, pts, span, band_pct, color, hatch=False, zorder=2):
    for xs, ys in _segments(pts):
        hw = [band_half(y, span, band_pct) for y in ys]
        lo = [y - w for y, w in zip(ys, hw)]
        up = [y + w for y, w in zip(ys, hw)]
        if hatch:
            ax.fill_between(xs, lo, up, facecolor="none", edgecolor=color, hatch="/////", lw=0.0,
                            alpha=0.7, zorder=zorder)
        else:
            ax.fill_between(xs, lo, up, color=color, alpha=STYLE["band_alpha"], lw=0, zorder=zorder)


def _draw_line(ax, pts, color, ls="-", lw=1.1, zorder=3):
    for xs, ys in _segments(pts):
        ax.plot(xs, ys, color=color, lw=lw, ls=ls, zorder=zorder)
    am = [p for p in pts if p[0] <= AM[1]]
    pm = [p for p in pts if p[0] >= PM[0]]
    if am and pm:  # 昼休みをまたぐ所は細い点線
        ax.plot([px(am[-1][0]), px(pm[0][0])], [am[-1][1], pm[0][1]], color=color, lw=0.6, ls=":", zorder=zorder)


def _numbers(ax, pts, span):
    for i, (m, v) in enumerate(pts):
        prev_v = pts[i - 1][1] if i else v
        next_v = pts[i + 1][1] if i + 1 < len(pts) else v
        up = v >= max(prev_v, next_v) or (v > min(prev_v, next_v) and i == 0)
        dy = span * 0.075 * STYLE["font_scale"] * (1 if up else -1)
        # 前引け（11:30）と後場寄り（12:30）は昼休みを挟んで近いので、番号を左右に離す
        dx = -10 if m == AM[1] else (10 if m == PM[0] else 0)
        m = px(m)
        ax.plot([m], [v], marker="o", ms=3.2, color=STYLE["c_band"], zorder=5)
        ax.annotate(str(i + 1), (m, v), (m + dx, v + dy), ha="center", va="center", fontsize=fs(6.5),
                    fontweight="bold", color="white", zorder=6,
                    bbox=dict(boxstyle="circle,pad=0.22", fc=STYLE["c_band"], ec="none"),
                    arrowprops=dict(arrowstyle="-", color=STYLE["c_band"], lw=0.6))


def _title(fig, title, sub=None):
    fig.text(0.02, 0.955, title, fontsize=fs(9.5), fontweight="bold", color=STYLE["c_text"], va="top")
    if sub:
        fig.text(0.02, 0.955 - 0.07 * STYLE["font_scale"], sub, fontsize=fs(7.2), color=STYLE["c_sub"], va="top")


def _safe(what: str, fn, *a, **k):
    """文字・番号・札などの飾りを描く。失敗しても図そのもの（帯と線）は必ず出すため、警告だけ出して続ける。"""
    try:
        fn(*a, **k)
    except Exception as e:  # noqa: BLE001
        print(f"warning: {what} を描けなかった（{type(e).__name__}: {e}）。線と帯だけで続ける", file=sys.stderr)


def _strip_text(fig) -> None:
    """文字をすべて外す（保存に失敗したときの最後の手段。線と帯は残す）。"""
    for t in list(fig.texts):
        t.remove()
    for ax in fig.axes:
        for t in list(ax.texts):
            t.remove()
        ax.set_xticklabels([])
        ax.set_yticklabels([])


def _save(fig, plt, out: Path) -> Path:
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    try:
        try:
            fig.savefig(out, dpi=STYLE["dpi"], facecolor="white")
        except Exception as e:  # noqa: BLE001  文字の描画で失敗しても、線の図は出す
            print(f"warning: 図の保存に失敗（{type(e).__name__}: {e}）。文字を外して線と帯だけで保存する", file=sys.stderr)
            _strip_text(fig)
            fig.savefig(out, dpi=STYLE["dpi"], facecolor="white")
    finally:
        plt.close(fig)
    try:  # 色数を減らして軽くする（メール1通の重さを抑える）
        from PIL import Image
        im = Image.open(out).convert("RGB").quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        im.save(out, optimize=True)
    except Exception:  # noqa: BLE001
        pass
    return out


def render_forecast(spec: dict, out: Path) -> Path:
    plt = _setup()
    prev = float(spec["prev_close"])
    pts = [(to_min(p["time"]), float(p["price"])) for p in spec["points"]]
    alt = [(to_min(p["time"]), float(p["price"])) for p in (spec.get("alt") or {}).get("points", [])]
    bp = STYLE["band_pct"] / 100
    series = [[v * (1 + bp) for _, v in pts], [v * (1 - bp) for _, v in pts]]
    if alt:
        series += [[v * (1 + bp) for _, v in alt], [v * (1 - bp) for _, v in alt]]
    lo, hi = y_range(series, prev)
    span = hi - lo
    fig, ax = _fig(plt)
    _safe("目盛り・昼休み・前日終値", _frame, ax, lo, hi, prev)
    if alt:
        _draw_band(ax, alt, span, None, STYLE["c_alt"], hatch=True)
        _draw_line(ax, alt, STYLE["c_alt"], ls=(0, (3, 2)), lw=0.9)
        dy = span * 0.07 * (1 if alt[-1][1] >= pts[-1][1] else -1)
        _safe("「外れたとき」の札", ax.text, px(alt[-1][0]) - 4, alt[-1][1] + dy, "外れたとき", fontsize=fs(6),
              color=STYLE["c_alt"], va="center", ha="right", zorder=6,
              bbox=dict(boxstyle="round,pad=0.15", fc="white", ec="none"))
    _draw_band(ax, pts, span, None, STYLE["c_band"])
    _draw_line(ax, pts, STYLE["c_band"])
    _safe("折れ点の番号", _numbers, ax, pts, span)
    d = spec["date"].split("-")
    title = f"今日の日経 値動き予想 {int(d[1])}/{int(d[2])}"
    sub = f"帯 ±{STYLE['band_pct']:g}%（本命＝青）"
    if alt:
        sub += "・赤の斜線＝外れたとき"
    if spec.get("title_note"):
        sub += f"｜{spec['title_note']}"
    _safe("見出し", _title, fig, title, sub)
    return _save(fig, plt, out)


def render_review(fc: dict, bars: list[dict], sc: dict, date: str, out: Path) -> Path:
    plt = _setup()
    import numpy as np
    pts = [(to_min(t), v) for t, v in fc["points"]]
    alt = [(to_min(t), v) for t, v in fc.get("alt") or []]
    bpp = fc.get("band_pct", STYLE["band_pct"])
    bp = bpp / 100
    rows = _bars_in_session(bars)
    series = [[v * (1 + bp) for _, v in pts], [v * (1 - bp) for _, v in pts]]
    if alt:
        series += [[v * (1 + bp) for _, v in alt], [v * (1 - bp) for _, v in alt]]
    series += [[r[2] for r in rows], [r[3] for r in rows]]
    prev = pts[0][1] if not fc.get("prev_close") else fc["prev_close"]
    lo, hi = y_range(series, prev)
    span = hi - lo
    fig, ax = _fig(plt)
    _safe("目盛り・昼休み・前日終値", _frame, ax, lo, hi, prev)
    if alt:
        _draw_band(ax, alt, span, bpp, STYLE["c_alt"], hatch=True)
    _draw_band(ax, pts, span, bpp, STYLE["c_band"])
    _draw_line(ax, pts, STYLE["c_band"], ls=(0, (3, 2)), lw=0.8)
    # 実際の値動き: 始値（足の始まり）と終値（足の終わり）を結ぶ。前場・後場で切る
    for s, e in (AM, PM):
        r = [x for x in rows if s <= x[0] < e]
        if not r:
            continue
        xs = [r[0][0]] + [x[0] + 5 for x in r]
        ys = [r[0][1]] + [x[4] for x in r]
        cx = xs                       # 時刻（判定用）
        xs = [px(x) for x in cx]      # 図の横位置
        ax.plot(xs, ys, color=STYLE["c_actual"], lw=1.0, zorder=7)
        outside = []
        for x, y in zip(cx, ys):
            c = line_at(pts, x)
            outside.append(not (c * (1 - bp) <= y <= c * (1 + bp)))
        ya = np.array(ys, dtype=float)
        ya_out = np.where(np.array(outside), ya, np.nan)
        # 帯の外の区間は赤で重ねる（片側だけ外の線分も赤）
        for i in range(1, len(xs)):
            if outside[i] or outside[i - 1]:
                ax.plot(xs[i - 1:i + 1], ys[i - 1:i + 1], color=STYLE["c_out"], lw=1.3, zorder=8)
        ax.plot(xs, ya_out, ls="none", marker="o", ms=1.2, color=STYLE["c_out"], zorder=8)
    mm = sc.get("max_miss")
    if mm:
        x = to_min(mm["t"])
        c = line_at(pts, x)
        y = c * (1 + bp + mm["pct"] / 100) if mm["pct"] > 0 else c * (1 - bp + mm["pct"] / 100)
        ax.plot([px(x)], [y], marker="o", ms=4, mfc="none", mec=STYLE["c_out"], mew=1.0, zorder=9)
    d = date.split("-")
    s = sc["shape"]

    def labels():
        _title(fig, f"前日の答え合わせ {int(d[1])}/{int(d[2])}",
               f"帯内 {sc['in_band_pct']}%｜形 {sum(s.values())}/3（方向{_ox(s['day'])} 前場{_ox(s['am'])} 後場{_ox(s['pm'])}）"
               + ("｜データ欠けあり" if sc.get("gaps") else ""))
        fig.text(0.98, 0.955, "青＝予想の帯　黒＝実際　赤＝帯の外", fontsize=fs(6.2), color=STYLE["c_sub"],
                 va="top", ha="right")
        if sc.get("big_miss") and mm:
            fig.text(0.98, 0.955 - 0.07 * STYLE["font_scale"],
                     f"想定外の値動き：帯から最大 {mm['pct']:+.1f}%（{mm['t']}）", fontsize=fs(7.2),
                     color="white", fontweight="bold", va="top", ha="right",
                     bbox=dict(boxstyle="round,pad=0.3", fc=STYLE["c_out"], ec="none"))

    _safe("見出し・採点・札", labels)
    return _save(fig, plt, out)


# ---------------------------------------------------------------- HTML
def _esc(s) -> str:
    return _html.escape(str(s), quote=False)


def _table(head: list[str], row: list[str]) -> str:
    assert len(head) <= 4 and len(row) <= 4
    return (TABLE + "<tr>" + "".join(f"<th {TH}>{_esc(h)}</th>" for h in head) + "</tr><tr>"
            + "".join(f"<td {TD}>{_esc(v)}</td>" for v in row) + "</tr></table>")


# 朝ブリーフィングのセクションヘッダーと同じ書式（ルーティンの「出力フォーマット」）
H2 = ('<div style="border-left:4px solid #1e3a5f; padding-left:10px; font-size:16px; font-weight:bold; '
      'margin-top:20px; color:#1e3a5f;">{}</div>\n<hr style="border:none; border-top:1px solid #cccccc; margin:6px 0;">')
LINE = '<div style="margin:0;">{}</div>'
SMALL = '<div style="font-size:11px;color:#888888;margin:4px 0 0 0;">{}</div>'


def forecast_html(spec: dict) -> str:
    m = memo_lines(spec)
    pts = spec["points"]
    head, row = ["前日終値", "寄り（予想）", "大引け（予想）"], [yen(spec["prev_close"]), yen(pts[0]["price"]), yen(pts[-1]["price"])]
    if spec.get("cme"):
        head.insert(1, "CME先物")
        row.insert(1, yen(spec["cme"]))
    parts = [H2.format("■ 今日の日経 値動き予想"), _table(head, row), "{{chart:nk_forecast}}",
             LINE.format(_esc(m["header"]))]
    parts += [LINE.format(_esc(x)) for x in m["points"]]
    if m.get("alt"):
        parts.append(LINE.format(_esc(m["alt_header"])))
        parts += [LINE.format(_esc(x)) for x in m["alt"]]
    parts.append(SMALL.format(_esc(m["data"])))
    return "\n".join(parts) + "\n"


def review_html(sc: dict, date: str, comment: list[str] | None = None, hist: str | None = None,
                hist_data: str | None = None) -> str:
    d = date.split("-")
    s = sc["shape"]
    mm = sc.get("max_miss")
    row = [f"{sc['in_band_pct']}%", f"{sum(s.values())}/3（方向{_ox(s['day'])} 前場{_ox(s['am'])} 後場{_ox(s['pm'])}）",
           f"{mm['pct']:+.1f}%（{mm['t']}）" if mm else "なし（すべて帯の中）"]
    parts = [H2.format(f"■ 前日の答え合わせ（{int(d[1])}/{int(d[2])}）"),
             _table(["帯内", "形", "最大の外れ"], row), "{{chart:nk_review}}"]
    if sc.get("big_miss") and mm:
        parts.append(LINE.format(f'<b style="color:#D0342C;">想定外の値動き：帯から最大 {mm["pct"]:+.1f}%（{mm["t"]}）</b>'))
    parts += [LINE.format(_esc(x)) for x in (comment or []) if x.strip()]
    if hist:
        parts.append(LINE.format(_esc(hist)))
    parts.append(SMALL.format(_esc(sc["line"])))
    if hist_data:
        parts.append(SMALL.format(_esc(hist_data)))
    return "\n".join(parts) + "\n"


def no_data_html() -> str:
    return H2.format("■ 前日の答え合わせ") + "\n" + LINE.format(NO_DATA) + "\n"


# ---------------------------------------------------------------- 出力のまとめ
def _manifest_add(out: Path, key: str, png: Path) -> None:
    mp = out / "manifest.json"
    man = json.loads(mp.read_text(encoding="utf-8")) if mp.exists() else {}
    png = png.resolve()
    man[key] = {"file": png.name, "path": str(png), "sha256": hashlib.sha256(png.read_bytes()).hexdigest(),
                "last_bar": None}
    mp.write_text(json.dumps(man, ensure_ascii=False, indent=1), encoding="utf-8")


def _cmd_check(a) -> int:
    validate(json.loads(Path(a.spec).read_text(encoding="utf-8")))
    print("OK")
    return 0


def _cmd_forecast(a) -> int:
    spec = json.loads(Path(a.spec).read_text(encoding="utf-8"))
    validate(spec)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    png = render_forecast(spec, out / "nk_forecast.png")
    _manifest_add(out, "nk_forecast", png)
    (out / "forecast_section.html").write_text(forecast_html(spec), encoding="utf-8")
    m = memo_lines(spec)
    print("\n".join([m["header"], *m["points"], *m.get("alt", []), m["data"]]))
    print(f"→ {out / 'forecast_section.html'}  {png} ({png.stat().st_size // 1024}KB)")
    return 0


def _cmd_review(a) -> int:
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    fc = parse_memo(Path(a.memo).read_text(encoding="utf-8"))
    if fc is None:
        print("前日のメモ欄が読めない → 答え合わせ欄を省く", file=sys.stderr)
        return 3

    def no_data(why):
        (out / "review_section.html").write_text(no_data_html(), encoding="utf-8")
        print(f"{why} → 答え合わせ欄は「{NO_DATA}」の1行", file=sys.stderr)
        return 4

    fc_date = fc["date"] or a.memo_date
    try:
        intr = json.loads(Path(a.intraday).read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        return no_data(f"5分足が読めない（{e}）")
    if intr.get("status") not in ("OK", "PARTIAL") or not intr.get("bars"):
        return no_data(f"5分足の取得失敗（status={intr.get('status')}）")
    if not fc_date or intr.get("date") != fc_date:
        return no_data(f"日付が合わない（予想 {fc_date} / 5分足 {intr.get('date')}）")
    rows = _bars_in_session(intr["bars"])
    if len(rows) < 20:
        return no_data(f"5分足が少なすぎる（{len(rows)}本）")
    fc["prev_close"] = intr.get("prev_close")
    sc = score(fc, intr["bars"])
    sc["date"] = fc_date
    sc["line"] = score_line(fc_date, sc)
    png = render_review(fc, intr["bars"], sc, fc_date, out / "nk_review.png")
    _manifest_add(out, "nk_review", png)
    (out / "score.json").write_text(json.dumps(sc, ensure_ascii=False, indent=1), encoding="utf-8")
    print(sc["line"])
    print(f"→ {out / 'score.json'}  {png} ({png.stat().st_size // 1024}KB)")
    return 0


def _cmd_review_html(a) -> int:
    out = Path(a.out)
    sc = json.loads((out / "score.json").read_text(encoding="utf-8"))
    comment = Path(a.comment).read_text(encoding="utf-8").splitlines() if a.comment else []
    text = sc["line"]
    if a.history and Path(a.history).exists():
        text += "\n" + Path(a.history).read_text(encoding="utf-8")
    rows = parse_history(text)  # 今日の採点が先に入るので、同じ日の古い行は使わない
    hist, data = history(rows), history_data_line(rows)
    (out / "review_section.html").write_text(review_html(sc, sc["date"], comment, hist, data), encoding="utf-8")
    print(hist)
    print(data)
    return 0


def _cmd_stack(a) -> int:
    """答え合わせ図（上）と予想図（下）を1枚に重ねる。添付が10件を超える日に使う。"""
    out = Path(a.out)
    mp = out / "manifest.json"
    man = json.loads(mp.read_text(encoding="utf-8")) if mp.exists() else {}
    rv, fc = out / "review_section.html", out / "forecast_section.html"
    if "nk_review" not in man or "nk_forecast" not in man or not rv.exists() or not fc.exists() \
            or "{{chart:nk_review}}" not in rv.read_text(encoding="utf-8"):
        print("重ねる2枚がそろっていない（または重ね済み）→ そのまま")
        return 0
    from PIL import Image
    ims = [Image.open(man[k]["path"]).convert("RGB") for k in ("nk_review", "nk_forecast")]
    gap = 16
    both = Image.new("RGB", (max(i.width for i in ims), sum(i.height for i in ims) + gap), "#DDDDDD")
    both.paste(ims[0], (0, 0))
    both.paste(ims[1], (0, ims[0].height + gap))
    png = out / "nk_both.png"
    both.quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(png, optimize=True)
    _manifest_add(out, "nk_both", png)
    note = '<div style="font-size:12px;color:#5E6470;margin:4px 0;">（答え合わせ図は、下の予想欄の画像の上段）</div>'
    rv.write_text(rv.read_text(encoding="utf-8").replace("{{chart:nk_review}}", note), encoding="utf-8")
    cap = '<div style="font-size:12px;color:#5E6470;margin:4px 0;">（上段＝前日の答え合わせ、下段＝今日の予想）</div>'
    fc.write_text(fc.read_text(encoding="utf-8").replace("{{chart:nk_forecast}}", cap + "\n{{chart:nk_both}}"),
                  encoding="utf-8")
    print(f"→ {png}（{png.stat().st_size // 1024}KB）。本文の画像は {{{{chart:nk_both}}}} の1枚")
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    c = sp.add_parser("check")
    c.add_argument("--spec", required=True)
    f = sp.add_parser("forecast")
    f.add_argument("--spec", required=True)
    f.add_argument("--out", required=True)
    r = sp.add_parser("review")
    r.add_argument("--memo", required=True, help="前日のメールのメモ欄（予想データ行を含む）の文")
    r.add_argument("--intraday", default="nikkei_intraday.json")
    r.add_argument("--memo-date", help="メモに日付が無いときの予想の日付（前日のメールの日付 YYYY-MM-DD）")
    r.add_argument("--out", required=True)
    h = sp.add_parser("review-html")
    h.add_argument("--out", required=True)
    h.add_argument("--comment", help="解説3〜5行のテキストファイル")
    h.add_argument("--history", help="前日のメールの「成績データ …」の行（と「採点 …」の行）を書いたファイル")
    st = sp.add_parser("stack", help="添付が10件を超える日に、2枚を縦に重ねた1枚にする")
    st.add_argument("--out", required=True)
    a = ap.parse_args(argv)
    try:
        return {"check": _cmd_check, "forecast": _cmd_forecast, "review": _cmd_review,
                "review-html": _cmd_review_html, "stack": _cmd_stack}[a.cmd](a)
    except SpecError as e:
        print(f"指示書の誤り: {e}", file=sys.stderr)
        return 2
    except Exception as e:  # noqa: BLE001  描画そのものの失敗（ここまで来ることはまず無い）
        print(f"図を作れなかった: {type(e).__name__}: {e}", file=sys.stderr)
        return 5


if __name__ == "__main__":
    raise SystemExit(main())
