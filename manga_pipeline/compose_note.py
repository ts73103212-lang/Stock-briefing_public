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
  - セリフの中で **…** で囲んだ部分は、同じ大きさの黒の太字に下線を付けて描く（要の数字の強調。1コマ2か所まで、行をまたがない）。
    ** は字数に数えない。
  - 2026-12-10 から台本ではカードを使わない（数字はセリフで言う）。cards は古い台本の組み直し用に残してある。
  - 吹き出しの x は話者の横位置（尻尾はその方向を短く指す）、y は吹き出しの上端（省略時は前の吹き出しの下に積む）。
    吹き出しの枠と塗りは話者ごとに色分けする（BUBBLE_STYLES。先生は橙・ミライはピンク・ダイスケは緑・クロは濃い灰色）。
    カード・ナレーションの x・y は左上。どれも 0〜1（コマの幅・高さに対する割合）。
  - カードがあるコマは、カードをまとめて囲む白板をプログラムが描く（"board": "white"（既定・true）／"black"（黒板）／
    "monitor"（モニター）／false（描かない））。板には影を付け、下端がコマの 78% を超えるときはカードごと上へ寄せる。
  - 吹き出しの x・y は希望の位置。組版のときに絵の描き込みを測り、人物などに掛からない場所へ自動で寄せる
    （話者の横位置は動かさず、吹き出しはそこから TAIL_REACH 以内に置く）。動かしたくない吹き出しは "fixed": true。
    空いた場所が無く人物に掛かったままの吹き出し・白板は manga.json の "warnings" に出る（描き直しの目安）。
    場面プロンプトではその場所を何もない背景にさせる（AI に白板を描かせると位置がずれる）。
  - 要素どうしが重なる、またはコマからはみ出すと ValueError（画像は1枚も書かない）。
  - セリフは公開リポジトリに置かない（作業は $WORK/manga/ で行う）。

出力: <out>/manga1.jpg … と <out>/manga.json {"lead", "images", "panels", "warnings", "mask", "render"}
  "runs" は依頼ごとの結果（<panels>/runs.jsonl。描き直し・失敗の履歴）。
  "render" はコマごとの描画の記録（モデル・推論の強さ・秒数など。<panels>/p{n}.json があれば写す。無ければ null）
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from manga_pipeline.characters import old_name_problems
from manga_pipeline.compose import SPEAKERS, _font, _save_jpeg, wrap_lines

PANEL_W, PANEL_H = 1920, 1080
GAP = 24                       # 縦に重ねた2コマの間（白）
IMAGE_H = PANEL_H * 2 + GAP    # 2184
PANEL_COUNTS = {4, 6, 8}

# 吹き出し（朝マンガの見本の約1.9倍）
FONT_SIZE = 60                 # 64→60（吹き出しを少し小さくして人物に掛かりにくく。スマホでも読める。2026-12-07 ユーザー判断）
LINE_SPACING = 13
PAD_X, PAD_Y = 36, 26           # 文字は小さくせず、内側の余白だけ詰める（2026-12-07 第1段階。旧 44, 34）
RADIUS = 44
BORDER = 7
TAIL_LEN = 48                  # 尻尾の長さ（64→48）。話者まで届かせず、話者の方向を短く指すだけ（2026-12-07）
TAIL_HALF = 20
TAIL_MAX_ANGLE = 50            # 尻尾の真下からの傾きの上限（度）。話者が遠くても横倒しにしない
# 話者ごとの吹き出しの枠と塗り（尻尾が短くても誰のセリフか分かるように。文字は黒のまま。2026-12-07）
BUBBLE_STYLES = {
    "corgi": {"outline": "#D9851C", "fill": "#FFF6E2"},   # コーギー先生：毛色の橙
    "mirai": {"outline": "#D4567F", "fill": "#FFF0F4"},   # ミライちゃん：ピンク
    "gonda": {"outline": "#2E8B45", "fill": "#EFF9F1"},   # ダイスケ先輩：シャツの緑
    "kuro":  {"outline": "#333333", "fill": "#ECECEC"},   # クロさん：黒猫の黒
}
MARGIN = 26                    # 要素とコマ端の最小距離
STACK_GAP = 20                 # y 省略時に積む間隔
DEFAULT_Y = 0.04
NARRATION_X, NARRATION_Y = 0.02, 0.03   # 省略時の位置（コマ端から MARGIN 以上離れる）
MAX_LINES, MAX_CHARS = 4, 18          # note のコマは大きいので朝マンガより多く話せる（2026-11-30）
MAX_BUBBLES = 3
MAX_PANEL_CHARS = 100

