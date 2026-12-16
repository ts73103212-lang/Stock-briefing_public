"""コマの絵から人物（キャラクター）の範囲を切り出す（2026-12-16 ユーザー判断）。

吹き出しは「人物にだけ掛からなければよく、背景（窓・街並み・棚など）には重なってよい」。
それまでの組版は絵の描き込み（輪郭）の多さで人物を見分けていたが、背景が豊かになると背景も「描き込みが多い」と
判定され、吹き出しが無地の床へ逃げて人物に掛かった（2026-12-16 の日次1コマ目）。そこで人物そのものを切り出す。

- モデル: アニメの人物の切り抜き用 isnet-anime（rembg が配布している ONNX、約170MB）。onnxruntime の CPU で動く
  （1回 約1秒）。最初の1回だけダウンロードし、sha256 を確かめてキャッシュに置く。
- 全体の推論は、目立つ人物だけを拾って黒猫のクロさんを見落とすことがある（過去62コマで確かめた）。
  そこで、全体1回に加えて、横を3つに切り抜いた絵（となりどうしが重なる）でも推論し、和をとる。
  過去62コマ（2026-12-10〜16）で、全員を拾えることを確かめた（手に持った小物や近くの家具も拾うことがあるが、
  吹き出しの置き場所が少し狭くなるだけで害はない）。
"""
from __future__ import annotations

import hashlib
import os
import urllib.request
from pathlib import Path
from typing import Callable

import numpy as np
from PIL import Image

MODEL_URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-anime.onnx"
MODEL_SHA256 = "f15622d853e8260172812b657053460e20806f04b9e05147d49af7bed31a6e99"
MODEL_FILE = "isnet-anime.onnx"
INPUT_SIZE = 1024
MEAN = (0.485, 0.456, 0.406)       # rembg の isnet-anime と同じ前処理（標準偏差は 1）
THRESHOLD = 128                    # 0〜255 の確からしさのうち、これ以上を人物とする
CROP_FRACTION = 0.625              # 切り抜きの幅（1920 幅なら 1200。3枚で左・中・右を重ねて覆う）
CROP_COUNT = 3

Predict = Callable[[Image.Image], np.ndarray]


def default_cache_dir() -> Path:
    base = os.environ.get("NOTE_PIPELINE_CACHE", Path.home() / ".cache" / "note_pipeline")
    return Path(base) / "models"


def model_path(cache_dir: Path | None = None) -> Path:
    """モデルを（無ければダウンロードして sha256 を確かめてから）置き、そのパスを返す。"""
    cache = Path(cache_dir) if cache_dir else default_cache_dir()
    cache.mkdir(parents=True, exist_ok=True)
    path = cache / MODEL_FILE
    if path.exists():
        return path
    tmp = path.with_suffix(".part")
    h = hashlib.sha256()
    with urllib.request.urlopen(MODEL_URL) as r, open(tmp, "wb") as f:
        while chunk := r.read(1 << 20):
            h.update(chunk)
            f.write(chunk)
    if h.hexdigest() != MODEL_SHA256:
        tmp.unlink(missing_ok=True)
        raise ValueError(f"sha256 mismatch for {MODEL_URL}: {h.hexdigest()}")
    tmp.rename(path)
    return path


_session = None


def _onnx_predict(img: Image.Image) -> np.ndarray:
    """isnet-anime で、人物らしさ（0〜255、img と同じ大きさ）を返す。"""
    global _session
    if _session is None:
        import onnxruntime as ort   # 重いので使うときだけ読む

        _session = ort.InferenceSession(str(model_path()), providers=["CPUExecutionProvider"])
    im = img.convert("RGB").resize((INPUT_SIZE, INPUT_SIZE), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    a = a / max(float(a.max()), 1e-6) - np.array(MEAN, np.float32)
    pred = _session.run(None, {_session.get_inputs()[0].name: a.transpose(2, 0, 1)[None]})[0][0, 0]
    pred = (pred - pred.min()) / max(float(pred.max() - pred.min()), 1e-9)
    return np.asarray(Image.fromarray((pred * 255).astype(np.uint8)).resize(img.size, Image.LANCZOS))


def crop_width(w: int) -> int:
    return min(w, round(w * CROP_FRACTION))


def crop_lefts(w: int) -> list[int]:
    cw = crop_width(w)
    if cw >= w:
        return []
    return [round((w - cw) * i / (CROP_COUNT - 1)) for i in range(CROP_COUNT)]


def character_mask(img: Image.Image, predict: Predict | None = None) -> np.ndarray:
    """人物の範囲（img と同じ大きさの bool 配列、True が人物）。全体と、横に3つ切り抜いた絵の推論の和。"""
    predict = predict or _onnx_predict
    img = img.convert("RGB")
    w, h = img.size
    prob = np.array(predict(img), dtype=np.uint8)
    cw = crop_width(w)
    for left in crop_lefts(w):
        part = np.asarray(predict(img.crop((left, 0, left + cw, h))), dtype=np.uint8)
        prob[:, left:left + cw] = np.maximum(prob[:, left:left + cw], part)
    return prob >= THRESHOLD
