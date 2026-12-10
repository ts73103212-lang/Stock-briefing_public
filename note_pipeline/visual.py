"""型V（ビジュアル図解）の道具箱。SVG で描き、ヘッドレス Chromium で 1920×1080 の PNG にする。

2026-12-10 のユーザー指示「図は文字で説明せず、図形や立体で見せる（説明は本文でいくらでもできる）」に合わせた、
記事の主役になる図のための部品と描画・自己チェック。手順と考え方は docs/figs/visual-figure-style.md。

使い方（視覚化担当が書く作図スクリプト）:

    from note_pipeline import visual as v
    body = [v.header("新機材は旧型機比で燃料15〜25%減", "旧型機を100としたときの燃料の目安", 1)]
    body.append(v.card(60, 192, 1800, 830))
    body.append(v.tank(300, 700, 160, 300, "new", level=85))
    body.append(v.source_line("出典：…"))
    report = v.render(v.page("".join(body)), "WORK/figs/visual/a1_f1/r1.png")

    # report["issues"] に文字の重なり・はみ出し・小さすぎる文字が入る。report["body_chars"] は本文の文字数

コマンド（できた HTML を描き直す・調べるだけのとき）:

    .venv/bin/python -m note_pipeline.visual --html fig.html --out fig.png
"""
from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from .style import PALETTE

W, H = 1920, 1080
NAVY, MID, GOLD, GOLDT = PALETTE["navy"], PALETTE["navy2"], PALETTE["gold"], PALETTE["gold_text"]
SOFT, GREY, GRID, BG, FG = PALETTE["soft"], PALETTE["muted"], PALETTE["grid"], PALETTE["bg"], PALETTE["fg"]
UP, DOWN = PALETTE["up"], PALETTE["down"]
AIR = "#4F86C6"      # 空気・水などの流れ（矢印）
HEAT = "#E8862B"     # 熱・燃焼・排気
STEEL = "#7C8694"    # 金属の輪郭

# 文字の大きさの下限（px、1920 幅のキャンバス。スマホでは約 1/5 になる）
MIN_TEXT_PX = 26
# 本文の文字数（見出し・出典・通し番号を除く）の目安。2026-12-10 の手本（案A）が173字。超えたら「説明しすぎ」
BODY_CHARS_SOFT = 150
BODY_CHARS_HARD = 200

_RENDER_JS = Path(__file__).resolve().parent / "templates" / "visual_render.js"


# ---------------------------------------------------------------- 文字・枠
def esc(s: str) -> str:
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def tw(s: str, size: float) -> float:
    """文字列のおおよその幅（px）。半角0.6em・全角1em で見積もる（配置の当たりを付ける用。最後は画像で確かめる）。"""
    return sum(size * (0.6 if ord(c) < 256 else 1.0) for c in str(s))


def T(x, y, s, size, weight=400, fill=FG, anchor="start", role=None, extra=""):
    """文字。y は文字の上下中央。role="frame" は見出し・出典など（本文の文字数に数えない）。"""
    r = f' data-role="{role}"' if role else ""
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{weight}" fill="{fill}" '
            f'text-anchor="{anchor}" dominant-baseline="central"{r} {extra}>{esc(s)}</text>')


def card(x, y, w, h, r=22, fill="#fff"):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{GRID}" stroke-width="2.5"/>'


def pill(x, y, text, size=28, stroke=GOLD, fill=SOFT, color=GOLDT, padx=18, weight=700, anchor="start"):
    """角の丸い札（タグ・強調の数字）。(svg, 幅) を返す。y は札の上下中央。"""
    h = size + 18
    w = tw(text, size) + padx * 2
    x0 = x - w / 2 if anchor == "middle" else x
    return (f'<rect x="{x0:.1f}" y="{y - h / 2:.1f}" width="{w:.1f}" height="{h}" rx="{h / 2}" fill="{fill}" '
            f'stroke="{stroke}" stroke-width="2.5"/>' + T(x0 + w / 2, y + 1, text, size, weight, color, "middle")), w


