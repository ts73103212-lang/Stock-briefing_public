"""render 依頼 JSON の検証と、コマごとの完全プロンプト・参考画像パスの組み立て（設計書 §7.2・§7.3）。

CLI: python -m manga_pipeline.request --request-file R.json --repo . --out jobs.json
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

REF_FILES: dict[str, str] = {
    "corgi": "assets/manga/corgi_sensei_sheet.png",
    "mirai": "assets/manga/mirai_sheet.png",
    "gonda": "assets/manga/gonda_sheet.png",
    "kuro": "assets/manga/kuro_sheet.png",
}
COMMON_FILE = "docs/manga/prompt-common.md"
# track: どの用途の絵か（置き場所を分ける）。aspect: 絵の縦横比と共通文（設計書 2026-11-29 §7.2）
TRACKS = {"morning", "note", "sheet"}
ASPECTS = {"square", "wide", "sheet"}
COMMON_FILES = {"square": COMMON_FILE, "wide": "docs/manga/prompt-common-wide.md",
                "sheet": "docs/manga/prompt-sheet.md"}
MAX_PROMPT = 1500
RUN_IDS = {"r1", "r2", "r3", "r4"}  # 初回＋描き直し最大3回（2026-12-02 に 2回から増やす）
MAX_SETTING = 300
_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
_SLOT = re.compile(r"[a-z0-9]{1,12}")  # note の置き場所を記事ごとに分ける（a1 / long / paid など）


def load_request(text: str) -> dict:
    """依頼 JSON を検証して返す。不正なら ValueError。"""
    try:
        req = json.loads(text)
    except json.JSONDecodeError as e:
        raise ValueError(f"request is not valid JSON: {e}") from e
    if not isinstance(req, dict):
        raise ValueError("request must be an object")
    if not isinstance(req.get("date"), str) or not _DATE.fullmatch(req["date"]):
        raise ValueError("date must be YYYY-MM-DD")
    if req.get("run_id") not in RUN_IDS:
        raise ValueError(f"run_id must be one of {sorted(RUN_IDS)}")
    track = req.setdefault("track", "morning")
    aspect = req.setdefault("aspect", "square")
    if track not in TRACKS:
        raise ValueError(f"track must be one of {sorted(TRACKS)}")
    if aspect not in ASPECTS:
        raise ValueError(f"aspect must be one of {sorted(ASPECTS)}")
    if (track == "sheet") != (aspect == "sheet"):
        raise ValueError("aspect 'sheet' is used with track 'sheet' only (and vice versa)")
    slot = req.get("slot")
    if track == "note":
        if not isinstance(slot, str) or not _SLOT.fullmatch(slot):
            raise ValueError("note requests need slot: 1..12 of [a-z0-9] (e.g. a1, long, paid)")
    elif slot is not None:
        raise ValueError("slot is used with track 'note' only")
    setting = req.get("setting")
    if setting is not None and (not isinstance(setting, str) or not setting.strip() or len(setting) > MAX_SETTING):
        raise ValueError(f"setting must be 1..{MAX_SETTING} chars")
    panels = req.get("panels")
    if not isinstance(panels, list) or not 1 <= len(panels) <= 8:
        raise ValueError("panels must have 1..8 items")
    seen: set[int] = set()
    for p in panels:
        n = p.get("n") if isinstance(p, dict) else None
        if not isinstance(n, int) or isinstance(n, bool) or not 1 <= n <= 8:
            raise ValueError(f"panel n must be 1..8: {n!r}")
        if n in seen:
            raise ValueError(f"duplicate panel n: {n}")
        seen.add(n)
        prompt = p.get("prompt")
        if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > MAX_PROMPT:
            raise ValueError(f"panel {n}: prompt must be 1..{MAX_PROMPT} chars")
        refs = p.get("refs")
        if (not isinstance(refs, list) or (not refs and track != "sheet")
                or any(r not in REF_FILES for r in refs)):
            raise ValueError(f"panel {n}: refs must be a non-empty subset of {sorted(REF_FILES)}")
    return req


def out_subdir(req: dict) -> str:
    """ブランチ manga の中の置き場所。朝マンガ manga/<date>、note manga/note/<date>/<slot>、設定画 manga/sheet/<date>。"""
    track = req.get("track", "morning")
    if track == "morning":
        return f"manga/{req['date']}"
    if track == "note":
        return f"manga/note/{req['date']}/{req['slot']}"
    return f"manga/{track}/{req['date']}"


def build_jobs(req: dict, repo: Path) -> list[dict]:
    """コマごとに共通文＋場面文のプロンプトと、参考画像の絶対パスを返す。"""
    repo = Path(repo).resolve()
    aspect = req.get("aspect", "square")
    common = (repo / COMMON_FILES[aspect]).read_text(encoding="utf-8").strip()
    jobs = []
    for p in sorted(req["panels"], key=lambda p: p["n"]):
        refs = []
        for key in p["refs"]:
            path = repo / REF_FILES[key]
            if not path.exists():
                raise FileNotFoundError(path)
            refs.append(str(path))
        setting = f" Setting (the same place in every panel): {req['setting'].strip()}" if req.get("setting") else ""
        jobs.append({"n": p["n"], "prompt": f"{common}{setting} {p['prompt'].strip()}",
                     "refs": refs, "out": f"p{p['n']}.png", "aspect": aspect})
    return jobs


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--request-file", required=True, type=Path)
    ap.add_argument("--repo", default=".", type=Path)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--track", choices=sorted(TRACKS), help="この値でなければエラー（note の依頼で track の書き忘れを防ぐ）")
    ap.add_argument("--aspect", choices=sorted(ASPECTS), help="この値でなければエラー")
    a = ap.parse_args(argv)
    req = load_request(a.request_file.read_text(encoding="utf-8"))
    for key in ("track", "aspect"):
        want = getattr(a, key)
        if want and req[key] != want:
            raise SystemExit(f"request {key} is {req[key]!r}, expected {want!r}")
    jobs = build_jobs(req, a.repo)
    a.out.write_text(json.dumps(jobs, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
