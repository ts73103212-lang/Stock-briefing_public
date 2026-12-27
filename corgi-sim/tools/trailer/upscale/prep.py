"""大写しにする絵を2倍にする前後の処理。 使い方: 作業フォルダで  python prep.py in  →  node up.cjs  →  python prep.py fin"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
# 予告編のダニエレは 1.7.0 までの絵（daniele_sharp.webp）を使っている。作り直すときは、git の corgi-sim/public/art/chars/ から取り出して hi/ に置く
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/art/')
FS = ['chars/' + n for n in 'daisuke_hype daisuke_panic daisuke_rush daisuke_stand34 kuro_loupe kuro_smile kuro_normal kuro_stand34 mirai_happy mirai_normal mirai_surprise mirai_stand34'.split()] + ['frank/' + n for n in 'stand34 body arm point head_laugh head_laugh_tuck head_smile head_smile_tuck head_teach head_teach_tuck head_wonder head_wonder_tuck head_worry'.split()]
for d in ('hi/in', 'hi/out', 'hi/fin'): os.makedirs(d, exist_ok=True)
if sys.argv[1] == 'in':
    meta = {}
    for f in FS:
        im = np.array(Image.open(A + f + '.webp').convert('RGBA')); a = im[..., 3]; h, w = a.shape; y0, y1, x0, x1 = 0, h, 0, w
        if h == 1000: ys, xs = np.where(a > 0); y0, y1, x0, x1 = max(ys.min() - 8, 0), min(ys.max() + 9, h), max(xs.min() - 8, 0), min(xs.max() + 9, w)
        c = im[y0:y1, x0:x1]; i = nd.distance_transform_edt(c[..., 3] <= 200, return_distances=False, return_indices=True)  # 透明な所を近い色で埋め、縁の黒ずみを防ぐ
        k = f.replace('/', '_'); Image.fromarray(c[..., :3][i[0], i[1]]).save(f'hi/in/{k}.png'); Image.fromarray(c[..., 3]).save(f'hi/in/{k}_a.png'); meta[k] = dict(f=f, box=[int(x0), int(y0), int(x1), int(y1)], size=[w, h])
    json.dump(meta, open('hi/meta.json', 'w'))
else:
    for k, v in json.load(open('hi/meta.json')).items():
        c = Image.open(f'hi/out/{k}.png').convert('RGB'); a = Image.open(f'hi/in/{k}_a.png').resize(c.size, Image.LANCZOS).point(lambda x: max(0, min(255, int((x - 128) * 1.35 + 128)))); c.putalpha(a)
        o = Image.new('RGBA', (v['size'][0] * 2, v['size'][1] * 2)); o.paste(c, (v['box'][0] * 2, v['box'][1] * 2)); o.save('hi/fin/' + k.removeprefix('chars_') + '.png', compress_level=1)
