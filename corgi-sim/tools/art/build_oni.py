"""フランク先生の「鬼：本気モード」（いつもの茶色の目のまま、黒と金の羽織・額の面・赤金のオーラ）を作る。
    python tools/art/build_oni.py [途中の画像を置く所]   （numpy, pillow と、node の playwright が要る）
羽織と面は着せ替えの body_oni / hat_oni をそのまま着せるので、先に build_items.mjs を動かしておく。
出力: public/art/frank/oni.webp（480角の胸像）と oni_stand34.webp（348×720 の立ち絵）"""
import os, sys, tempfile
sys.dont_write_bytecode = True
import numpy as np
from PIL import Image
from face_lib import ART, blur, erase, node, save

T = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else tempfile.mkdtemp(); os.makedirs(T, exist_ok=True); OUT = os.environ.get('ART_OUT', f'{ART}/frank')
step = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(((v - a) / (b - a)).clip(0, 1))

def aura(fig, box):
    """体の縁から立ちのぼる赤金のオーラ。fig は 1600×2000（リグ座標の2倍）。box の縁で消えるようにして、体の後ろに敷いた絵を返す"""
    f = np.asarray(fig.convert('RGBA')).astype(float) / 255; s = np.asarray(fig.getchannel('A').resize((800, 1000), Image.BOX)).astype(float) / 255
    H, W = s.shape; Y, X = np.mgrid[0:H, 0:W].astype(float)
    # 炎の舌: 体の上の縁からの高さ v が、横位置ごとの炎の長さ L より低い所
    b = blur(s, 5); v = np.full((H, W), 999.); run = np.full(W, 999.)
    for y in range(H - 1, -1, -1): run = np.where(b[y] > .5, 0, run + 1); v[y] = run
    wx = X + 7 * np.sin(Y / 19 + X / 60) + 4 * np.sin(Y / 8.5 + 1.7)
    tooth = lambda p, o, q: (1 - np.abs(((wx + o) / p) % 1 * 2 - 1)) ** q                       # とがった山
    L = 9 + 62 * tooth(53, 12, 1.25) * (.6 + .4 * np.sin(wx / 37 + .9)) + 22 * tooth(26, 5, 1.4)
    low = step(Y, 985, 560) * .75 + .25                                                          # 足もとは低く
    t = np.where((v > 0) & (v < 998), 1 - v / (L * low), 0).clip(0, 1); t[b > .5] = 1; t = blur(t, 2.0)
    halo = np.maximum(blur(s, 15), blur(s, 7) * .8).clip(0, 1); rim = (blur(s, 2.6) * 2.4).clip(0, 1)
    pick = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    d = np.zeros((H, W, 3)); a = np.zeros((H, W))
    for m, c in [(halo ** 1.25 * .85, '#e0241a'), (step(t, .04, .22) * .72, '#e8371c'), (step(t, .3, .52) * .85, '#ff8420'), (step(t, .62, .84) * .9, '#ffd264'), (rim ** 2 * .95, '#ffc24a')]:
        d = d * (1 - m[..., None]) + pick(c) * m[..., None]; a = a * (1 - m) + m                 # 下から塗り重ねる（乗算ずみ）
    x0, y0, x1, y1 = box; edge = np.minimum.reduce([step(X, x0, x0 + 22), step(X, x1, x1 - 20), step(Y, y0, y0 + 26), step(Y, 1000, 984)]); a *= edge; d *= edge[..., None]
    up = lambda q: np.asarray(Image.fromarray((q * 255).clip(0, 255).astype('uint8')).resize((W * 2, H * 2), Image.BICUBIC)).astype(float) / 255
    d, a = up(d), up(a); fa = f[..., 3:]
    # 体の縁にも、うしろからの光を少し
    s2 = f[..., 3]; inner = np.asarray(Image.fromarray(((1 - blur(np.asarray(Image.fromarray((s2 * 255).astype('uint8')).resize((W, H), Image.BOX)).astype(float) / 255, 5)) * 255).astype('uint8')).resize((W * 2, H * 2), Image.BICUBIC)).astype(float) / 255
    k = (step(inner, .12, .55) * .55)[..., None]; rgb = 1 - (1 - f[..., :3]) * (1 - pick('#ff8a3c') * k)
    oa = fa[..., 0] + a * (1 - fa[..., 0]); od = rgb * fa + d * (1 - fa)
    return Image.fromarray((np.dstack([od / np.maximum(oa, 1e-4)[..., None], oa]) * 255).round().clip(0, 255).astype('uint8'), 'RGBA')

erase(Image.open(f'{ART}/frank/head_smile.webp')).save(f'{T}/oni_head.png')
node('build_oni.mjs', T)
def out(box, size, name):
    im = aura(Image.open(f'{T}/oni_fig.png'), box); im.crop([round(v * 2) for v in box]).resize(size, Image.LANCZOS).save(f'{T}/{name}.png')
    save(f'{T}/{name}.png', f'{OUT}/{name}.webp', q=88, limit=70000)
out((168, 66, 658, 556), (480, 480), 'oni')
w = 480; h = w * 720 / 348; out((416 - w / 2, 996 - h, 416 + w / 2, 996), (348, 720), 'oni_stand34')
