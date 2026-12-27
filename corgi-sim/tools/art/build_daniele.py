"""フランク先生のリグから、兄のダニエレ（黒い毛・銀の小物・氷の青い目・高圧的な顔）の絵を作る。
    python tools/art/build_daniele.py [途中の画像を置く所]   （numpy, pillow と、node の playwright が要る）
出力: public/art/chars/daniele_{normal,sharp,closed,sneer,glare}.webp（480角の胸像）と daniele_stand34.webp"""
import colorsys, json, os, re, sys, tempfile
sys.dont_write_bytecode = True
import numpy as np
from PIL import Image
from face_lib import ART, blur, erase, node, save, warp

T = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else tempfile.mkdtemp(); os.makedirs(T, exist_ok=True); OUT = os.environ.get('ART_OUT', f'{ART}/chars')
ss = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def ramp(L, *stops):
    """明るさ → 色。stops = (明るさ, (r, g, b))"""
    return np.dstack([np.interp(L, [s[0] for s in stops], [s[1][i] for s in stops]) for i in range(3)])

def recolor(im, head=False):
    """オレンジの毛は黒へ、クリーム色の毛は冷たい灰へ。あたたかい色は1画素も残さない"""
    a = np.asarray(im.convert('RGBA')).astype(float) / 255; rgb = a[..., :3]; mx = rgb.max(-1); mn = rgb.min(-1); d = mx - mn + 1e-9; r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60; s = d / (mx + 1e-9); L = .3 * r + .59 * g + .11 * b
    fur = ramp(L, (0, (.02, .022, .045)), (.3, (.03, .035, .066)), (.5, (.062, .070, .115)), (.66, (.115, .128, .195)), (.8, (.20, .222, .32)), (.95, (.30, .33, .45)))
    ash = ramp(L, (0, (.02, .022, .045)), (.3, (.13, .145, .20)), (.6, (.35, .385, .48)), (.8, (.55, .59, .69)), (.93, (.72, .765, .85)), (1, (.84, .88, .94)))
    ink = ramp(L, (0, (.02, .02, .045)), (.4, (.055, .048, .09)), (.62, (.10, .088, .15)), (.8, (.19, .17, .25))); w = ss(s, .36, .50); ear = 0 * w
    if head:  # 耳の中は、ひとつの面としてなめらかに暗くする
        Y, X = np.mgrid[0:a.shape[0], 0:a.shape[1]]; z = ss(300 - Y, 0, 14) * ((X < 318 - .25 * (Y - 230)) | (X > 462 + .12 * (Y - 200))); w = np.maximum(w, z * (a[..., 3] > .5)); ear = blur(z * ss(s, .18, .3) * ss(27 - h, 0, 6) * ss(mx, .4, .5), 2.2)
    out = ash * (1 - w[..., None]) + fur * w[..., None]; out = out * (1 - ear[..., None]) + ink * ear[..., None]
    k = ((h < 75) | (h > 330)) * ss(s, .02, .07); out = rgb * (1 - k[..., None]) + out * k[..., None]
    return Image.fromarray((np.dstack([out, a[..., 3]]) * 255).clip(0, 255).round().astype('uint8'), 'RGBA')

def tint(m):
    """金は銀に、赤は濃い藍に"""
    c = m.group(1); c = ''.join(x * 2 for x in c) if len(c) == 3 else c; r, g, b = (int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)); h, s, v = colorsys.rgb_to_hsv(r, g, b); L = .3 * r + .59 * g + .11 * b
    red = h < 20 / 360 or h > 340 / 360
    if s < (.12 if L > .8 else .28) or L < (.05 if red and s > .8 else .13): return m.group(0)
    k = (.93, .98, 1.1) if 20 / 360 < h < 62 / 360 else (.5, .55, 1.15) if red else None
    return m.group(0) if not k else '#' + ''.join('%02x' % round(255 * min(1, L * x * 1.08)) for x in k)

# 頭: 額を低く、耳の先をとがらせ、ほおを引きしめる（幼い丸みを消す）
warp(recolor(erase(Image.open(f'{ART}/frank/head_smile.webp')), True), [(400, 190, 0, 5, 42), (250, 150, -7, -13, 15), (516, 104, 4, -13, 14), (262, 395, 9, 0, 34), (545, 385, -9, 0, 34)]).save(f'{T}/head.png')
for f in ['body', 'arm']: recolor(Image.open(f'{ART}/frank/{f}.webp')).save(f'{T}/{f}.png')
for i in ['body_tuxedo', 'neck_tie', 'face_monocle', 'body_cape']:
    for suf in ['', '_back', '_front']:
        p = f'{ART}/items/{i}{suf}.svg'
        if os.path.exists(p): open(f'{T}/{i}{suf}.svg', 'w').write(re.sub(r'#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b(?!["\']?\s*\))', tint, open(p).read().replace('#24130b', '#0c0d1a')))
g = open(f'{T}/face_monocle.svg').read(); open(f'{T}/face_monocle.svg', 'w').write(re.sub(r'<path d="M-85.7,-10L[^>]*/>', '', g))  # ガラスの照り返しは build_daniele.mjs で描き直す
node('build_daniele.mjs', T)
for f in ['normal', 'sharp', 'closed', 'sneer', 'glare']: save(f'{T}/{f}.png', f'{OUT}/daniele_{f}.webp', size=480)
save(f'{T}/stand34.png', f'{OUT}/daniele_stand34.webp', h=720)
