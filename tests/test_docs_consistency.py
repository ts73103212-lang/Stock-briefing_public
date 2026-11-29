"""手順書の時刻と参照先が食い違わないことを確かめる（設計書 2026-11-29 §6）。"""
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]  # パスはすべて REPO 起点にする


def _t(rel):
    return (REPO / rel).read_text(encoding="utf-8")


def test_evening_manga_starts_at_1800():
    t = _t("docs/manga/evening-task-prompt.md")
    assert "平日 18:00 JST" in t and "19:30 で打ち切り" in t and "19:45" in t
    assert "17:45" not in t and "19:15" not in t and "-ge 1930" in t


def test_morning_manga_design_uses_new_times():
    t = _t("docs/superpowers/specs/2026-11-23-morning-manga-design.md")
    assert "18:00  夕方の漫画タスク" in t and "19:45 までに" in t and "17:45  夕方" not in t


def test_daily_prompt_has_manga_phase_and_deadlines():
    t = _t("docs/note-pipeline/daily-task-prompt.md")
    assert "docs/manga/note-manga-phase.md" in t and "17:40" in t and "17:50" in t
    assert "17:30 JST までに通知" not in t


def test_weekly_prompt_references_manga_phase():
    assert "docs/manga/note-manga-phase.md" in _t("docs/note-pipeline/weekly-paid-prompt.md")


def test_agent_files_exist():
    assert (REPO / ".claude/agents/note-manga.md").exists()
    pm = _t(".claude/agents/note-pm.md")
    assert "漫画レビュー" in pm and '"manga": 6' in pm and '"manga": 8' in pm


def test_manga_phase_waits_on_note_path():
    t = _t("docs/manga/note-manga-phase.md")
    assert "manga/note/" in t and "compose_note" in t and "17:40" in t


def test_kuro_in_evening_cast():
    assert "`kuro`" in _t("docs/manga/evening-task-prompt.md")


def test_kuro_guarded_until_sheet_exists():
    """設定画（kuro_sheet.png）が置かれる前に main に入っても、クロを使わないようにしておく（レビュー指摘3）。"""
    for rel in ("docs/manga/evening-task-prompt.md", ".claude/agents/note-manga.md"):
        assert "kuro_sheet.png` が無ければ" in _t(rel), rel


def test_daily_long_article_has_no_manga():
    t = _t("docs/note-pipeline/daily-task-prompt.md")
    phase9 = t.split("## フェーズ9")[1]
    assert "冒頭マンガは付けない" in phase9


def test_manga_phase_pins_track_and_aspect():
    assert "--track note --aspect wide" in _t("docs/manga/note-manga-phase.md")
