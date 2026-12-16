"""人物の切り出し（figure_mask）のテスト。モデル（約170MB）は使わず、推論を差し替えて確かめる。"""
import hashlib

import numpy as np
import pytest
from PIL import Image

from manga_pipeline import figure_mask as fm


def test_union_finds_a_character_seen_only_in_a_crop():
    img = Image.new("RGB", (1920, 1080), "white")
    img.paste((0, 0, 0), (1500, 400, 1600, 1080))               # 黒い人物
    calls = []

    def predict(im):
        calls.append(im.size)
        a = np.asarray(im.convert("L"))
        if im.size[0] >= 1920:                                  # 全体では見落とす
            return np.zeros(a.shape, np.uint8)
        return np.where(a < 50, 255, 0).astype(np.uint8)
    m = fm.character_mask(img, predict=predict)
    assert m.shape == (1080, 1920) and m.dtype == bool
    assert m[500:1080, 1500:1600].all()                         # 切り抜きの座標が元の絵に戻っている
    assert not m[:, :1400].any() and not m[:, 1700:].any()
    assert len(calls) == 1 + len(fm.crop_lefts(1920))           # 全体 1 回 + 切り抜き


def test_crops_cover_the_whole_width_with_overlap():
    lefts = fm.crop_lefts(1920)
    cw = fm.crop_width(1920)
    assert lefts[0] == 0 and lefts[-1] + cw == 1920 and len(lefts) == 3
    assert all(b - a < cw for a, b in zip(lefts, lefts[1:]))    # となりどうしが重なる（境目の人物を切らない）


def test_model_download_checks_sha256(tmp_path, monkeypatch):
    src = tmp_path / "model.onnx"
    src.write_bytes(b"not the real model")
    monkeypatch.setattr(fm, "MODEL_URL", src.as_uri())
    monkeypatch.setattr(fm, "MODEL_SHA256", "0" * 64)
    with pytest.raises(ValueError, match="sha256"):
        fm.model_path(tmp_path / "cache")
    assert not (tmp_path / "cache" / fm.MODEL_FILE).exists()    # 壊れたファイルを残さない
    monkeypatch.setattr(fm, "MODEL_SHA256", hashlib.sha256(b"not the real model").hexdigest())
    p = fm.model_path(tmp_path / "cache")
    assert p.read_bytes() == b"not the real model"
    assert fm.model_path(tmp_path / "cache") == p               # 2回目はダウンロードしない