# セリフの中の強調（**…** で囲んだ部分を、同じ大きさの色付きの太字にする。2026-12-10 ユーザー判断）
# カードをやめて数字はセリフで言うので、要の数字だけを目立たせる。文字は大きくしない（吹き出しが大きくなり人物に掛かるため）。
EMPH = "**"
EMPH_COLOR = "black"           # 色は付けない（赤・緑は記事の図で上昇・下落の意味を持つため。2026-12-10 ユーザー判断で青から変更）
EMPH_UNDERLINE = 4             # 下線の太さ（px）
EMPH_UNDERLINE_GAP = 3         # 文字の下端から下線までの間
EMPH_STROKE = 1                # 同じ色の縁取りで太く見せる（2 だと画数の多い漢字がつぶれる）
MAX_EMPH_PER_PANEL = 2

# 数字カード（図の型 D に合わせる。2026-12-10 から台本では使わない。古い台本の組み直し用に残す）
MAX_CARDS = 2
CARD_LABEL, CARD_VALUE, CARD_SUB = 40, 84, 36   # value は 100→84（板を小さくして床まで下げない。2026-12-07）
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
BOARD_MAX_BOTTOM = 0.78        # 板の下端はコマの上から 78% まで（床まで下がると壁に掛かって見えない）。超えたら上へ寄せる
BOARD_SHADOW = (14, 18, 16, 0.35)   # 板の影（右へ, 下へ, ぼかし, 濃さ）。壁に掛かった物に見せる
# 白板・黒板・モニター（"board": true は白板。カードは白地のまま載せる）
BOARD_STYLES = {
    "white":   {"fill": "white",   "frame": BOARD_FRAME_COLOR, "tray": BOARD_TRAY_COLOR},
    "black":   {"fill": "#24443A", "frame": "#8B5E34",         "tray": "#6E4A28"},
    "monitor": {"fill": "#0F1B2D", "frame": "#2B2F36",         "tray": None},
}

# 吹き出しの自動配置（絵の描き込みが少ない場所へ寄せる。2026-12-02）
BUSY_SCALE = 4                 # 1/4 に縮めた輪郭の地図で測る
BUSY_EDGE = 24                 # 輪郭とみなす明るさの差
BUSY_WARN = 0.04               # これを超える場所に吹き出し・白板が残ったら警告（壁 0〜0.02、人物 0.2 前後）
PLACE_STEP_X, PLACE_STEP_Y = 32, 18
PLACE_MAX_TOP = 0.62           # 吹き出しの上端はコマの上から 62% まで
PLACE_DIST_WEIGHT = 0.03       # 台本の位置から離れることへの小さなペナルティ（空き具合が同じなら近い方）
TAIL_REACH = 360               # 尻尾の先を吹き出しの左右の外へ斜めに伸ばせる距離（話者の横の壁に置くため）
TAIL_SLANT_WEIGHT = 0.01       # 尻尾が斜めになることへの小さなペナルティ（真下に出せるならその方がよい）

# 人物の切り出し（figure_mask）を使う配置（2026-12-16 ユーザー判断：吹き出しは背景には重なってよく、人物にだけ掛けない）
# 輪郭の多さでは窓・街並みと人物を見分けられず、吹き出しが無地の床へ逃げて人物に掛かったため。
MASK_PAD = 16                  # 人物の外形をこれだけ太らせて避ける（尻尾の先が頭に触れない・切り出しの縁の誤差）
MASK_WEIGHT = 100.0            # 人物に掛かることへのペナルティ（掛からない候補があれば必ずそちらを選ぶ）
MASK_WARN = 0.002              # 吹き出し（尻尾まで）の面積のうち、人物に掛かった割合がこれを超えたら警告
# 切り出しは人物のほかに、目立つ小物（吊るした鉢植え・棚の上の物）も拾う。人物は床に立つか、コマの下で切れるので、
# 下端が CHAR_MIN_BOTTOM に届かない小さな塊（CHAR_MIN_AREA 未満）は小物とみなす（過去62コマで、人物はすべて下端 0.9 以上、
# 届かない塊はすべて小物で面積 3.1% 以下だった）。小物は少しだけ避け、重なっても警告しない。
CHAR_MIN_BOTTOM = 0.88
CHAR_MIN_AREA = 0.04
PROP_WEIGHT = 0.2              # 小物に掛かることへの小さなペナルティ（空いた背景があればそちらを選ぶ）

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


