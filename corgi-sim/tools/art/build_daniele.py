"""フランク先生のリグから、兄のダニエレ（黒い毛・銀の小物・青い目）の絵を作る。
    python tools/art/build_daniele.py   （numpy, pillow と、node の playwright が要る）
出力: public/art/chars/daniele_{normal,sharp,closed}.webp（480角の胸像）と daniele_stand34.webp"""
import colorsys, json, os, re, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); ART = os.path.join(ROOT, 'public/art'); T = sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()
os.makedirs(T, exist_ok=True)

def recolor(im):
    a = np.asarray(im.convert('RGBA')).astype(float) / 255; rgb = a[..., :3]; mx = rgb.max(-1); mn = rgb.min(-1); d = mx - mn + 1e-9; r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60; s = d / (mx + 1e-9); L = .3 * r + .59 * g + .11 * b
    w = np.clip((h - 15) / 5, 0, 1) * np.clip((58 - h) / 10, 0, 1) * np.clip((s - .36) / .16, 0, 1) * np.clip((mx - .24) / .16, 0, 1)
    # まわりがほぼ毛の色なら、縁に残ったオレンジも一緒に塗る
    near = np.asarray(Image.fromarray((w * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(5))) / 255.
    w = np.maximum(w, np.clip((h - 12) / 5, 0, 1) * np.clip((60 - h) / 8, 0, 1) * np.clip((s - .24) / .12, 0, 1) * np.clip((near - .45) / .2, 0, 1))
    # 耳の内側は、くすんだ藤色に
    y = np.arange(a.shape[0])[:, None]; ear = np.clip((s - .2) / .12, 0, 1) * np.clip((26 - h) / 5, 0, 1) * np.clip((mx - .45) / .1, 0, 1) * np.clip((300 - y) / 10, 0, 1)
    mauve = np.array([.60, .47, .56]) * (0.62 + 0.55 * L[..., None]); out = rgb * (1 - ear[..., None]) + mauve * ear[..., None]
    t = np.clip((L - .22) / .62, 0, 1) ** 1.3; lo = np.array([.03, .035, .06]); hi = np.array([.235, .25, .345]); fur = lo + (hi - lo) * t[..., None]
    w = w * (1 - ear); out = out * (1 - w[..., None]) + fur * w[..., None]
    return Image.fromarray((np.dstack([out, a[..., 3]]) * 255).clip(0, 255).round().astype('uint8'), 'RGBA')

def tint(m):
    """金は銀に、赤は濃い藍に"""
    c = m.group(1); c = ''.join(x * 2 for x in c) if len(c) == 3 else c; r, g, b = (int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)); h, s, v = colorsys.rgb_to_hsv(r, g, b); L = .3 * r + .59 * g + .11 * b
    red = h < 20 / 360 or h > 340 / 360
    if s < .28 or L < (.05 if red and s > .8 else .13): return m.group(0)
    k = (.93, .98, 1.1) if 20 / 360 < h < 62 / 360 else (.5, .55, 1.15) if red else None
    return m.group(0) if not k else '#' + ''.join('%02x' % round(255 * min(1, L * x * 1.08)) for x in k)

for f in ['head_smile', 'body', 'arm']: recolor(Image.open(f'{ART}/frank/{f}.webp')).save(f'{T}/{f}.png')
idx = json.load(open(f'{ART}/items/index.json'))
for i in ['body_tuxedo', 'neck_tie', 'face_monocle', 'body_cape']:
    for suf in ['', '_back', '_front']:
        p = f'{ART}/items/{i}{suf}.svg'
        if os.path.exists(p): open(f'{T}/{i}{suf}.svg', 'w').write(re.sub(r'#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b(?!["\']?\s*\))', tint, open(p).read()))
subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_daniele.mjs'), T], check=True)
out = f'{ART}/chars'
for f, wh in [('normal', None), ('sharp', None), ('closed', None), ('stand34', (0, 720))]:
    im = Image.open(f'{T}/{f}.png')
    if f == 'stand34': im = im.crop(im.getbbox()); im = im.resize((round(im.width * 720 / im.height), 720), Image.LANCZOS)
    im.save(f'{out}/daniele_{f}.webp', quality=86, method=6); print(f, im.size, os.path.getsize(f'{out}/daniele_{f}.webp'))
