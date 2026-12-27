"""できた動画の検査: コマ数・読めないコマ・真っ暗・止まったまま・強い点滅・音の長さ。使い方: python check.py <mp4> [コマ数]"""
import subprocess
import sys

import numpy as np

W, H = 96, 54


def luminance(F):
    """コマごとに、画面を 4×3 に分けた各部分の明るさ（0〜1、WCAG の相対輝度）"""
    lut = np.array([c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in np.arange(256) / 255], np.float32)
    Y = lut[F] @ np.array([0.0722, 0.7152, 0.2126], np.float32)
    return Y.reshape(len(F), 3, H // 3, 4, W // 4).mean((2, 4)).reshape(len(F), 12)


def swings(L, th=0.1):
    """明るさが th 以上、上か下へ向きを変えて動いた時点の一覧。だんだん消える光は、1回として数える"""
    T, d, ext = [], 0, L[0]
    for i, x in enumerate(L):
        if d and (x - ext) * d > 0:
            ext = x
        elif abs(x - ext) >= th:
            if min(x, ext) < 0.8:
                T.append(i)
            d, ext = (1 if x > ext else -1), x
    return T


def flashes(Y, fps=30):
    """1秒間に続く「明るい⇔暗い」の往復の最大。WCAG 2.3.1 は1秒に3回まで"""
    best = 0
    for k in range(Y.shape[1]):
        T = swings(Y[:, k])
        best = max([best] + [sum(a <= b < a + fps for b in T) for a in T])
    return best / 2


def main(p, want=None):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-vf", f"scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True)
    F = np.frombuffer(r.stdout, np.uint8).reshape(-1, H, W, 3)
    n, bad = len(F), []
    m = F.mean((1, 2, 3))
    d = np.array([np.abs(b.astype(int) - a).mean() for a, b in zip(F, F[1:])])
    run = best = 0
    for x in d:
        run = run + 1 if x < 0.02 else 0
        best = max(best, run)
    fl = flashes(luminance(F))
    au = float(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=duration", "-of", "csv=p=0", p], capture_output=True, text=True).stdout or 0)
    if r.stderr:
        bad.append("読めないコマがある")
    if want and abs(n - want) > 1:
        bad.append(f"コマ数が違う {n}≠{want}")
    if (m < 8).any():
        bad.append(f"真っ暗なコマ {(m < 8).sum()}")
    if best > 45:
        bad.append(f"{best / 30:.1f}秒止まっている")
    if fl > 2.5:
        bad.append(f"1秒に{fl:g}回の強い点滅（flash や rays の場面が続いていないか見る）")
    if abs(au - n / 30) > 0.25:
        bad.append(f"音の長さが違う {au:.2f}秒")
    print("検査", n, "コマ", f"点滅 最大{fl:g}回/秒", "OK" if not bad else "NG " + "・".join(bad))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else None))