def header(title, subtitle, number):
    """ほかの図（型A〜I）と同じ見出し：左の帯・タイトル・サブタイトル・右上の通し番号。"""
    num = chr(0x2460 + number - 1) if isinstance(number, int) and 1 <= number <= 20 else str(number)
    return (f'<rect x="0" y="32" width="23" height="141" fill="{NAVY}"/>'
            + T(67, 81, title, 75, 700, NAVY, role="frame")
            + (T(67, 153, subtitle, 36, 400, GREY, role="frame") if subtitle else "")
            + T(1848, 81, num, 62, 700, GOLDT, "middle", role="frame"))


def source_line(text):
    return T(67, 1052, text, 27, 400, GREY, role="frame")


# ---------------------------------------------------------------- 共通の定義（矢じり・斜線・質感）
def defs():
    def mk(mid, color, size=26):
        return (f'<marker id="{mid}" markerUnits="userSpaceOnUse" markerWidth="{size}" markerHeight="{size}" '
                f'refX="{size * 0.77:.1f}" refY="{size / 2}" orient="auto"><path d="M0 1 L{size - 2} {size / 2} L0 {size - 1} Z" fill="{color}"/></marker>')
    return f'''<defs>
  {mk("mkAir", AIR)}{mk("mkHeat", HEAT)}{mk("mkNavy", NAVY, 20)}{mk("mkGold", GOLDT, 20)}{mk("mkGrey", GREY, 20)}{mk("mkUp", UP, 22)}{mk("mkDown", DOWN, 22)}
  <pattern id="hGold" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="{SOFT}"/><rect width="4.5" height="12" fill="{GOLD}" opacity=".55"/></pattern>
  <pattern id="hNavy" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#E4ECF7"/><rect width="5" height="12" fill="{NAVY}"/></pattern>
  <pattern id="hGrey" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#F1F2F4"/><rect width="4" height="12" fill="#A5ADB8"/></pattern>
  <linearGradient id="gGlass" x1="0" x2="1"><stop offset="0" stop-color="#E9EDF2"/><stop offset=".3" stop-color="#FFFFFF"/><stop offset="1" stop-color="#DDE2E9"/></linearGradient>
  <linearGradient id="gNavy" x1="0" x2="1"><stop offset="0" stop-color="#162F4E"/><stop offset=".3" stop-color="{MID}"/><stop offset="1" stop-color="{NAVY}"/></linearGradient>
  <linearGradient id="gGrey" x1="0" x2="1"><stop offset="0" stop-color="#A5ADB8"/><stop offset=".3" stop-color="#D3D8DE"/><stop offset="1" stop-color="#A9B1BC"/></linearGradient>
  <linearGradient id="gGold" x1="0" x2="1"><stop offset="0" stop-color="#B8890F"/><stop offset=".3" stop-color="#F2C94C"/><stop offset="1" stop-color="{GOLD}"/></linearGradient>
  <linearGradient id="gUp" x1="0" x2="1"><stop offset="0" stop-color="#0F7A38"/><stop offset=".3" stop-color="#3CC46F"/><stop offset="1" stop-color="{UP}"/></linearGradient>
  <linearGradient id="gDown" x1="0" x2="1"><stop offset="0" stop-color="#A51D1D"/><stop offset=".3" stop-color="#F05252"/><stop offset="1" stop-color="{DOWN}"/></linearGradient>
  <filter id="blur6" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="blur3" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
</defs>'''


FILL = {"navy": "url(#gNavy)", "grey": "url(#gGrey)", "gold": "url(#gGold)", "up": "url(#gUp)", "down": "url(#gDown)"}
TOP = {"navy": "#6F9AD0", "grey": "#E6E9ED", "gold": "#F8DC85", "up": "#7EDC9F", "down": "#F59C9C"}
SIDE = {"navy": "#142B49", "grey": "#8E97A3", "gold": "#9C7410", "up": "#0D6A31", "down": "#8E1A1A"}


