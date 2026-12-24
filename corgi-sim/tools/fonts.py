"""ゲーム内で使っている文字だけを抜き出して、軽いウェブフォントを作る。

使い方:  python3 tools/fonts.py <元フォントのフォルダ>
元フォント（すべて SIL Open Font License 1.1）は google/fonts の ofl/ から入手する:
  shipporimincho/ShipporiMincho-Bold.ttf, zenkakugothicnew/ZenKakuGothicNew-{Medium,Bold}.ttf,
  barlowsemicondensed/BarlowSemiCondensed-{Medium,SemiBold}.ttf
文章を足して新しい漢字が増えたら、もう一度実行する（足りない文字は端末のフォントで表示される）。
"""
import sys, pathlib
from fontTools import subset
from fontTools.ttLib import TTFont

root = pathlib.Path(__file__).resolve().parent.parent; src = pathlib.Path(sys.argv[1]); out = root / 'public/fonts'
text = set(''.join(p.read_text('utf8') for p in [*root.glob('src/**/*.ts*'), root / 'index.html'] if p.exists()))
text |= set(map(chr, [*range(0x20, 0x7f), *range(0x3041, 0x30ff)])) | set('円％％＋−±×÷▲▼△▽◯●○◎★☆→←↑↓…‥「」『』（）【】〜・、。！？：；１２３４５６７８９０')
JOBS = [('ShipporiMincho-Bold.ttf', 'mincho.woff2', True), ('ZenKakuGothicNew-Medium.ttf', 'gothic-500.woff2', True), ('ZenKakuGothicNew-Bold.ttf', 'gothic-700.woff2', True), ('BarlowSemiCondensed-Medium.ttf', 'num-500.woff2', False), ('BarlowSemiCondensed-SemiBold.ttf', 'num-600.woff2', False)]
for name, dst, jp in JOBS:
    path = next(src.rglob(f'*{name}')); f = TTFont(path); o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'ccmp', 'tnum', 'locl', 'palt']; o.name_IDs = ['*']
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in (text if jp else set(map(chr, range(0x20, 0x7f))) | set('−±×→▲▼％'))]); s.subset(f); f.flavor = 'woff2'; f.save(out / dst)
    miss = sorted(c for c in text if jp and ord(c) > 0x2000 and ord(c) not in TTFont(path).getBestCmap()); print(dst, (out / dst).stat().st_size // 1024, 'KB', 'missing:', ''.join(miss)[:80])
