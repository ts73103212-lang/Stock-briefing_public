"""型V の手本：2026-12-10 の日本航空の記事の図①（ユーザーが「めちゃくちゃ良い」と採用した案A）。

上段＝燃料を立体のタンクの液面で、下段＝エンジン候補2つの断面で見せる。文字は数字・名前・部品名だけ。
説明（なぜ燃費が良くなるか）は記事の本文が受け持つ。

  .venv/bin/python docs/figs/visual-examples/fuel_tanks_and_engines.py /tmp/out.png
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from note_pipeline import visual as v  # noqa: E402

NAVY, MID, GOLD, GOLDT = v.NAVY, v.MID, v.GOLD, v.GOLDT

TITLE = "新機材は旧型機比で燃料15〜25%減"
SUB = "旧型機を100としたときの燃料の目安と、A321neoのエンジン候補（概念図）"
# ---- この記事のためだけに SVG で手描きしたエンジンの断面（2026-12-11 からは、こうした「物」の絵は
# Codex の画像生成に部品として描かせ、v.image() で貼る。docs/figs/visual-figure-style.md）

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
{v.ground_shadow(420, 136, 400, 11)}
<use href="#{uid}half"/><use href="#{uid}half" transform="scale(1,-1)"/>
<ellipse cx="402" cy="0" rx="52" ry="26" fill="#F59E2B" opacity=".35" filter="url(#blur6)"/>'''
    if geared:
        s += (f'<rect x="196" y="-4.5" width="456" height="9" rx="3" fill="{MID}" stroke="#fff" stroke-width="1.4"/>'
              f'<rect x="146" y="-26" width="54" height="52" rx="10" fill="{GOLD}" stroke="{GOLDT}" stroke-width="3"/>' + v.gear(173, 0))
    else:
        s += f'<rect x="120" y="-4.5" width="532" height="9" rx="3" fill="{MID}" stroke="#fff" stroke-width="1.4"/>'
    for r in (-70, -26, 26, 70):
        s += v.arrow(-52, r, 22, r, v.AIR, 7)
    for sg in (-1, 1):
        s += v.arrow(214, sg * 68, 716, sg * 41, v.AIR, 8, curve=(400, sg * 66, 560, sg * 56))
        s += v.arrow(790, sg * 40, 876, sg * 40, v.AIR, 8)
    s += v.arrow(806, 0, 874, 0, v.HEAT, 8, "mkHeat")
    return s


SRC = "出典：JAL発表（2024年3月・7月）、国土交通省資料（JAL事業適応計画）、Flightglobal（エンジンは概念図）"


def fuel_pair(gx, kind, old_name, new_name, gold, navy_value, bracket_to):
    """旧型機のタンク（100）→ 新機材のタンク。右に「減る分」の金の目盛りと数字。"""
    out = []
    yb, hf, w = 420, 170, 150
    c1, c2 = gx + 135, gx + 385
    yt = yb - hf
    out.append(v.tank(c1, yb, w, hf, "full"))
    out.append(v.T(c1, yb - hf / 2 + 6, "100", 60, 700, v.FG, "middle"))
    out.append(v.tank(c2, yb, w, hf, "level", level=85) if kind == "level" else v.tank(c2, yb, w, hf, "range", lo=75, hi=85))
    ay = yb - hf / 2
    out.append(v.arrow(c1 + w / 2 + 24, ay, c2 - w / 2 - 28, ay, v.GREY, 7, "mkGrey"))
    ybr = yb - hf * bracket_to / 100
    bx = c2 + w / 2 + 40
    ticks = {yt, ybr} | ({yb - hf * 0.85} if kind == "range" else set())
    for yy in ticks:
        out.append(f'<line x1="{c2 + w / 2 + 6}" x2="{bx}" y1="{yy}" y2="{yy}" stroke="{v.GOLDT}" stroke-width="2.5" '
                   f'stroke-dasharray="3 5" stroke-linecap="round"/>')
    out.append(f'<path d="M{bx} {yt} L{bx} {ybr}" stroke="{v.GOLDT}" stroke-width="6" stroke-linecap="round"/>')
    out.append(v.T(bx + 24, (yt + ybr) / 2 + 3, gold, 62, 700, v.GOLDT))
    out.append(v.T(bx + 28, 372, navy_value, 74, 700, v.NAVY))
    out.append(v.T(c1, 482, old_name, 32, 400, v.GREY, "middle"))
    out.append(v.T(c2, 482, new_name, 32, 700, v.NAVY, "middle"))
    return "".join(out)


def engine_block(ox, cy, s, uid, geared, name, tag):
    """エンジン1基：名前と札、断面、部品の名前、回転の違い（ゆっくり／速く、同じ回転）。"""
    X = lambda lx: ox + s * lx  # noqa: E731
    out = [v.T(X(-30), 686, name, 42, 700, v.NAVY)]
    out.append(v.pill(X(-30) + v.tw(name, 42) + 22, 686, tag, 28)[0])
    out.append(f'<g transform="translate({ox},{cy}) scale({s})">{turbofan(uid, geared)}</g>')
    out.append(v.leader(X(128), cy - s * 62, X(128) + 10, 742, "ファン", anchor="end"))
    if geared:
        out.append(v.leader(X(173), cy - s * 24, X(173) - 8, 742, "減速ギア", anchor="start"))
    out.append(v.leader(X(545), cy - s * 33, X(545), 742, "燃焼室・タービン"))

    def chip(lx, text, fast):
        cx, y = X(lx), 992
        w = v.tw(text, 28) + (80 if fast else 70)
        ix = cx - w / 2 + (33 if fast else 27)
        r = [f'<rect x="{cx - w / 2:.1f}" y="{y - 20}" width="{w:.1f}" height="40" rx="20" fill="#fff" stroke="#8B95A3" stroke-width="2.2"/>',
             v.spin_icon(ix, y)]
        if fast:   # 速さの線
            r.append(f'<path d="M{ix - 22} {y - 6} L{ix - 16} {y - 6} M{ix - 24} {y + 1} L{ix - 16} {y + 1} M{ix - 22} {y + 8} '
                     f'L{ix - 16} {y + 8}" stroke="{v.NAVY}" stroke-width="3" stroke-linecap="round"/>')
        r.append(v.T(cx - w / 2 + 50, y + 1, text, 28, 700, v.NAVY))
        return "".join(r)

    if geared:
        out += [chip(148, "ゆっくり", False), chip(545, "速く", True)]
    else:
        out += [chip(148, "同じ回転", False), chip(545, "同じ回転", False)]
        half = v.tw("同じ回転", 28) / 2
        out.append(f'<path d="M{X(148) + half + 34:.1f} 992 L{X(545) - half - 34:.1f} 992" stroke="#8B95A3" stroke-width="3" '
                   f'stroke-dasharray="3 7" stroke-linecap="round"/>')
    return "".join(out)


def build() -> str:
    b = [v.header(TITLE, SUB, 1)]
    b.append(v.card(60, 192, 1800, 366))
    b.append(f'<line x1="960" x2="960" y1="222" y2="500" stroke="{v.GRID}" stroke-width="2.5"/>')
    b.append(fuel_pair(80, "level", "A321ceo", "A321neo", "約15%減", "約85", 85))
    b.append(fuel_pair(962, "range", "従来機", "A350-900", "15〜25%減", "75〜85", 75))
    b.append(v.T(96, 530, "旧型機比の目安。機種どうしの優劣は示さない", 28, 400, v.GREY))
    b.append(v.card(60, 576, 1800, 446))
    b.append(v.T(96, 624, "A321neoのエンジン候補（概念図）", 44, 700, v.NAVY))
    b.append(v.T(1824, 626, "JALがどちらを選ぶかは未確認", 28, 400, v.GREY, "end"))
    b.append(f'<line x1="960" x2="960" y1="660" y2="1000" stroke="{v.GRID}" stroke-width="2.5"/>')
    b.append(engine_block(122, 870, 0.84, "pw", True, "PW1100G-JM", "減速ギアあり"))
    b.append(engine_block(1022, 870, 0.84, "lp", False, "LEAP-1A", "ギアなし"))
    b.append(v.source_line(SRC))
    return v.page("".join(b))


if __name__ == "__main__":
    rep = v.render(build(), sys.argv[1] if len(sys.argv) > 1 else "/tmp/fuel_tanks_and_engines.png")
    print(v.summary(rep))