def _strip_emph(text):
    """強調の印 ** を外した、実際に表示される文字（字数の数え方・旧名の確認に使う）。"""
    return text.replace(EMPH, "") if isinstance(text, str) else text


def _segments(line: str) -> list[tuple[str, bool]]:
    """1行を [(文字, 強調か)] に分ける。** の数は行ごとに偶数（強調は行をまたがない）。"""
    parts = line.split(EMPH)
    if len(parts) % 2 == 0:
        raise ValueError(f"unbalanced {EMPH} in line: {line!r}")
    if any(not parts[i] for i in range(1, len(parts), 2)):
        raise ValueError(f"empty {EMPH}{EMPH} in line: {line!r}")
    return [(t, i % 2 == 1) for i, t in enumerate(parts) if t]


def _bubble_lines(text: str) -> list[list[tuple[str, bool]]]:
    """吹き出しのセリフを、字数の決まりを確かめたうえで行ごとの [(文字, 強調か)] にする。"""
    wrap_lines(_strip_emph(text), MAX_LINES, MAX_CHARS)          # 字数・行数は ** を除いて数える
    return [_segments(line) for line in text.split("\n")]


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
        total = emph = 0
        for b in bubbles:
            if not isinstance(b, dict):
                raise ValueError(f"panel {n}: each bubble must be an object")
            _plain(b.get("text"), f"panel {n}: bubble text")
            if b.get("speaker") not in SPEAKERS:
                raise ValueError(f"panel {n}: unknown speaker {b.get('speaker')!r}")
            _num(b.get("x"), f"panel {n}: bubble x")
            if "y" in b:
                _num(b["y"], f"panel {n}: bubble y")
            if not isinstance(b.get("text"), str):
                raise ValueError(f"panel {n}: bubble text must be a string")
            try:
                segs = _bubble_lines(b["text"])
            except ValueError as e:
                raise ValueError(f"panel {n}: {e}") from None
            total += sum(len(t) for line in segs for t, _ in line)
            emph += sum(em for line in segs for _, em in line)
            for msg in old_name_problems(_strip_emph(b["text"])):
                raise ValueError(f"panel {n}: {msg}")
        if emph > MAX_EMPH_PER_PANEL:
            raise ValueError(f"panel {n}: {emph} emphasized parts > {MAX_EMPH_PER_PANEL}")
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
        if "board" in p and not (isinstance(p["board"], bool) or p["board"] in BOARD_STYLES):
            raise ValueError(f"panel {n}: board must be true, false or one of {sorted(BOARD_STYLES)}")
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


def _line_w(font: ImageFont.FreeTypeFont, segs: list[tuple[str, bool]]) -> int:
    """強調を含む1行の幅（強調は縁取りのぶん左右に広がる）。"""
    return sum(_w(font, t) + (EMPH_STROKE * 2 if em else 0) for t, em in segs)


