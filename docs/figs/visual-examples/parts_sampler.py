"""型V の部品の見本帳（note_pipeline/visual.py の部品を1枚に並べる）。数字は見本で、記事のデータではない。

  .venv/bin/python docs/figs/visual-examples/parts_sampler.py /tmp/parts.png
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from note_pipeline import visual as v  # noqa: E402


def build() -> str:
    b = [v.header("部品の見本帳", "note_pipeline/visual.py の部品（数字は見本）", 1)]
    b.append(v.card(60, 192, 560, 400))
    b.append(v.T(90, 230, "tank", 30, 700, v.NAVY))
    b.append(v.tank(170, 520, 110, 220, "full"))
    b.append(v.tank(330, 520, 110, 220, "level", level=70))
    b.append(v.tank(490, 520, 110, 220, "range", lo=55, hi=70))
    b.append(v.card(640, 192, 560, 400))
    b.append(v.T(670, 230, "iso_bar", 30, 700, v.NAVY))
    for i, (h, c) in enumerate([(120, "grey"), (200, "navy"), (290, "gold"), (160, "up"), (90, "down")]):
        b.append(v.iso_bar(680 + i * 100, 560, 62, h, c))
    b.append(v.card(1220, 192, 640, 400))
    b.append(v.T(1250, 230, "waffle（100マス）", 30, 700, v.NAVY))
    b.append(v.waffle(1300, 262, 72, 8, tile=26, gap=5))
    b.append(v.waffle(1640, 262, 60, 0, tile=17, gap=3, color="up"))
    b.append(v.card(60, 612, 1060, 410))
    b.append(v.T(90, 650, "turbofan（断面）／ arrow ／ leader", 30, 700, v.NAVY))
    b.append(f'<g transform="translate(140,840) scale(0.95)">{v.turbofan("t1", True)}</g>')
    b.append(v.card(1140, 612, 720, 410))
    b.append(v.T(1170, 650, "pill ／ spin_icon ／ gear ／ arrow", 30, 700, v.NAVY))
    b.append(v.pill(1180, 720, "約15%減", 40)[0])
    b.append(v.pill(1460, 720, "ギアなし", 28, stroke=v.NAVY, fill="#fff", color=v.NAVY)[0])
    b.append(v.spin_icon(1200, 820, 16, sw=4, head=10))
    b.append(f'<rect x="1260" y="792" width="56" height="56" rx="10" fill="{v.GOLD}"/>' + v.gear(1288, 820))
    b.append(v.arrow(1360, 820, 1560, 820, v.AIR, 9))
    b.append(v.arrow(1360, 900, 1560, 960, v.HEAT, 9, "mkHeat", curve=(1460, 900, 1460, 960)))
    b.append(v.arrow(1620, 960, 1800, 860, v.UP, 9, "mkUp"))
    b.append(v.source_line("見本：note_pipeline/visual.py"))
    return v.page("".join(b))


if __name__ == "__main__":
    print(v.summary(v.render(build(), sys.argv[1] if len(sys.argv) > 1 else "/tmp/parts.png")))
