"""顔の描き直しに使う共通の道具。笑顔の頭（head_smile / head_smile_tuck）から目・眉・口を消した「のっぺらぼう」を作る。
build_daniele.py と build_oni.py が使う。必要なのは numpy と pillow だけ"""
import os, subprocess
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '../..'); ART = os.path.join(ROOT, 'public/art')

# 消す所（800×1000 のリグ座標）。塗りつぶす多角形と、太さつきの線
POLY = [[(334, 324), (338, 304), (352, 292), (372, 287), (390, 297), (391, 309), (384, 312), (368, 308), (352, 313), (343, 328)],  # 左の目
        [(346, 268), (356, 259), (368, 258), (381, 268), (382, 278), (374, 276), (360, 270)],  # 左の眉
        [(444, 298), (446, 284), (458, 273), (474, 273), (488, 282), (498, 294), (494, 299), (484, 296), (468, 289), (454, 296)],  # 右の目
        [(436, 266), (438, 252), (448, 242), (462, 243), (468, 251), (452, 254), (442, 266)]]  # 右の眉
LINE = [([(363, 358), (372, 366), (384, 373), (396, 377), (410, 377), (424, 372), (437, 365)], 9), ([(441, 364), (456, 367), (470, 363), (482, 352), (488, 340), (490, 332)], 9),
        ([(362, 361), (373, 355)], 9), ([(486, 331), (494, 336)], 9), ([(420, 411), (440, 412), (462, 401)], 8), ([(340, 312), (332, 326)], 6), ([(364, 291), (380, 292), (390, 300)], 7), ([(456, 276), (448, 286)], 7)]

def blur(v, s):
    """小数のまま使えるガウスぼかし"""
    r = int(s * 3) + 1; k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * s * s)); k /= k.sum(); f = lambda q: np.convolve(np.pad(q, r, mode='edge'), k, 'valid')
    return np.apply_along_axis(f, 1, np.apply_along_axis(f, 0, v))

def erase(im):
    """描かれた目・眉・口を、まわりの毛の色でなめらかに埋める（ラプラス方程式）"""
    S = 4; m = Image.new('L', (im.width * S, im.height * S)); d = ImageDraw.Draw(m)
    for p in POLY: d.polygon([(x * S, y * S) for x, y in p], fill=255)
    for p, w in LINE:
        d.line([(x * S, y * S) for x, y in p], fill=255, width=w * S, joint='curve')
        for x, y in (p[0], p[-1]): d.ellipse([(x - w / 2) * S, (y - w / 2) * S, (x + w / 2) * S, (y + w / 2) * S], fill=255)
    m = np.asarray(m.resize(im.size, Image.BOX)) > 20; a = np.asarray(im.convert('RGBA')).astype(float); x0, x1, y0, y1 = 300, 520, 220, 440
    c = a[y0:y1, x0:x1, :3].copy(); k = m[y0:y1, x0:x1]; w = (~k).astype(float); fill = np.zeros_like(c); got = np.zeros(k.shape)
    for s in (2, 4, 8, 16):  # 粗い下ぬり
        g = lambda v: blur(v, s)
        ww = g(w); e = np.dstack([g(c[..., i] * w) for i in range(3)]) / (ww[..., None] + 1e-6); new = (ww > .02) & (got == 0); fill[new] = e[new]; got[new] = 1
    c[k] = fill[k]
    for _ in range(900):
        n = (np.roll(c, 1, 0) + np.roll(c, -1, 0) + np.roll(c, 1, 1) + np.roll(c, -1, 1)) / 4; c[k] = n[k]
    a[y0:y1, x0:x1, :3] = c
    return Image.fromarray(a.round().clip(0, 255).astype('uint8'), 'RGBA')

def warp(im, handles):
    """つまんで動かす変形。handles = [(x, y, dx, dy, 効く半径)]"""
    a = np.asarray(im.convert('RGBA')).astype(float); a[..., :3] *= a[..., 3:] / 255; H, W = a.shape[:2]; Y, X = np.mgrid[0:H, 0:W].astype(float); U, V = X.copy(), Y.copy()
    for x, y, dx, dy, r in handles: k = np.exp(-((X - x) ** 2 + (Y - y) ** 2) / (2 * r * r)); U -= dx * k; V -= dy * k
    U = U.clip(0, W - 1.001); V = V.clip(0, H - 1.001); i, j = U.astype(int), V.astype(int); fu, fv = (U - i)[..., None], (V - j)[..., None]
    o = (a[j, i] * (1 - fu) + a[j, i + 1] * fu) * (1 - fv) + (a[j + 1, i] * (1 - fu) + a[j + 1, i + 1] * fu) * fv; al = o[..., 3:]
    o[..., :3] = np.where(al > .5, o[..., :3] * 255 / np.maximum(al, .5), 0)
    return Image.fromarray(o.round().clip(0, 255).astype('uint8'), 'RGBA')

def node(script, *a): subprocess.run(['node', os.path.join(HERE, script), *a], check=True)

def save(src, dst, h=None, size=None, q=86, limit=62000):
    """webp に書き出す。h を渡すと余白を切って高さをそろえる。大きすぎれば画質を少し下げる"""
    im = Image.open(src).convert('RGBA')
    if size: im = im.resize((size, size), Image.LANCZOS)
    if h: im = im.crop(im.getbbox()); im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
    while True:
        im.save(dst, quality=q, method=6)
        if os.path.getsize(dst) <= limit or q <= 70: break
        q -= 2
    print(os.path.basename(dst), im.size, os.path.getsize(dst), f'q{q}'); return im.size
