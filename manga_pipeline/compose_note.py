"""note 記事冒頭マンガの組版（設計書 2026-11-29 §4.3・§4.4・§7.3）。

1コマ 1920×1080（16:9）を縦に2コマ重ねた画像（1920×2184）を、コマ数の半分だけ出力する。
吹き出し・数字カード・ナレーション枠はプログラムで描く（AI には文字・数字を描かせない）。

CLI: python -m manga_pipeline.compose_note --script script.json --panels DIR --out DIR

script.json:
  {"lead": "まずは6コマで要点をどうぞ🐾",
   "panels": [{"n": 1,
     "bubbles": [{"speaker": "kuro", "text": "1行目\\n2行目", "x": 0.7, "y": 0.04}],
     "cards": [{"label": "営業利益", "value": "+45%", "sub": "前年同期比", "tone": "up", "x": 0.62, "y": 0.45}],
     "narration": {"text": "11月27日・東証", "x": 0.02, "y": 0.03}}, …]}
  - n は 1..N をちょうど1回ずつ（N は 4／6／8）。bubbles 1〜3 個、cards 0〜2 枚、narration は任意。
  - 吹き出しは1つ4行・1行18字まで、1コマ合計100字まで。ナレーション30字まで。絵文字は使えない。
  - 吹き出しの x は話者の横位置（尻尾の先）、y は吹き出しの上端（省略時は前の吹き出しの下に積む）。
    カード・ナレーションの x・y は左上。どれも 0〜1（コマの幅・高さに対する割合）。
  - カードがあるコマは、カードをまとめて囲む白板をプログラムが描く（"board": false で描かない）。
    場面プロンプトではその場所を何もない背景にさせる（AI に白板を描かせると位置がずれる）。
  - 要素どうしが重なる、またはコマからはみ出すと ValueError（画像は1枚も書かない）。
  - セリフは公開リポジトリに置かない（作業は $WORK/manga/ で行う）。

出力: <out>/manga1.jpg … と <out>/manga.json {"lead", "images", "panels"}
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from manga_pipeline.characters import old_name_problems
from manga_pipeline.compose import SPEAKERS, _font, _save_jpeg, wrap_lines

PANEL_W, PANEL_H = 1920, 1080
GAP = 24                       # 縦に重ねた2コマの間（白）
IMAGE_H = PANEL_H * 2 + GAP    # 2184
PANEL_COUNTS = {4, 6, 8}

# 吹き出し（朝マンガの見本の約1.9倍）
FONT_SIZE = 64
LINE_SPACING = 14
PAD_X, PAD_Y = 44, 34
RADIUS = 52
BORDER = 6
TAIL_LEN = 64
TAIL_HALF = 26
MARGIN = 26                    # 要素とコマ端の最小距離
STACK_GAP = 20                 # y 省略時に積む間隔
DEFAULT_Y = 0.04
NARRATION_X, NARRATION_Y = 0.02, 0.03   # 省略時の位置（コマ端から MARGIN 以上離れる）
MAX_LINES, MAX_CHARS = 4, 18          # note のコマは大きいので朝マンガより多く話せる（2026-11-30）
MAX_BUBBLES = 3
MAX_PANEL_CHARS = 100

# 数字カード（図の型 D に合わせる）
MAX_CARDS = 2
CARD_LABEL, CARD_VALUE, CARD_SUB = 40, 100, 36
CARD_PAD = 32
CARD_GAP = 12
CARD_RADIUS = 24
CARD_BORDER = 5
CARD_LIMITS = {"label": 12, "value": 8, "sub": 16}
TONE_COLORS = {"up": "#16A34A", "down": "#DC2626", "navy": "#1E3A5F"}   # note_pipeline.style.TONE と同じ

# カードの白板（AI に描かせた白板とカードがずれるので、カードの後ろにプログラムで描く。2026-11-30）
BOARD_PAD = 28                 # カードと白板の枠の間
BOARD_FRAME = 12
BOARD_RADIUS = 16
BOARD_TRAY = 14                # 下のペン置き
BOARD_FRAME_COLOR = "#8A939E"
BOARD_TRAY_COLOR = "#6B7480"

# ナレーション枠
NARRATION_FONT = 44
NARRATION_MAX = 30
NARRATION_PAD = 20
NARRATION_FILL = "#FBF3DC"

FRAME = 8
NUM_D = 64
NUM_FONT = 40
NUM_INSET = 16
NUM_COLOR = (0x1E, 0x3A, 0x5F)

JPEG_QUALITY = 90
MAX_BYTES = 1024 * 1024
MIN_QUALITY = 60
LEAD_MAX = 40

Box = tuple[int, int, int, int]

# 太字の和文フォントに絵文字は無く、空の四角になる（lead は HTML なので対象外）
_EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F\u200D]")


def _plain(text, what: str) -> None:
    if isinstance(text, str) and _EMOJI.search(text):
        raise ValueError(f"{what} must not contain emoji: {text!r}")


def _num(v, what: str) -> float:
    if not isinstance(v, (int, float)) or isinstance(v, bool) or not 0 <= v <= 1:
        raise ValueError(f"{what} must be 0..1: {v!r}")
    return float(v)


def _validate(script: dict) -> list[dict]:
    if not isinstance(script, dict):
        raise ValueError("script must be an object")
    lead = script.get("lead")
    if not isinstance(lead, str) or not lead.strip() or len(lead) > LEAD_MAX:
        raise ValueError(f"lead must be 1..{LEAD_MAX} chars")
    panels = script.get("panels")
    if not isinstance(panels, list) or len(panels) not in PANEL_COUNTS:
        raise ValueError(f"panels must have {sorted(PANEL_COUNTS)} items")
    if sorted(p.get("n") if isinstance(p, dict) else None for p in panels) != list(range(1, len(panels) + 1)):
        raise ValueError(f"panels must have n = 1..{len(panels)} exactly once")
    for p in panels:
        n = p["n"]
        bubbles = p.get("bubbles")
        if not isinstance(bubbles, list) or not 1 <= len(bubbles) <= MAX_BUBBLES:
            raise ValueError(f"panel {n}: bubbles must have 1..{MAX_BUBBLES} items")
        total = 0
        for b in bubbles:
            if not isinstance(b, dict):
                raise ValueError(f"panel {n}: each bubble must be an object")
            _plain(b.get("text"), f"panel {n}: bubble text")
            if b.get("speaker") not in SPEAKERS:
                raise ValueError(f"panel {n}: unknown speaker {b.get('speaker')!r}")
            _num(b.get("x"), f"panel {n}: bubble x")
            if "y" in b:
                _num(b["y"], f"panel {n}: bubble y")
            total += sum(len(line) for line in wrap_lines(b.get("text"), MAX_LINES, MAX_CHARS))
            for msg in old_name_problems(b.get("text")):
                raise ValueError(f"panel {n}: {msg}")
        if total > MAX_PANEL_CHARS:
            raise ValueError(f"panel {n}: {total} chars > {MAX_PANEL_CHARS}")
        cards = p.get("cards", [])
        if not isinstance(cards, list) or len(cards) > MAX_CARDS:
            raise ValueError(f"panel {n}: cards must have 0..{MAX_CARDS} items")
        for c in cards:
            if not isinstance(c, dict):
                raise ValueError(f"panel {n}: each card must be an object")
            for key in CARD_LIMITS:
                _plain(c.get(key), f"panel {n}: card {key}")
            if c.get("tone") not in TONE_COLORS:
                raise ValueError(f"panel {n}: card tone must be one of {sorted(TONE_COLORS)}")
            for key, limit in CARD_LIMITS.items():
                v = c.get(key, "")
                if not isinstance(v, str) or len(v) > limit or (key != "sub" and not v.strip()):
                    raise ValueError(f"panel {n}: card {key} must be {'0' if key == 'sub' else '1'}..{limit} chars")
            _num(c.get("x"), f"panel {n}: card x")
            _num(c.get("y"), f"panel {n}: card y")
        if "board" in p and not isinstance(p["board"], bool):
            raise ValueError(f"panel {n}: board must be true or false")
        nar = p.get("narration")
        if nar is not None:
            t = nar.get("text") if isinstance(nar, dict) else None
            if not isinstance(t, str) or not t.strip() or "\n" in t or len(t) > NARRATION_MAX:
                raise ValueError(f"panel {n}: narration must be one line of 1..{NARRATION_MAX} chars")
            _plain(t, f"panel {n}: narration")
            _num(nar.get("x", NARRATION_X), f"panel {n}: narration x")
            _num(nar.get("y", NARRATION_Y), f"panel {n}: narration y")
    return sorted(panels, key=lambda p: p["n"])


class _Fonts:
    def __init__(self):
        self.bubble = _font(FONT_SIZE)
        self.label = _font(CARD_LABEL)
        self.value = _font(CARD_VALUE)
        self.sub = _font(CARD_SUB)
        self.narration = _font(NARRATION_FONT)
        self.num = _font(NUM_FONT)


def _w(font: ImageFont.FreeTypeFont, text: str) -> int:
    return round(font.getlength(text))


def _layout(panel: dict, f: _Fonts) -> list[tuple[str, Box, dict]]:
    """コマの中の要素の矩形を返す [(種類, (l,t,r,b), 元の dict)]。はみ出し・重なりは ValueError。"""
    n = panel["n"]
    items: list[tuple[str, Box, dict]] = []
    top = round(DEFAULT_Y * PANEL_H)
    for b in panel["bubbles"]:
        lines = wrap_lines(b["text"], MAX_LINES, MAX_CHARS)
        w = max(_w(f.bubble, line) for line in lines) + PAD_X * 2
        h = FONT_SIZE * len(lines) + LINE_SPACING * (len(lines) - 1) + PAD_Y * 2
        if "y" in b:
            top = round(b["y"] * PANEL_H)
        cx = round(b["x"] * PANEL_W)
        left = min(max(cx - w // 2, MARGIN), PANEL_W - MARGIN - w)
        items.append(("bubble", (left, top, left + w, top + h), b))
        top += h + TAIL_LEN + STACK_GAP
    for c in panel.get("cards", []):
        w = max(_w(f.label, c["label"]), _w(f.value, c["value"]), _w(f.sub, c.get("sub", ""))) + CARD_PAD * 2
        h = CARD_PAD * 2 + CARD_LABEL + CARD_GAP + CARD_VALUE + (CARD_GAP + CARD_SUB if c.get("sub") else 0)
        left, t = round(c["x"] * PANEL_W), round(c["y"] * PANEL_H)
        items.append(("card", (left, t, left + w, t + h), c))
    cards = [box for kind, box, _ in items if kind == "card"]
    if cards and panel.get("board", True):
        items.append(("board", (min(b[0] for b in cards) - BOARD_PAD, min(b[1] for b in cards) - BOARD_PAD,
                                max(b[2] for b in cards) + BOARD_PAD, max(b[3] for b in cards) + BOARD_PAD), {}))
    nar = panel.get("narration")
    if nar:
        w = _w(f.narration, nar["text"]) + NARRATION_PAD * 2
        h = NARRATION_FONT + NARRATION_PAD * 2
        left, t = round(nar.get("x", NARRATION_X) * PANEL_W), round(nar.get("y", NARRATION_Y) * PANEL_H)
        items.append(("narration", (left, t, left + w, t + h), nar))
    for kind, (l, t, r, btm), _ in items:
        tail = TAIL_LEN if kind == "bubble" else 0       # 尻尾の先もコマの中に収める
        if l < MARGIN or t < MARGIN or r > PANEL_W - MARGIN or btm + tail > PANEL_H - MARGIN:
            raise ValueError(f"panel {n}: {kind} is outside the panel: {(l, t, r, btm)}")
    num_box = (PANEL_W - FRAME - NUM_INSET - NUM_D, PANEL_H - FRAME - NUM_INSET - NUM_D,
               PANEL_W - FRAME - NUM_INSET, PANEL_H - FRAME - NUM_INSET)
    boxes = [(k, _with_tail(box, obj) if k == "bubble" else box, obj) for k, box, obj in items]
    boxes.append(("number", num_box, {}))
    for i, (k1, a, _) in enumerate(boxes):
        for k2, b, _ in boxes[i + 1:]:
            if {k1, k2} == {"board", "card"}:
                continue                                     # カードは白板の上に載せる
            if a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]:
                raise ValueError(f"panel {n}: {k1} and {k2} overlap")
    return items


def _tail_x(b: dict) -> int:
    return min(max(round(b["x"] * PANEL_W), MARGIN), PANEL_W - MARGIN)


def _with_tail(box: Box, b: dict) -> Box:
    """重なりの判定用に、吹き出しの矩形を尻尾の先まで広げる。"""
    l, t, r, btm = box
    sx = _tail_x(b)
    return min(l, sx - TAIL_HALF), t, max(r, sx + TAIL_HALF), btm + TAIL_LEN


def _fit_16_9(path: Path) -> Image.Image:
    with Image.open(path) as src:
        im = src.convert("RGB")
    w, h = im.size
    if w * PANEL_H > h * PANEL_W:
        cw, ch = round(h * PANEL_W / PANEL_H), h
    else:
        cw, ch = w, round(w * PANEL_H / PANEL_W)
    left, top = (w - cw) // 2, (h - ch) // 2
    return im.crop((left, top, left + cw, top + ch)).resize((PANEL_W, PANEL_H), Image.LANCZOS)


def _draw_bubble(d: ImageDraw.ImageDraw, box: Box, b: dict, f: _Fonts) -> None:
    l, t, r, btm = box
    sx = _tail_x(b)
    base_c = min(max(sx, l + RADIUS + TAIL_HALF), r - RADIUS - TAIL_HALF)
    d.polygon([(base_c - TAIL_HALF, btm - BORDER), (base_c + TAIL_HALF, btm - BORDER), (sx, btm + TAIL_LEN)],
              fill="white", outline="black", width=BORDER)
    d.rounded_rectangle(box, radius=RADIUS, fill="white", outline="black", width=BORDER)
    d.rectangle((base_c - TAIL_HALF + BORDER, btm - BORDER - 1, base_c + TAIL_HALF - BORDER, btm), fill="white")
    for i, line in enumerate(wrap_lines(b["text"], MAX_LINES, MAX_CHARS)):
        cy = t + PAD_Y + i * (FONT_SIZE + LINE_SPACING) + FONT_SIZE // 2
        d.text((l + PAD_X, cy), line, font=f.bubble, fill="black", anchor="lm")


def _draw_card(d: ImageDraw.ImageDraw, box: Box, c: dict, f: _Fonts) -> None:
    l, t, r, _ = box
    color = TONE_COLORS[c["tone"]]
    d.rounded_rectangle(box, radius=CARD_RADIUS, fill="white", outline=color, width=CARD_BORDER)
    cx = (l + r) // 2
    y = t + CARD_PAD
    d.text((cx, y), c["label"], font=f.label, fill="#1F2328", anchor="mt")
    y += CARD_LABEL + CARD_GAP
    d.text((cx, y), c["value"], font=f.value, fill=color, anchor="mt")
    if c.get("sub"):
        y += CARD_VALUE + CARD_GAP
        d.text((cx, y), c["sub"], font=f.sub, fill="#5E6470", anchor="mt")


def _draw_board(d: ImageDraw.ImageDraw, box: Box, _obj: dict, _f: _Fonts) -> None:
    l, t, r, b = box
    d.rounded_rectangle(box, radius=BOARD_RADIUS, fill="white", outline=BOARD_FRAME_COLOR, width=BOARD_FRAME)
    d.rectangle((l + BOARD_FRAME, b - BOARD_FRAME - BOARD_TRAY // 2, r - BOARD_FRAME, b - BOARD_FRAME),
                fill=BOARD_TRAY_COLOR)


def _draw_narration(d: ImageDraw.ImageDraw, box: Box, nar: dict, f: _Fonts) -> None:
    d.rectangle(box, fill=NARRATION_FILL, outline="black", width=4)
    d.text((box[0] + NARRATION_PAD, (box[1] + box[3]) // 2), nar["text"], font=f.narration, fill="black",
           anchor="lm")


def _panel_image(path: Path, panel: dict, items, f: _Fonts) -> Image.Image:
    img = _fit_16_9(path)
    d = ImageDraw.Draw(img)
    order = {"board": 0, "narration": 1, "card": 2, "bubble": 3}
    draw = {"board": _draw_board, "narration": _draw_narration, "card": _draw_card, "bubble": _draw_bubble}
    for kind, box, obj in sorted(items, key=lambda it: order[it[0]]):
        draw[kind](d, box, obj, f)
    d.rectangle((0, 0, PANEL_W - 1, PANEL_H - 1), outline="black", width=FRAME)
    x1, y1 = PANEL_W - FRAME - NUM_INSET, PANEL_H - FRAME - NUM_INSET
    d.ellipse((x1 - NUM_D, y1 - NUM_D, x1, y1), fill=NUM_COLOR)
    d.text((x1 - NUM_D / 2, y1 - NUM_D / 2), str(panel["n"]), font=f.num, fill="white", anchor="mm")
    return img


def compose_note(script: dict, panel_dir: Path, out_dir: Path) -> list[Path]:
    """コマを縦2コマずつ重ねて manga1.jpg… と manga.json を書き、画像のパスを返す。"""
    panels = _validate(script)
    f = _Fonts()
    layouts = {p["n"]: _layout(p, f) for p in panels}      # 全コマの配置を先に確かめる
    panel_dir, out_dir = Path(panel_dir), Path(out_dir)
    paths = {p["n"]: panel_dir / f"p{p['n']}.png" for p in panels}
    for path in paths.values():
        if not path.exists():
            raise FileNotFoundError(path)
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "manga.json").unlink(missing_ok=True)   # 途中で失敗したら古い manga.json で新旧の画像を混ぜないように
    outs = []
    for k in range(len(panels) // 2):
        page = Image.new("RGB", (PANEL_W, IMAGE_H), "white")
        for j in range(2):
            p = panels[k * 2 + j]
            page.paste(_panel_image(paths[p["n"]], p, layouts[p["n"]], f), (0, j * (PANEL_H + GAP)))
        out = out_dir / f"manga{k + 1}.jpg"
        _save_jpeg(page, out, quality=JPEG_QUALITY, max_bytes=MAX_BYTES, min_quality=MIN_QUALITY)
        outs.append(out)
    meta = {"lead": script["lead"], "images": [p.name for p in outs], "panels": len(panels)}
    (out_dir / "manga.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    return outs


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--script", required=True, type=Path)
    ap.add_argument("--panels", required=True, type=Path)
    ap.add_argument("--out", required=True, type=Path)
    a = ap.parse_args(argv)
    for p in compose_note(json.loads(a.script.read_text(encoding="utf-8")), a.panels, a.out):
        print(p)


if __name__ == "__main__":
    main()