def _busy_map(img: Image.Image) -> np.ndarray:
    """絵の輪郭の地図（1/BUSY_SCALE、True が輪郭）。人物や小物は輪郭が多く、壁や空は少ない。"""
    g = img.convert("L").resize((PANEL_W // BUSY_SCALE, PANEL_H // BUSY_SCALE))
    e = np.asarray(g.filter(ImageFilter.FIND_EDGES)) > BUSY_EDGE
    e[0, :] = e[-1, :] = e[:, 0] = e[:, -1] = False          # 画像の外枠は輪郭に数えない
    return e


def _busy(sat: np.ndarray, box: Box) -> float:
    """box の中の輪郭の割合（sat は輪郭の地図の累積和）。"""
    l, t, r, b = (max(0, v // BUSY_SCALE) for v in box)
    r, b = min(r, sat.shape[1] - 1), min(b, sat.shape[0] - 1)
    if r <= l or b <= t:
        return 0.0
    total = sat[b, r] - sat[t, r] - sat[b, l] + sat[t, l]
    return float(total) / ((r - l) * (b - t))


def _sat(busy: np.ndarray) -> np.ndarray:
    s = np.zeros((busy.shape[0] + 1, busy.shape[1] + 1), dtype=np.int64)
    s[1:, 1:] = busy.cumsum(0).cumsum(1)
    return s


def _overlaps(a: Box, b: Box) -> bool:
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def _components(m: np.ndarray) -> list[tuple[np.ndarray, np.ndarray]]:
    """bool 配列の4近傍の塊ごとに、(行の配列, 列の配列) を返す。"""
    seen = np.zeros(m.shape, bool)
    h, w = m.shape
    out = []
    for y0, x0 in zip(*np.nonzero(m)):
        if seen[y0, x0]:
            continue
        seen[y0, x0] = True
        stack, ys, xs = [(y0, x0)], [], []
        while stack:
            y, x = stack.pop()
            ys.append(y)
            xs.append(x)
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < h and 0 <= xx < w and m[yy, xx] and not seen[yy, xx]:
                    seen[yy, xx] = True
                    stack.append((yy, xx))
        out.append((np.array(ys), np.array(xs)))
    return out


def _mask_map(mask: np.ndarray) -> np.ndarray:
    """切り出し（コマと同じ大きさの bool）を 1/BUSY_SCALE に縮め、塊ごとに人物（2）と小物（1）に分けて、
    MASK_PAD だけ太らせる（0 は背景）。"""
    m = np.asarray(mask, dtype=bool)
    if m.shape != (PANEL_H, PANEL_W):
        m = np.asarray(Image.fromarray(m.astype(np.uint8) * 255).resize((PANEL_W, PANEL_H), Image.NEAREST)) > 0
    m = m.reshape(PANEL_H // BUSY_SCALE, BUSY_SCALE, PANEL_W // BUSY_SCALE, BUSY_SCALE).any(axis=(1, 3))
    chars = np.zeros(m.shape, bool)
    props = np.zeros(m.shape, bool)
    for ys, xs in _components(m):
        is_char = (ys.max() + 1) / m.shape[0] >= CHAR_MIN_BOTTOM or len(ys) / m.size >= CHAR_MIN_AREA
        (chars if is_char else props)[ys, xs] = True
    k = 2 * math.ceil(MASK_PAD / BUSY_SCALE) + 1

    def grow(a):
        return np.asarray(Image.fromarray(a.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(k))) > 0
    out = grow(props).astype(np.uint8)
    out[grow(chars)] = 2
    return out


def _place(items, sat, f, msat=None, psat=None) -> None:
    """吹き出しを、空いた場所へ寄せる（items を書き換える）。ほかの要素と重ならない位置だけを候補にする。
    msat（人物の地図の累積和）があれば、人物（尻尾の先まで）に掛からない場所のうち台本の位置に近い所へ置く。
    背景の描き込みは気にしない（窓・街並み・棚の上に置いてよい）。無ければ、輪郭の少ない場所へ寄せる（旧方式）。"""
    num_box = _num_box()
    for i, (kind, box, b) in enumerate(items):
        if kind != "bubble" or b.get("fixed"):
            continue
        l0, t0, r0, b0 = box
        w, h = r0 - l0, b0 - t0
        sx = _tail_x(b)
        others = [_with_tail(bx, o) if k == "bubble" else bx for j, (k, bx, o) in enumerate(items) if j != i]
        others.append(num_box)
        best, best_score = box, None
        lo_l = max(MARGIN, sx - w - TAIL_REACH)          # 尻尾の先が、吹き出しの左右から TAIL_REACH 以内
        hi_l = min(PANEL_W - MARGIN - w, sx + TAIL_REACH)
        if hi_l < lo_l:
            lo_l = hi_l = l0
        for top in range(MARGIN, int(PLACE_MAX_TOP * PANEL_H) + 1, PLACE_STEP_Y):
            if top + h + TAIL_LEN > PANEL_H - MARGIN:
                break
            for left in range(lo_l, hi_l + 1, PLACE_STEP_X):
                cand = (left, top, left + w, top + h)
                if any(_overlaps(_with_tail(cand, b), o) for o in others):
                    continue
                dist = (abs(left - l0) + abs(top - t0)) / PANEL_W
                slant = max(0, left + RADIUS + TAIL_HALF - sx, sx - (left + w - RADIUS - TAIL_HALF)) / TAIL_REACH
                if msat is not None:
                    tailed = _with_tail(cand, b)
                    cover = MASK_WEIGHT * _busy(msat, tailed) + PROP_WEIGHT * _busy(psat, tailed)
                else:
                    cover = _busy(sat, cand)
                score = cover + PLACE_DIST_WEIGHT * dist + TAIL_SLANT_WEIGHT * slant
                if best_score is None or score < best_score - 1e-9:
                    best, best_score = cand, score
        items[i] = (kind, best, b)


def _num_box() -> Box:
    return (PANEL_W - FRAME - NUM_INSET - NUM_D, PANEL_H - FRAME - NUM_INSET - NUM_D,
            PANEL_W - FRAME - NUM_INSET, PANEL_H - FRAME - NUM_INSET)


def _layout(panel: dict, f: _Fonts, busy: np.ndarray | None = None,
            mask: np.ndarray | None = None) -> list[tuple[str, Box, dict]]:
    """コマの中の要素の矩形を返す [(種類, (l,t,r,b), 元の dict)]。はみ出し・重なりは ValueError。
    busy（絵の輪郭の地図）を渡すと、吹き出しを空いた場所へ寄せる。mask（_mask_map の人物の地図）も渡すと、
    人物を避けて置く（背景には重なってよい）。"""
    n = panel["n"]
    items: list[tuple[str, Box, dict]] = []
    top = round(DEFAULT_Y * PANEL_H)
    for b in panel["bubbles"]:
        lines = _bubble_lines(b["text"])
        w = max(_line_w(f.bubble, line) for line in lines) + PAD_X * 2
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
    style = panel.get("board", True)
    if cards and style:
        items.append(("board", (min(b[0] for b in cards) - BOARD_PAD, min(b[1] for b in cards) - BOARD_PAD,
                                max(b[2] for b in cards) + BOARD_PAD, max(b[3] for b in cards) + BOARD_PAD),
                      {"style": "white" if style is True else style}))
        _lift_board(items, panel)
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
    if busy is not None:
        if mask is None:
            _place(items, _sat(busy), f)
        else:
            _place(items, _sat(busy), f, _sat(mask == 2), _sat(mask == 1))
    num_box = _num_box()
    boxes = [(k, _with_tail(box, obj) if k == "bubble" else box, obj) for k, box, obj in items]
    boxes.append(("number", num_box, {}))
    for i, (k1, a, _) in enumerate(boxes):
        for k2, b, _ in boxes[i + 1:]:
            if {k1, k2} == {"board", "card"}:
                continue                                     # カードは白板の上に載せる
            if a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]:
                raise ValueError(f"panel {n}: {k1} and {k2} overlap")
    return items


def _lift_board(items, panel: dict) -> None:
    """板の下端が BOARD_MAX_BOTTOM を超えたら、カードと板をまとめて上へ寄せる（items を書き換える）。
    ほかの要素（吹き出し・ナレーション・コマ番号）に重ならない範囲でだけ寄せる。"""
    (bi, (_, board, _)), = [(i, it) for i, it in enumerate(items) if it[0] == "board"]
    need = board[3] - round(BOARD_MAX_BOTTOM * PANEL_H)
    need = min(need, board[1] - MARGIN)
    if need <= 0:
        return
    others = [_with_tail(bx, o) if k == "bubble" else bx for k, bx, o in items if k not in ("board", "card")]
    others.append(_num_box())
    for dy in range(need, 0, -6):
        nb = (board[0], board[1] - dy, board[2], board[3] - dy)
        if not any(_overlaps(nb, o) for o in others):
            break
    else:
        return
    for i, (k, (l, t, r, b), obj) in enumerate(items):
        if k in ("board", "card"):
            items[i] = (k, (l, t - dy, r, b - dy), obj)


def _tail_x(b: dict) -> int:
    return min(max(round(b["x"] * PANEL_W), MARGIN), PANEL_W - MARGIN)


def _tail(box: Box, b: dict) -> tuple[int, tuple[int, int]]:
    """尻尾の付け根の中心の x と、尻尾の先 (x, y)。尻尾は話者の横位置の方へ TAIL_LEN だけ伸ばし、
    傾きは真下から TAIL_MAX_ANGLE 度まで（話者まで届かせない）。"""
    l, _, r, btm = box
    sx = _tail_x(b)
    base_c = min(max(sx, l + RADIUS + TAIL_HALF), r - RADIUS - TAIL_HALF)
    ang = math.atan2(sx - base_c, TAIL_LEN)
    lim = math.radians(TAIL_MAX_ANGLE)
    ang = max(-lim, min(lim, ang))
    return base_c, (round(base_c + TAIL_LEN * math.sin(ang)), round(btm + TAIL_LEN * math.cos(ang)))


def _with_tail(box: Box, b: dict) -> Box:
    """重なりの判定用に、吹き出しの矩形を尻尾の先まで広げる。"""
    l, t, r, btm = box
    base_c, (tx, ty) = _tail(box, b)
    return min(l, tx - TAIL_HALF), t, max(r, tx + TAIL_HALF), max(btm, ty)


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
    st = BUBBLE_STYLES.get(b["speaker"], {"outline": "black", "fill": "white"})
    base_c, tip = _tail(box, b)
    d.polygon([(base_c - TAIL_HALF, btm - BORDER), (base_c + TAIL_HALF, btm - BORDER), tip],
              fill=st["fill"], outline=st["outline"], width=BORDER)
    d.rounded_rectangle(box, radius=RADIUS, fill=st["fill"], outline=st["outline"], width=BORDER)
    d.rectangle((base_c - TAIL_HALF + BORDER, btm - BORDER - 1, base_c + TAIL_HALF - BORDER, btm), fill=st["fill"])
    for i, segs in enumerate(_bubble_lines(b["text"])):
        cy = t + PAD_Y + i * (FONT_SIZE + LINE_SPACING) + FONT_SIZE // 2
        x = l + PAD_X
        for text, em in segs:
            if em:
                x += EMPH_STROKE
                d.text((x, cy), text, font=f.bubble, fill=EMPH_COLOR, anchor="lm",
                       stroke_width=EMPH_STROKE, stroke_fill=EMPH_COLOR)
                uy = cy + FONT_SIZE // 2 + EMPH_UNDERLINE_GAP      # 行間（LINE_SPACING）の中に引く
                d.rectangle((x - EMPH_STROKE, uy, x + _w(f.bubble, text) + EMPH_STROKE, uy + EMPH_UNDERLINE - 1),
                            fill=EMPH_COLOR)
                x += _w(f.bubble, text) + EMPH_STROKE
            else:
                d.text((x, cy), text, font=f.bubble, fill="black", anchor="lm")
                x += _w(f.bubble, text)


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


def _draw_board(d: ImageDraw.ImageDraw, box: Box, obj: dict, _f: _Fonts) -> None:
    l, t, r, b = box
    st = BOARD_STYLES[obj.get("style", "white")]
    frame = BOARD_FRAME * 2 if obj.get("style") == "monitor" else BOARD_FRAME
    d.rounded_rectangle(box, radius=BOARD_RADIUS, fill=st["fill"], outline=st["frame"], width=frame)
    if st["tray"]:
        d.rectangle((l + frame, b - frame - BOARD_TRAY // 2, r - frame, b - frame), fill=st["tray"])


def _draw_narration(d: ImageDraw.ImageDraw, box: Box, nar: dict, f: _Fonts) -> None:
    d.rectangle(box, fill=NARRATION_FILL, outline="black", width=4)
    d.text((box[0] + NARRATION_PAD, (box[1] + box[3]) // 2), nar["text"], font=f.narration, fill="black",
           anchor="lm")


def _board_shadow(img: Image.Image, items) -> Image.Image:
    """板の右下にやわらかい影を落とす（壁に掛かった物に見せる）。"""
    dx, dy, blur, alpha = BOARD_SHADOW
    mask = Image.new("L", img.size, 0)
    md = ImageDraw.Draw(mask)
    boards = [box for kind, box, _ in items if kind == "board"]
    if not boards:
        return img
    for l, t, r, b in boards:
        md.rounded_rectangle((l + dx, t + dy, r + dx, b + dy), radius=BOARD_RADIUS, fill=round(255 * alpha))
    mask = mask.filter(ImageFilter.GaussianBlur(blur))
    return Image.composite(Image.new("RGB", img.size, (40, 28, 20)), img, mask)


def _panel_image(path: Path, panel: dict, items, f: _Fonts) -> Image.Image:
    img = _board_shadow(_fit_16_9(path), items)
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


RENDER_KEYS = ("run_id", "model", "reasoning_effort", "requested", "secs", "images")


def render_records(panel_dir: Path, ns: list[int]) -> dict[str, dict | None]:
    """コマごとの描画の記録（render.sh が書く p{n}.json）。どのモデル・推論の強さで、何秒で描いたか。
    記録の無いコマ（2026-12-16 以前の絵など）は None。毎日の点検に使う（note-manga-phase.md「描画の設定と点検」）。"""
    out: dict[str, dict | None] = {}
    for n in ns:
        path = Path(panel_dir) / f"p{n}.json"
        try:
            rec = json.loads(path.read_text(encoding="utf-8"))
            out[str(n)] = {k: rec.get(k) for k in RENDER_KEYS}
        except (OSError, ValueError):
            out[str(n)] = None
    return out


def run_history(panel_dir: Path) -> list[dict]:
    """依頼ごとの結果（ワークフローが <slot>/runs.jsonl に1行ずつ足す status.json）。描き直し・失敗の履歴。無ければ []。"""
    from manga_pipeline.render_log import _runs_from_file
    return _runs_from_file(Path(panel_dir))


def compose_note(script: dict, panel_dir: Path, out_dir: Path, masker=None) -> list[Path]:
    """コマを縦2コマずつ重ねて manga1.jpg… と manga.json を書き、画像のパスを返す。
    masker（絵 → 人物の範囲の bool 配列。CLI は figure_mask.character_mask）を渡すと、吹き出しは人物だけを避ける。
    masker が無い・失敗したときは、輪郭の多さで避ける旧方式にして、manga.json の "mask" を false にする。"""
    panels = _validate(script)
    f = _Fonts()
    for p in panels:
        _layout(p, f)                                       # 台本の位置のままでも置けることを先に確かめる
    panel_dir, out_dir = Path(panel_dir), Path(out_dir)
    paths = {p["n"]: panel_dir / f"p{p['n']}.png" for p in panels}
    for path in paths.values():
        if not path.exists():
            raise FileNotFoundError(path)
    layouts, warnings = {}, []
    use_mask = masker is not None
    for p in panels:                                        # 絵を見て吹き出しを空いた場所へ寄せる
        img = _fit_16_9(paths[p["n"]])
        busy, mask = _busy_map(img), None
        if use_mask:
            try:
                mask = _mask_map(masker(img))
            except Exception as e:                          # モデルが無い・壊れている：旧方式で続ける
                print(f"WARN character mask unavailable ({type(e).__name__}: {e}); "
                      "falling back to the edge measure", file=sys.stderr)
                use_mask = False
        layouts[p["n"]] = _layout(p, f, busy, mask)
        sat, msat, k = _sat(busy), None if mask is None else _sat(mask == 2), 0
        for kind, box, obj in layouts[p["n"]]:
            if kind not in ("bubble", "board"):
                continue
            k += kind == "bubble"
            what = f"bubble {k}" if kind == "bubble" else "board"
            if msat is not None:                            # 人物に掛かった割合（尻尾の先まで）
                score = _busy(msat, _with_tail(box, obj) if kind == "bubble" else box)
                if score > MASK_WARN:
                    warnings.append({"panel": p["n"], "what": what, "overlap": round(score, 3)})
            else:
                score = _busy(sat, box)
                if score > BUSY_WARN:
                    warnings.append({"panel": p["n"], "what": what, "busy": round(score, 3)})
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
    meta = {"lead": script["lead"], "images": [p.name for p in outs], "panels": len(panels), "warnings": warnings,
            "mask": use_mask, "render": render_records(panel_dir, [p["n"] for p in panels]),
            "runs": run_history(panel_dir)}
    (out_dir / "manga.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    return outs


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--script", required=True, type=Path)
    ap.add_argument("--panels", required=True, type=Path)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--no-mask", action="store_true", help="人物の切り出しを使わず、輪郭の多さで避ける（旧方式）")
    a = ap.parse_args(argv)
    masker = None
    if not a.no_mask:
        from manga_pipeline.figure_mask import character_mask
        masker = character_mask
    for p in compose_note(json.loads(a.script.read_text(encoding="utf-8")), a.panels, a.out, masker=masker):
        print(p)
    for w in json.loads((a.out / "manga.json").read_text(encoding="utf-8"))["warnings"]:
        if "overlap" in w:
            print(f"WARN panel {w['panel']}: {w['what']} covers a character (overlap {w['overlap']})", file=sys.stderr)
        else:
            print(f"WARN panel {w['panel']}: {w['what']} covers drawn content (busy {w['busy']})", file=sys.stderr)


if __name__ == "__main__":
    main()
