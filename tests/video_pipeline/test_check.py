import sys
from pathlib import Path

import pytest

np = pytest.importorskip("numpy")
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "video_pipeline"))
import check  # noqa: E402


def clip(level):
    return np.stack([np.full((check.H, check.W, 3), v, np.uint8) for v in level])


def test_one_flash_that_fades_is_one_flash():
    lv = [60] * 30 + [235, 210, 185, 160, 135, 110, 85, 60] + [60] * 40
    assert check.flashes(check.luminance(clip(lv))) == 1


def test_strobe_is_caught():
    lv = [60] * 10 + [235, 235, 60, 60] * 7 + [60] * 10
    assert check.flashes(check.luminance(clip(lv))) > 2.5


def test_strobe_in_one_corner_is_caught():
    F = clip([60] * 60)
    for i in range(10, 50, 6):
        F[i : i + 3, : check.H // 3, : check.W // 4] = 235
    assert check.flashes(check.luminance(F)) > 2.5


def test_slow_changes_are_not_flashes():
    lv = [60 + int(80 * abs((i % 60) - 30) / 30) for i in range(180)]
    assert check.flashes(check.luminance(clip(lv))) <= 1.5
