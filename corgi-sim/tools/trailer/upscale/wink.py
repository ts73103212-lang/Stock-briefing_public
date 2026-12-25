"""笑顔の片目に、開いた目を重ねてウインクの顔を作る: python wink.py hi/fin"""
import sys
from PIL import Image, ImageDraw, ImageFilter
d = sys.argv[1] + '/'; k = 784 / 480
B = Image.open(d + 'frank_head_wonder.png').convert('RGBA')
ca = (455 + 177 * k, 154 + 257 * k)      # 笑顔の左目（閉じた目）の中心
cb = (455 + 231 * k, 154 + 237 * k)       # 開いた目の中心
rx, ry, f = 39 * k, 35 * k, 7 * k; w, h = int(rx + f * 3), int(ry + f * 3)
p = B.crop([int(cb[0]) - w, int(cb[1]) - h, int(cb[0]) + w, int(cb[1]) + h])
m = Image.new('L', p.size, 0); ImageDraw.Draw(m).ellipse([w - rx, h - ry, w + rx, h + ry], fill=255); m = m.filter(ImageFilter.GaussianBlur(f * 0.6))
for t in ('', '_tuck'):  # _tuck = 帽子をかぶる時の耳
    out = Image.open(d + f'frank_head_laugh{t}.png').convert('RGBA'); box = (int(ca[0]) - w, int(ca[1]) - h); base = out.crop([*box, box[0] + p.width, box[1] + p.height])
    mix = Image.composite(p, base, m); mix.putalpha(base.getchannel('A')); out.paste(mix, box); out.save(d + f'frank_head_wink{t}.png')
