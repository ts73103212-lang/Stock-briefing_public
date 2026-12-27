"""フランク先生の「鬼：本気モード」（目を開いた、静かな本気の顔）を作る。
    python tools/art/build_oni.py [途中の画像を置く所]   （numpy, pillow と、node の playwright が要る）
出力: public/art/frank/oni.webp（480角の胸像）と oni_stand34.webp（高さ720の立ち絵）"""
import os, sys, tempfile
sys.dont_write_bytecode = True
from PIL import Image
from face_lib import ART, erase, node, save

T = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else tempfile.mkdtemp(); os.makedirs(T, exist_ok=True); OUT = os.environ.get('ART_OUT', f'{ART}/frank')
erase(Image.open(f'{ART}/frank/head_smile_tuck.webp')).save(f'{T}/oni_head.png')
node('build_oni.mjs', T)
save(f'{T}/oni.png', f'{OUT}/oni.webp', size=480); save(f'{T}/oni_stand34.png', f'{OUT}/oni_stand34.webp', h=720)
