"""型V の部品の見本帳（note_pipeline/visual.py の部品を1枚に並べる）。数字は見本で、記事のデータではない。

  .venv/bin/python docs/figs/visual-examples/parts_sampler.py /tmp/parts.png
"""
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from note_pipeline import visual as v  # noqa: E402


def fake_part(path: Path) -> Path:
    """Codex の部品の代わり（見本用）：無地の背景に立体の円柱を描いた絵。本番は画像生成の絵が来る。"""
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (1200, 800), (250, 248, 243))
    d = ImageDraw.Draw(im)
    for i in range(500):                         # 左から右へ明るくなる胴
        c = int(60 + 120 * (1 - abs(i - 180) / 320))
        d.line([(350 + i, 230), (350 + i, 590)], fill=(30, 58 + c // 3, 95 + c // 2))
    d.ellipse([350, 540, 850, 640], fill=(30, 58, 95))
    d.ellipse([350, 180, 850, 280], fill=(214, 226, 240), outline=(30, 58, 95), width=6)
    d.rectangle([560, 140, 640, 230], fill=(212, 160, 23))       # 端子（強調する部品）
    d.ellipse([560, 120, 640, 160], fill=(248, 220, 133))
    im.save(path)
    return path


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
    b.append(v.T(90, 650, "Codex の部品を貼る：cutout → image → callout", 30, 700, v.NAVY))
    tmp = Path(tempfile.mkdtemp())
    v.cutout(fake_part(tmp / "part.png"), tmp / "part_cut.png")
    part = v.image(tmp / "part_cut.png", 330, 690, h=300, anchor="middle", shadow=True)
    b.append(part.svg)
    tx, ty = part.at(266, 60)                     # 端子（切り詰めた絵の画素の座標。grid_preview で読む）
    b.append(v.callout(tx, ty, 640, 720, "端子（強調）", color=v.GOLDT))
    bx, by = part.at(500, 300)                    # 胴の右
    b.append(v.callout(bx, by, 640, 880, "電池の胴"))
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
