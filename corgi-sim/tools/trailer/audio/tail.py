"""締めの一音: 48.0「ワン！」→ 48.25「キラン」→ 49.0「ジャン！」。mix.py の後に mix.wav へ重ねる（何度やっても結果は同じ）"""
import os, shutil
import numpy as np, soundfile as sf, pyloudnorm as pl
from dsp import *
from sfx import sparkle, impact, SR
if not os.path.exists('tmp/mix0.wav') or os.path.getmtime('mix.wav') > os.path.getmtime('tmp/mix0.wav') + 1: shutil.copy2('mix.wav', 'tmp/mix0.wav')
x, _ = sf.read('tmp/mix0.wav', always_2d=True); n = len(x); at = lambda t: int(round(t * SR))
j = x[at(47.246):at(47.63)].copy(); j = j * np.linspace(1, 0, len(j))[:, None] ** .45                    # 47.25 の締めの和音を借りる
wet = conv(np.concatenate([j, np.zeros((SR, 2))]), ir(1.25, seed=12)); wet = wet[:at(.99)]; j = np.concatenate([j, np.zeros((len(wet) - len(j), 2))]) if len(j) < len(wet) else j[:len(wet)]
wet *= .55 * np.abs(j).max() / max(np.abs(wet).max(), 1e-9)
def put(y, t, g):
    y = st(np.asarray(y, float)); i = at(t); m = min(len(y), n - i); x[i:i + m] += y[:m] * g
put(j, 49.0, .82); put(wet, 49.0, 1); put(sparkle(1.0, (2637, 3136, 3951, 5274, 6272), .026, .5), 49.02, .10); put(sparkle(.9, (3136, 3951, 5274, 6272), .028, .5), 48.25, .13)
x[at(49.75):] *= np.cos(np.linspace(0, np.pi / 2, n - at(49.75)))[:, None]
y, _ = limiter(x, -1.4); y = y[:n]; sf.write('mix.wav', y, SR, subtype='PCM_24'); os.utime('tmp/mix0.wav')
print('LUFS %.2f' % pl.Meter(SR).integrated_loudness(y), 'TP %.2f' % (20 * np.log10(tpeak(y))), '49秒〜 %.1f dB' % (20 * np.log10(np.abs(y[at(49):at(49.4)]).max())), '47.25 %.1f dB' % (20 * np.log10(np.abs(y[at(47.25):at(47.6)]).max())))
