"""ブランチ manga の古い分を消す（用途ごとに直近 keep 日分を残す。設計書 2026-11-29 §7.2）。

置き場所: manga/<date>（朝マンガ）、manga/note/<date>、manga/fig/<date>（記事の図）、manga/sheet/<date>。
日付の形でないフォルダ（note/・sheet/ など）は消さない。

CLI: python -m manga_pipeline.publish_prune <root>
"""
from __future__ import annotations

import re
import shutil
import sys
from pathlib import Path

_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
SUBTRACKS = ("note", "sheet", "fig", "video")


def _prune_dir(d: Path, keep: int) -> list[Path]:
    if not d.is_dir():
        return []
    days = sorted(p for p in d.iterdir() if p.is_dir() and _DATE.fullmatch(p.name))
    old = days[:-keep] if keep > 0 else days
    for p in old:
        shutil.rmtree(p)
    return old


def prune(root: Path, keep: int = 7) -> list[Path]:
    """root/manga と root/manga/{note,sheet,fig} の日付フォルダを、それぞれ新しい順に keep 件だけ残す。消したパスを返す。"""
    base = Path(root) / "manga"
    removed = _prune_dir(base, keep)
    for sub in SUBTRACKS:
        removed += _prune_dir(base / sub, keep)
    return removed


if __name__ == "__main__":
    for p in prune(Path(sys.argv[1])):
        print(f"removed {p}")