def page(body: str, font_dir: Path | None = None) -> str:
    """1920×1080 の HTML。フォントは型A〜I と同じ Noto Sans JP（静的 400/700）。"""
    from . import fonts
    paths = fonts.ensure_fonts(font_dir)
    reg, bold = paths["regular"].resolve().as_uri(), paths["bold"].resolve().as_uri()
    return f'''<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:"NJP";src:url("{reg}");font-weight:400;}}
@font-face{{font-family:"NJP";src:url("{bold}");font-weight:700;}}
html,body{{margin:0;padding:0;background:{BG}}}
svg{{display:block;font-family:"NJP",sans-serif}}
</style></head><body>
<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<rect width="{W}" height="{H}" fill="{BG}"/>
{defs()}
{body}
</svg></body></html>'''


# ---------------------------------------------------------------- 立体の部品
def tank(cx, yb, w, hf, kind, level=100, lo=None, hi=None, color="navy"):
    """立てた円筒のタンク（量を液面の高さで見せる。高さは値に比例）。

    kind: "full"（満タン、灰色。比べる基準＝100）／"level"（level まで color、残りは金の斜線＝減る分）／
          "range"（lo まで color、lo〜hi は斜線＝幅、hi より上は減る分）。yb は底の楕円の中心、hf は 100 のときの高さ。"""
    ry = max(10, w * 0.11)
    x0, x1 = cx - w / 2, cx + w / 2
    yt = yb - hf
    Y = lambda v: yb - hf * v / 100  # noqa: E731
    p = [f'<rect x="{x0}" y="{yt}" width="{w}" height="{hf}" fill="url(#gGlass)"/>',
         f'<ellipse cx="{cx}" cy="{yb}" rx="{w / 2}" ry="{ry}" fill="url(#gGlass)"/>']
    if kind == "full":
        p += [f'<rect x="{x0}" y="{yt}" width="{w}" height="{hf}" fill="{FILL["grey"]}"/>',
              f'<ellipse cx="{cx}" cy="{yb}" rx="{w / 2}" ry="{ry}" fill="{FILL["grey"]}"/>',
              f'<ellipse cx="{cx}" cy="{yt}" rx="{w / 2}" ry="{ry}" fill="{TOP["grey"]}"/>']
    else:
        top = level if kind == "level" else hi
        ys = Y(top)
        p += [f'<rect x="{x0}" y="{yt}" width="{w}" height="{ys - yt}" fill="url(#hGold)"/>',
              f'<ellipse cx="{cx}" cy="{yt}" rx="{w / 2}" ry="{ry}" fill="{SOFT}" stroke="{GOLD}" stroke-width="3" stroke-dasharray="9 6"/>']
        solid = level if kind == "level" else lo
        yl = Y(solid)
        p += [f'<rect x="{x0}" y="{yl}" width="{w}" height="{yb - yl}" fill="{FILL[color]}"/>',
              f'<ellipse cx="{cx}" cy="{yb}" rx="{w / 2}" ry="{ry}" fill="{FILL[color]}"/>']
        if kind == "level":
            p.append(f'<ellipse cx="{cx}" cy="{yl}" rx="{w / 2}" ry="{ry}" fill="{TOP[color]}"/>')
        else:
            p += [f'<rect x="{x0}" y="{ys}" width="{w}" height="{yl - ys}" fill="url(#hNavy)"/>',
                  f'<ellipse cx="{cx}" cy="{ys}" rx="{w / 2}" ry="{ry}" fill="#D6E2F2"/>',
                  f'<line x1="{x0}" x2="{x1}" y1="{yl}" y2="{yl}" stroke="{NAVY}" stroke-width="2.5"/>']
    p.append(f'<path d="M{x0} {yt} L{x0} {yb} A{w / 2} {ry} 0 0 0 {x1} {yb} L{x1} {yt}" fill="none" stroke="{STEEL}" stroke-width="3"/>')
    if kind == "full":
        p.append(f'<ellipse cx="{cx}" cy="{yt}" rx="{w / 2}" ry="{ry}" fill="none" stroke="{STEEL}" stroke-width="3"/>')
    p.append(f'<rect x="{x0 + w * 0.09}" y="{yt + 10}" width="{w * 0.075}" height="{max(hf - 22, 4)}" rx="{w * 0.037}" fill="#fff" opacity=".38"/>')
    return "".join(p)


