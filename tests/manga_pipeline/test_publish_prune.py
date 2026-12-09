from pathlib import Path

from manga_pipeline.publish_prune import prune


def _mk(root: Path, sub: str, days):
    for d in days:
        p = root / sub / d
        p.mkdir(parents=True)
        (p / "status.json").write_text("{}")


def test_prune_keeps_seven_per_track(tmp_path):
    _mk(tmp_path, "manga", [f"2026-11-{d:02d}" for d in range(1, 11)])
    _mk(tmp_path, "manga/note", [f"2026-11-{d:02d}" for d in range(1, 10)])
    _mk(tmp_path, "manga/sheet", ["2026-11-29"])
    removed = prune(tmp_path)
    morning = sorted(p.name for p in (tmp_path / "manga").iterdir() if p.name[0].isdigit())
    assert morning == [f"2026-11-{d:02d}" for d in range(4, 11)]
    assert sorted(p.name for p in (tmp_path / "manga/note").iterdir()) == [f"2026-11-{d:02d}" for d in range(3, 10)]
    assert (tmp_path / "manga/sheet/2026-11-29").is_dir()
    assert len(removed) == 3 + 2


def test_prune_ignores_non_date_dirs(tmp_path):
    _mk(tmp_path, "manga", [f"2026-10-{d:02d}" for d in range(1, 12)] + ["README"])
    prune(tmp_path)
    assert (tmp_path / "manga/README").is_dir()
    assert (tmp_path / "manga/note").exists() is False


def test_prune_without_manga_dir(tmp_path):
    assert prune(tmp_path) == []


def test_prune_fig_track(tmp_path):
    _mk(tmp_path, "manga/fig", [f"2026-12-{d:02d}" for d in range(1, 10)])
    prune(tmp_path)
    assert sorted(p.name for p in (tmp_path / "manga/fig").iterdir()) == [f"2026-12-{d:02d}" for d in range(3, 10)]
