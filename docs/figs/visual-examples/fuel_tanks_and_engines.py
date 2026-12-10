"""型V の手本：2026-12-10 の日本航空の記事の図①（ユーザーが「めちゃくちゃ良い」と採用した案A）。

上段＝燃料を立体のタンクの液面で、下段＝エンジン候補2つの断面で見せる。文字は数字・名前・部品名だけ。
説明（なぜ燃費が良くなるか）は記事の本文が受け持つ。

  .venv/bin/python docs/figs/visual-examples/fuel_tanks_and_engines.py /tmp/out.png
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from note_pipeline import visual as v  # noqa: E402

TITLE = "新機材は旧型機比で燃料15〜25%減"
SUB = "旧型機を100としたときの燃料の目安と、A321neoのエンジン候補（概念図）"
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
    out.append(f'<g transform="translate({ox},{cy}) scale({s})">{v.turbofan(uid, geared)}</g>')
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