def waffle(x, y, solid, hatched=0, tile=34, gap=5, color="navy"):
    """100マス（10×10）。下の段から左→右に塗る（液面のように上が空く）。
    solid マスを color、続く hatched マスを斜線（幅・不確か）、残りを金の破線（減る分・足りない分）にする。"""
    side = SIDE[color]
    base = {"navy": NAVY, "grey": "#A9B1BC", "gold": GOLD, "up": UP, "down": DOWN}[color]
    p = []
    for n in range(100):
        row, col = n // 10, n % 10
        tx, ty = x + col * (tile + gap), y + (9 - row) * (tile + gap)
        if n < solid:
            p += [f'<rect x="{tx}" y="{ty + 3}" width="{tile}" height="{tile}" rx="6" fill="{side}"/>',
                  f'<rect x="{tx}" y="{ty}" width="{tile}" height="{tile - 1}" rx="6" fill="{base}"/>',
                  f'<rect x="{tx + 4}" y="{ty + 3}" width="{tile - 8}" height="6" rx="3" fill="#fff" opacity=".14"/>']
        elif n < solid + hatched:
            p.append(f'<rect x="{tx}" y="{ty}" width="{tile}" height="{tile}" rx="6" fill="url(#hNavy)" stroke="{NAVY}" stroke-width="2.5"/>')
        else:
            p.append(f'<rect x="{tx + 1.2}" y="{ty + 1.2}" width="{tile - 2.4}" height="{tile - 2.4}" rx="6" fill="{SOFT}" '
                     f'stroke="{GOLD}" stroke-width="2.5" stroke-dasharray="6 5"/>')
    return "".join(p)


def iso_bar(x, yb, w, h, color="navy", depth=None):
    """立体の柱（斜め上から見た角柱）。x は前面の左端、yb は前面の底、h は前面の高さ（値に比例させる）。
    奥行きは右上へ depth（既定 w*0.35）。並べるときは x の間隔を w+depth 以上にする。"""
    d = depth if depth is not None else w * 0.35
    dy = d * 0.6
    top = yb - h
    front = FILL[color]
    return (f'<path d="M{x + w} {yb} L{x + w + d} {yb - dy} L{x + w + d} {top - dy} L{x + w} {top} Z" fill="{SIDE[color]}"/>'
            f'<path d="M{x} {top} L{x + d} {top - dy} L{x + w + d} {top - dy} L{x + w} {top} Z" fill="{TOP[color]}"/>'
            f'<rect x="{x}" y="{top}" width="{w}" height="{h}" fill="{front}"/>'
            f'<rect x="{x + w * 0.1}" y="{top + 8}" width="{w * 0.07}" height="{max(h - 16, 2)}" rx="3" fill="#fff" opacity=".3"/>')


