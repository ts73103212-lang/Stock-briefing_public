import json
import shutil
import sys
from pathlib import Path

import pytest

B = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(B)), sys.path.insert(0, str(B / "video_pipeline"))

import images  # noqa: E402
from manga_pipeline.request import load_request  # noqa: E402


@pytest.fixture
def box(tmp_path, monkeypatch):
    (tmp_path / "parts").mkdir()
    shutil.copy(B / "video_pipeline/FIGS.md", tmp_path / "FIGS.md")
    for k, n in (("P", "parts"), ("Q", "queue.json"), ("F", "FIGS.md")):
        monkeypatch.setattr(images, k, tmp_path / n)
    images.save([{"name": "aa", "kind": "bg", "label": "見本", "prompt": "a"},
                 {"name": "s", "kind": "obj", "items": [[f"o_t{i}", f"物{i}", "x"] for i in range(8)]}])
    return tmp_path


def test_real_queue_makes_valid_requests():
    q = json.loads((B / "video_pipeline/queue.json").read_text(encoding="utf-8"))
    for x in q:
        for s in "vh" if x["kind"] == "bg" else "o":
            load_request(json.dumps(images.request([(x["name"], s, images.prompt(x, s))], "2099-01-01")))
        assert x["kind"] == "bg" or len(x["items"]) == 8


def test_pick_skips_finished_and_keeps_order(box):
    assert [g[:2] for g in images.pick(images.load(), 3)] == [("aa", "v"), ("aa", "h"), ("s", "o")]
    (box / "parts/bg_aa_v.jpg").write_bytes(b"")
    assert [g[:2] for g in images.pick(images.load(), 1)] == [("aa", "h")]


def test_done_moves_finished_to_list(box):
    for s in "vh":
        (box / f"parts/bg_aa_{s}.jpg").write_bytes(b"")
    images.done()
    assert [x["name"] for x in images.load()] == ["s"]
    line = next(l for l in (box / "FIGS.md").read_text(encoding="utf-8").split("\n") if l.startswith("- 背景（"))
    assert line.endswith("　aa 見本")


def test_drop_twice_gives_up(box):
    (box / "parts/bg_aa_v.jpg").write_bytes(b"")
    images.drop("aa")
    assert not (box / "parts/bg_aa_v.jpg").exists() and images.load()[0]["bad"] == 1
    images.drop("aa")
    assert [x["name"] for x in images.load()] == ["s"]
