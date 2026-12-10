import json
from pathlib import Path

import pytest

from manga_pipeline import figreq


def _item(root: Path, name: str, brief="Draw a dot plot.", rounds=(), fix=None):
    d = root / name
    d.mkdir(parents=True)
    (d / "brief.md").write_text(brief)
    for r in rounds:
        (d / r).mkdir()
        (d / r / "p.png").write_bytes(b"x")
        (d / r / "fig.py").write_text(f"# code {r}")
    if fix:
        (d / "fix.md").write_text(fix)


def test_build_initial_and_revision(tmp_path):
    _item(tmp_path, "a1_f1")
    _item(tmp_path, "a1_f2", rounds=["r1"], fix="- move the label")
    _item(tmp_path, "a2_f1", rounds=["r1"])            # 済み・直しなし → 送らない
    req, mp = figreq.build(tmp_path, "2026-12-10", "d")
    assert mp == {"1": "a1_f1", "2": "a1_f2"}
    assert req["run_id"] == "r1" and req["slot"] == "d" and "BEGIN PUBLIC KEY" in req["pubkey"]
    assert req["panels"][0]["prompt"] == "Draw a dot plot."
    rev = req["panels"][1]["prompt"]
    assert rev.startswith("REVISION") and "- move the label" in rev and "# code r1" in rev
    assert (tmp_path / "key.pem").exists()


def test_revision_uses_latest_round_and_run_ids_advance(tmp_path):
    _item(tmp_path, "a1_f1", rounds=["r1", "r2"], fix="- fix")
    (tmp_path / "runs.txt").write_text("r1\nr2\n")
    req, _ = figreq.build(tmp_path, "2026-12-10", "long")
    assert req["run_id"] == "r3" and "# code r2" in req["panels"][0]["prompt"]


def test_nothing_to_send(tmp_path):
    _item(tmp_path, "a1_f1", rounds=["r1"])
    with pytest.raises(LookupError):
        figreq.build(tmp_path, "2026-12-10", "d")


def test_caps_panels_and_only(tmp_path):
    for k in range(1, 8):
        _item(tmp_path, f"a1_f{k}")
    _, mp = figreq.build(tmp_path, "2026-12-10", "d")
    assert len(mp) == figreq.MAX_PANELS
    _, mp = figreq.build(tmp_path, "2026-12-10", "d", only=["a1_f7"])
    assert mp == {"1": "a1_f7"}


def test_failed_round_is_sent_again(tmp_path):
    _item(tmp_path, "a1_f1")
    (tmp_path / "a1_f1" / "r1").mkdir()        # 描けなかった回（p.png なし）
    _, mp = figreq.build(tmp_path, "2026-12-10", "d")
    assert mp == {"1": "a1_f1"}


def test_cli_writes_req_and_map(tmp_path):
    _item(tmp_path, "a3_f2")
    out = tmp_path / "req.json"
    assert figreq.main(["--dir", str(tmp_path), "--date", "2026-12-10", "--slot", "d", "--out", str(out)]) == 0
    assert json.loads((tmp_path / "map.json").read_text()) == {"1": "a3_f2"}
    assert figreq.main(["--dir", str(tmp_path / "a3_f2"), "--date", "2026-12-10", "--slot", "d",
                        "--out", str(out)]) == 3


def _part(root: Path, name: str, text="Cutaway of a battery cell.", rounds=(), fix=None):
    d = root / name
    d.mkdir(parents=True)
    (d / "part.md").write_text(text)
    for r in rounds:
        (d / r).mkdir()
        (d / r / "p.png").write_bytes(b"x")
    if fix:
        (d / "fix.md").write_text(fix)


def test_parts_only_for_picked_concept_and_first(tmp_path):
    _item(tmp_path, "a1_f2")
    _part(tmp_path, "a1_f1a_p1", "Concept A part")
    _part(tmp_path, "a1_f1b_p1", "Concept B part")
    _part(tmp_path, "a1_f1b_p2", "Concept B part 2")
    assert [n for n, *_ in figreq.pending(tmp_path)] == ["a1_f2"]          # 案が選ばれていなければ部品は送らない
    req, mp = figreq.build(tmp_path, "2026-12-11", "d", picks={"a1_f1": "b"})
    assert mp == {"1": "a1_f1b_p1", "2": "a1_f1b_p2", "3": "a1_f2"}       # 部品が先
    assert [p.get("kind") for p in req["panels"]] == ["part", "part", None]
    assert req["panels"][0]["prompt"] == "Concept B part"


def test_part_revision_and_only(tmp_path):
    _part(tmp_path, "a2_f1c_p1", "Exploded view", rounds=["r1"], fix="- the lid is missing")
    _part(tmp_path, "a2_f1a_p1", "Other")
    req, mp = figreq.build(tmp_path, "2026-12-11", "d", picks={"a2_f1": "c"})
    assert mp == {"1": "a2_f1c_p1"}
    assert req["panels"][0]["prompt"].startswith("Exploded view") and "- the lid is missing" in req["panels"][0]["prompt"]
    req2, mp2 = figreq.build(tmp_path, "2026-12-11", "d", only=["a2_f1a_p1"])
    assert mp2 == {"1": "a2_f1a_p1"}


def test_cli_picks_file(tmp_path):
    _part(tmp_path, "a1_f1b_p1")
    (tmp_path / "picks.json").write_text(json.dumps({"a1_f1": "b"}))
    out = tmp_path / "req.json"
    assert figreq.main(["--dir", str(tmp_path), "--date", "2026-12-11", "--slot", "d", "--out", str(out),
                        "--picks", str(tmp_path / "picks.json")]) == 0
    assert json.loads(out.read_text())["panels"][0]["kind"] == "part"