def ground_shadow(cx, cy, rx, ry=12, opacity=0.13):
    """物の下の柔らかい影（立体感を出す）。"""
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{NAVY}" opacity="{opacity}" filter="url(#blur6)"/>'


def arrow(x1, y1, x2, y2, color=AIR, width=8, marker="mkAir", curve=None):
    """矢印。curve=(cx1, cy1, cx2, cy2) で曲線にする。marker は defs() の mkAir/mkHeat/mkNavy/mkGold/mkGrey/mkUp/mkDown。"""
    d = f"M{x1} {y1} C{curve[0]} {curve[1]} {curve[2]} {curve[3]} {x2} {y2}" if curve else f"M{x1} {y1} L{x2} {y2}"
    return (f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" '
            f'marker-end="url(#{marker})"/>')


def spin_icon(cx, cy, r=10, color=NAVY, sw=3.4, a0=-60, a1=180, head=8):
    """回転を表す円弧の矢印（時計回り）。"""
    rad = math.radians
    p0 = (cx + r * math.cos(rad(a0)), cy + r * math.sin(rad(a0)))
    p1 = (cx + r * math.cos(rad(a1)), cy + r * math.sin(rad(a1)))
    large = 1 if (a1 - a0) % 360 > 180 else 0
    t, n = rad(a1 + 90), rad(a1)
    tip = (p1[0] + head * 1.1 * math.cos(t), p1[1] + head * 1.1 * math.sin(t))
    b1 = (p1[0] + head * 0.8 * math.cos(n), p1[1] + head * 0.8 * math.sin(n))
    b2 = (p1[0] - head * 0.8 * math.cos(n), p1[1] - head * 0.8 * math.sin(n))
    return (f'<path d="M{p0[0]:.1f} {p0[1]:.1f} A{r} {r} 0 {large} 1 {p1[0]:.1f} {p1[1]:.1f}" fill="none" stroke="{color}" '
            f'stroke-width="{sw}" stroke-linecap="round"/>'
            f'<path d="M{tip[0]:.1f} {tip[1]:.1f} L{b1[0]:.1f} {b1[1]:.1f} L{b2[0]:.1f} {b2[1]:.1f} Z" fill="{color}"/>')


def gear(cx, cy, ro=17, ri=13, n=8, hole=5.5, fill="#fff"):
    """歯車の記号。"""
    pts = []
    for i in range(n):
        a, w = 2 * math.pi * i / n, math.pi / n * 0.55
        for ang, r in ((a - w, ri), (a - w * 0.6, ro), (a + w * 0.6, ro), (a + w, ri)):
            pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + " Z"
    d += f" M{cx + hole} {cy} A{hole} {hole} 0 1 0 {cx - hole} {cy} A{hole} {hole} 0 1 0 {cx + hole} {cy} Z"
    return f'<path d="{d}" fill="{fill}" fill-rule="evenodd"/>'


def leader(px, py, tx, ty, text, size=30, anchor="middle", color=NAVY):
    """部品の名前と引き出し線（文字の下端から点 (px, py) まで）。"""
    return (T(tx, ty, text, size, 700, color, anchor)
            + f'<path d="M{px:.1f} {ty + size * 0.65:.1f} L{px:.1f} {py:.1f}" stroke="{color}" stroke-width="2.5"/>'
            + f'<circle cx="{px:.1f}" cy="{py:.1f}" r="5.5" fill="#fff" stroke="{color}" stroke-width="3"/>')


def _half(s):
    """上半分の輪郭 (x, 半径 r) を SVG の (x, -r) に直す（M L C Q Z のみ）。"""
    out, k = [], 0
    for t in re.findall(r"[MLCQZ]|-?\d+\.?\d*", s):
        if t.isalpha():
            out.append(t)
            k = 0
        else:
            v = float(t)
            out.append(f"{-v if k % 2 else v:g}")
            k += 1
    return " ".join(out)


def _interp(pts, x):
    for (x0, r0), (x1, r1) in zip(pts, pts[1:]):
        if x0 <= x <= x1:
            return r0 + (r1 - r0) * (x - x0) / (x1 - x0) if x1 != x0 else r0
    return pts[-1][1]


def turbofan(uid, geared=False):
    """ジェットエンジン（ターボファン）の断面。左→右に空気が流れる。局所座標で中心線 y=0、x は -52〜876、
    上下 ±114。`<g transform="translate(X,Y) scale(s)">` で置く。geared=True で減速ギア（金の箱）を描く。
    部品の位置（局所座標）: ファン x≈128 r≈62／減速ギア x≈173 r≈24／圧縮機 x 178〜330／燃焼室 x 356〜448／タービン x 468〜630。"""
    case = [(170, 40), (345, 31), (352, 36), (450, 39), (460, 36), (650, 39), (730, 29)]
    hub = [(170, 14), (345, 25), (352, 18), (450, 17), (460, 15), (650, 11), (730, 6)]
    H_ = _half
    half = [f'<path d="{H_("M 104 92 L 250 92 C 450 90 620 68 768 50 L 768 0 L 104 0 Z")}" fill="url(#{uid}duct)"/>']
    core = "M 38 0 C 56 5 86 17 108 32 L 150 41 C 220 49 320 53 420 50 C 520 48 640 44 730 32 C 750 29 770 17 792 0 Z"
    half.append(f'<path d="{H_(core)}" fill="url(#{uid}core)" stroke="{NAVY}" stroke-width="3" stroke-linejoin="round"/>')
    half.append(f'<g clip-path="url(#{uid}clip)">')
    up = " L".join(f"{x} {-r}" for x, r in case)
    dn = " L".join(f"{x} {-r}" for x, r in reversed(hub))
    half.append(f'<path d="M{up} L{dn} Z" fill="#fff" opacity=".92"/>')
    for i in range(8):
        x = 178 + i * 21
        h, c = _interp(hub, x), _interp(case, x)
        half.append(f'<path d="{H_(f"M {x} {h} L {x + 7} {h} L {x + 5.5} {c - 1} L {x + 1.5} {c - 1} Z")}" fill="{NAVY}"/>')
        half.append(f'<path d="{H_(f"M {x + 12} {h + 3} L {x + 14.5} {h + 3} L {x + 14.5} {c} L {x + 12} {c} Z")}" fill="#8D99AA"/>')
    half.append(f'<path d="{H_("M 356 18 L 448 17 L 448 39 L 356 36 Z")}" fill="url(#{uid}fire)"/>')
    for x in (468, 490, 526, 550, 574, 598, 622):
        h, c = _interp(hub, x), _interp(case, x)
        half.append(f'<path d="{H_(f"M {x} {h} L {x + 7} {h} L {x + 6} {c - 1} L {x + 1} {c - 1} Z")}" fill="{NAVY}"/>')
        half.append(f'<path d="{H_(f"M {x + 11} {h + 3} L {x + 13.5} {h + 3} L {x + 13.5} {c} L {x + 11} {c} Z")}" fill="#8D99AA"/>')
    half.append('</g>')
    half.append(f'<path d="{H_("M 100 0 L 100 32 C 106 39 144 42 150 40 L 150 0 Z")}" fill="{NAVY}"/>')
    half.append(f'<path d="{H_("M 38 0 C 56 5 86 17 108 32 L 108 0 Z")}" fill="url(#{uid}spin)" stroke="{NAVY}" stroke-width="3" stroke-linejoin="round"/>')
    half.append(f'<path d="{H_("M 118 35 L 132 35 L 154 88 L 139 90 Z")}" fill="#9DB8DD" opacity=".75"/>')
    half.append(f'<path d="{H_("M 108 34 L 123 34 L 142 88 L 127 90 Z")}" fill="url(#{uid}blade)" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>')
    nac = "M 34 98 C 50 114 110 114 250 111 C 450 108 620 84 768 60 L 768 48 C 620 68 450 90 250 92 L 62 90 C 46 90 36 93 34 98 Z"
    half.append(f'<path d="{H_(nac)}" fill="url(#{uid}nac)" stroke="{NAVY}" stroke-width="3.5" stroke-linejoin="round"/>')
    s = f'''<defs>
  <linearGradient id="{uid}duct" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#EAF2FB"/><stop offset="1" stop-color="#C9DCF2"/></linearGradient>
  <linearGradient id="{uid}core" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#C3CEDD"/><stop offset="1" stop-color="#E6ECF4"/></linearGradient>
  <linearGradient id="{uid}nac" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#C8D1DD"/><stop offset=".55" stop-color="#F6F8FB"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient>
  <linearGradient id="{uid}blade" x1="0" x2="1"><stop offset="0" stop-color="{NAVY}"/><stop offset="1" stop-color="{MID}"/></linearGradient>
  <linearGradient id="{uid}fire" x1="0" x2="1"><stop offset="0" stop-color="#F7D77A"/><stop offset=".55" stop-color="#F59E2B"/><stop offset="1" stop-color="#E8702A"/></linearGradient>
  <radialGradient id="{uid}spin" cx=".3" cy=".75" r=".9"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#B9C6D8"/></radialGradient>
  <clipPath id="{uid}clip"><path d="{H_(core)}"/></clipPath>
  <g id="{uid}half">{"".join(half)}</g>
</defs>
{ground_shadow(420, 136, 400, 11)}
<use href="#{uid}half"/><use href="#{uid}half" transform="scale(1,-1)"/>
<ellipse cx="402" cy="0" rx="52" ry="26" fill="#F59E2B" opacity=".35" filter="url(#blur6)"/>'''
    if geared:
        s += (f'<rect x="196" y="-4.5" width="456" height="9" rx="3" fill="{MID}" stroke="#fff" stroke-width="1.4"/>'
              f'<rect x="146" y="-26" width="54" height="52" rx="10" fill="{GOLD}" stroke="{GOLDT}" stroke-width="3"/>' + gear(173, 0))
    else:
        s += f'<rect x="120" y="-4.5" width="532" height="9" rx="3" fill="{MID}" stroke="#fff" stroke-width="1.4"/>'
    for r in (-70, -26, 26, 70):
        s += arrow(-52, r, 22, r, AIR, 7)
    for sg in (-1, 1):
        s += arrow(214, sg * 68, 716, sg * 41, AIR, 8, curve=(400, sg * 66, 560, sg * 56))
        s += arrow(790, sg * 40, 876, sg * 40, AIR, 8)
    s += arrow(806, 0, 874, 0, HEAT, 8, "mkHeat")
    return s


# ---------------------------------------------------------------- 描画と自己チェック
def _node() -> str | None:
    return shutil.which("node")


def available() -> bool:
    """この環境で描けるか（node と Playwright の Chromium があるか）。"""
    node = _node()
    if not node:
        return False
    r = subprocess.run([node, "-e", "require('playwright')"], capture_output=True, text=True)
    return r.returncode == 0


def render(html: str | Path, out_png: str | Path, timeout: int = 120) -> dict:
    """HTML（文字列か .html のパス）を 1920×1080 の PNG にし、文字の自己チェックの結果を返す。

    返り値: {"png", "html", "issues": [...], "body_chars", "texts": [...]}。issues の種類:
      overlap（文字どうしの重なり）／outside（画面の外にはみ出す）／small（MIN_TEXT_PX 未満）／
      too_wordy（本文の文字数が BODY_CHARS_HARD 超え）。BODY_CHARS_SOFT 超えは warnings に入る。"""
    out_png = Path(out_png)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(html, Path) or (isinstance(html, str) and html.endswith(".html") and Path(html).is_file()):
        html_path = Path(html).resolve()
    else:
        html_path = out_png.with_suffix(".html").resolve()
        html_path.write_text(str(html), encoding="utf-8")
    node = _node()
    if not node:
        raise RuntimeError("node がありません（型V は描けない。fallback を使う）")
    r = subprocess.run([node, str(_RENDER_JS), str(html_path), str(out_png.resolve()), str(MIN_TEXT_PX)],
                       capture_output=True, text=True, timeout=timeout)
    if r.returncode != 0:
        raise RuntimeError(f"型V の描画に失敗: {r.stderr.strip()[-800:]}")
    rep = json.loads(r.stdout.strip().splitlines()[-1])
    rep["png"], rep["html"] = str(out_png), str(html_path)
    rep.setdefault("warnings", [])
    if rep["body_chars"] > BODY_CHARS_HARD:
        rep["issues"].append({"kind": "too_wordy", "body_chars": rep["body_chars"],
                              "msg": f"本文の文字が{rep['body_chars']}字（{BODY_CHARS_HARD}字まで）。説明は記事の本文に回す"})
    elif rep["body_chars"] > BODY_CHARS_SOFT:
        rep["warnings"].append(f"本文の文字が{rep['body_chars']}字（目安{BODY_CHARS_SOFT}字まで）。減らせる文字がないか見直す")
    return rep


def summary(rep: dict) -> str:
    lines = [f"{rep['png']}  本文の文字 {rep['body_chars']}字  問題 {len(rep['issues'])}件"]
    for i in rep["issues"]:
        lines.append("  ✗ " + i.get("msg", json.dumps(i, ensure_ascii=False)))
    for w in rep.get("warnings", []):
        lines.append("  △ " + w)
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m note_pipeline.visual", description="型V の HTML を PNG にして文字を調べる")
    ap.add_argument("--html", required=True, type=Path)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--json", action="store_true", help="結果を JSON で出す")
    a = ap.parse_args(argv)
    rep = render(a.html, a.out)
    print(json.dumps(rep, ensure_ascii=False, indent=1) if a.json else summary(rep))
    return 2 if rep["issues"] else 0


if __name__ == "__main__":
    sys.exit(main())
